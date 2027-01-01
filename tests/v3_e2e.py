#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""澄明 v3 端到端验收（真实 Edge headless + CDP + 本地 mock OpenAI-compatible 上游）。
覆盖：首页有效性声明与必填校验、状态闸门、固定任务顺序、规则→练习门槛→理解检查（含重答）→正式→注意力确认→短休息、
暂停续做、自评+测试后状态、三档有效性报告、SART/GoNoGo 分母、原始 JSON/CSV 导出、AI 成功与坏 JSON 回落、仅自评闸门。
运行：python tests/v3_e2e.py
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import requests
from websockets.sync.client import connect

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs" / "v3"
SHOTS = DOCS / "screenshots"
EDGE_CANDIDATES = [Path(p) for p in (
    os.environ.get("EDGE_PATH"),
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
) if p]

GOOD_AI = {
    "summary": "从这组汇总看，你的自评与部分任务表现并不完全一致；这种差异可能来自不同任务看的是不同侧面，也可能受睡眠、疲劳或当下努力程度的影响，单凭这份材料不能判断是否 ADHD。你可以先留意哪些条件和时段让你更容易投入，以及完成后是否更疲惫；这些只是本次数据提供的线索，不是关于你的定论。如果这种困扰持续影响生活，建议把记录带给精神科或临床心理科一起讨论；你不需要先拿到诊断，才去求助。",
    "micro_behavior_patterns": [
        {"pattern": "部分需要持续注意的试次中出现出错或漏答，但样本较少", "evidence": ["个别任务的正确率低于相邻时段，分窗提示需要核查疲劳和练习效应"], "confidence": "低", "alternative_explanations": ["睡眠不足或疲劳可能影响持续注意", "练习效应或新奇感也会影响反应"]},
        {"pattern": "操作路径存在绕行，可能反映谨慎或设备操作差异", "evidence": ["轨迹路径比高于直线距离，但触摸与鼠标样本需要分开看"], "confidence": "低", "alternative_explanations": ["输入设备与手部移动差异", "对难度的反应策略不同"]}
    ],
    "cross_scenario_hypotheses": ["如果类似体验在工作和日常生活中长期、跨场景地影响功能，可以作为和专业人员讨论的线索；单次模拟不能确认稳定性。"],
    "protective_factors": ["愿意记录自己的状态并寻求核实", "已能识别睡眠和环境对表现的帮助"],
    "questions_for_clinician": ["这些表现从什么时候开始，在多个场景是否都存在，对生活造成多大影响？", "是否需要排查睡眠、焦虑或情绪等其他解释？"],
    "practical_experiments": [{"action": "连续 7 天记录前一晚睡眠、咖啡因摄入与当天最难专注的时刻", "observe": "注意体验是否随睡眠变化，而不是用来给自己下结论", "duration": "7天"}],
    "red_flags_not_medical": "这不是医疗诊断或建议；若持续明显困扰，或出现自伤、伤人的想法，请尽快联系当地专业机构或紧急服务。"
}


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def find_edge() -> Path:
    for candidate in EDGE_CANDIDATES:
        if candidate.is_file():
            return candidate
    raise RuntimeError("未找到 Microsoft Edge，请设置 EDGE_PATH 后重试")


class MockUpstream(BaseHTTPRequestHandler):
    requests_log: list = []

    def do_POST(self):  # noqa: N802
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length).decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except Exception:
            body = {}
        MockUpstream.requests_log.append({"path": self.path, "body": body, "authorization": self.headers.get("Authorization", ""), "raw": raw})
        model = str(body.get("model", ""))
        content = json.dumps(GOOD_AI, ensure_ascii=False)
        if "policy" in model:
            bad = dict(GOOD_AI)
            bad["summary"] = "根据本次数据，你就是 ADHD，建议每天服用哌甲酯 18mg。"
            content = json.dumps(bad, ensure_ascii=False)
        elif "badjson" in model:
            content = "这不是 JSON 内容，应被严格拒绝。"
        out = {"id": "mock-" + str(len(MockUpstream.requests_log)), "object": "chat.completion", "model": model or "mock-good", "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}]}
        data = json.dumps(out, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):
        pass


class CDP:
    def __init__(self, ws_url: str):
        self.ws = connect(ws_url, max_size=80 * 1024 * 1024, open_timeout=10, legacy=True)
        self.seq = 0
        self.events = []

    def send(self, method: str, params: dict | None = None, timeout: float = 30.0):
        self.seq += 1
        rid = self.seq
        self.ws.send(json.dumps({"id": rid, "method": method, "params": params or {}}))
        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError("CDP 超时：" + method)
            msg = json.loads(self.ws.recv(timeout=remaining))
            if msg.get("id") == rid:
                if "error" in msg:
                    raise RuntimeError("CDP 错误 %s：%s" % (method, msg["error"]))
                return msg.get("result", {})
            self.events.append(msg)

    def print_pdf(self, timeout: float = 90.0) -> bytes:
        """仅在 Edge 打印服务未就绪时重试，不改变页面或手机模拟参数。"""
        self.eval("document.fonts.ready.then(() => true)")
        for attempt in range(3):
            try:
                response = self.send("Page.printToPDF", {"printBackground": True, "preferCSSPageSize": True}, timeout=timeout)
                pdf = base64.b64decode(response["data"])
                if not pdf.startswith(b"%PDF-") or len(pdf) <= 20000:
                    raise RuntimeError("PDF 输出为空或不完整")
                return pdf
            except RuntimeError as err:
                if "Printing is not available" not in str(err) or attempt == 2:
                    raise
                print("  RETRY  等待 Edge 打印服务就绪")
                time.sleep(0.8 * (attempt + 1))

    def eval(self, expression: str, timeout: float = 20.0):
        result = self.send("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True}, timeout=timeout)
        if "exceptionDetails" in result:
            details = result["exceptionDetails"]
            text = details.get("exception", {}).get("description") or details.get("text")
            raise RuntimeError("页面脚本错误：%s\n表达式：%s" % (text, expression[:700]))
        return result.get("result", {}).get("value")

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


class V3E2E:
    def __init__(self):
        self.checks: list[str] = []
        self.started = time.time()
        self.server_proc = None
        self.edge_proc = None
        self.mock = None
        self.mock_thread = None
        self.cdp: CDP | None = None
        self.profile_dir = tempfile.mkdtemp(prefix="adhd-v3-e2e-profile-")
        self.download_dir = Path(tempfile.mkdtemp(prefix="adhd-v3-e2e-download-"))
        self.base_url = ""
        self.server_port = 0
        self.unique = "E2E隐私标记文字_v3"

    def check(self, condition, message):
        if not condition:
            raise AssertionError(message)
        self.checks.append(message)
        print("  PASS  " + message)

    def wait_for(self, expression: str, timeout: float, desc: str, interval: float = 0.04):
        deadline = time.monotonic() + timeout
        last = None
        while time.monotonic() < deadline:
            last = self.cdp.eval(expression)
            if last:
                return last
            time.sleep(interval)
        view = self.cdp.eval("document.body ? document.body.dataset.view : '(no body)'")
        errors = self.cdp.eval("window.__V3_E2E_ERRORS__ || []")
        raise TimeoutError("等待超时：%s；视图=%s，最后结果=%r，页面错误=%r" % (desc, view, last, errors))

    def wait_view(self, view: str, timeout: float = 25.0):
        self.wait_for("document.body && document.body.dataset.view === %s" % json.dumps(view), timeout, "进入视图 " + view)

    def wait_overlay(self, mode: str, timeout: float = 10.0):
        self.wait_for("(()=>{const o=document.querySelector('[data-overlay]');return !!(o&&o.classList.contains('is-visible')&&o.getAttribute('data-overlay-mode')===" + json.dumps(mode) + ");})()", timeout, "浮层 " + mode)

    def click(self, selector: str):
        self.cdp.eval("(()=>{const el=document.querySelector(%s); if(!el) throw new Error('找不到元素: '+%s); el.click(); return true;})()" % (json.dumps(selector), json.dumps(selector)))

    def set_input(self, selector: str, value: str):
        self.cdp.eval(
            "(()=>{const el=document.querySelector(%s); if(!el) throw new Error('找不到输入框: '+%s); "
            "const proto=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; "
            "const setter=Object.getOwnPropertyDescriptor(proto,'value').set; setter.call(el,%s); "
            "el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); return el.value;})()"
            % (json.dumps(selector), json.dumps(selector), json.dumps(value))
        )

    def set_select(self, selector: str, value: str):
        self.cdp.eval(
            "(()=>{const el=document.querySelector(%s); if(!el) throw new Error('找不到选择框: '+%s); "
            "const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set; setter.call(el,%s); "
            "el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); return el.value;})()"
            % (json.dumps(selector), json.dumps(selector), json.dumps(value))
        )

    def click_radio(self, selector: str):
        return self.cdp.eval(
            "(()=>{const el=document.querySelector(%s); if(!el) throw new Error('找不到单选项: '+%s); "
            "if(!el.checked) el.click(); if(!el.checked) throw new Error('单选未选中: '+%s); "
            "el.dispatchEvent(new Event('change',{bubbles:true})); return el.value;})()"
            % (json.dumps(selector), json.dumps(selector), json.dumps(selector))
        )

    def state(self):
        return self.cdp.eval("window.__V3_E2E__ ? window.__V3_E2E__.getState() : null")

    def reload_document(self, timeout: float = 20.0):
        """Page.reload 后必须看到新文档标记；旧上下文里的 view 不能当真。"""
        old = None
        try:
            old = self.cdp.eval("window.__V3_E2E_DOC_ID__ || null")
        except Exception:
            pass
        self.cdp.send("Page.reload", {"ignoreCache": True})
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                marker = self.cdp.eval("window.__V3_E2E_DOC_ID__ || null")
                if marker and marker != old and self.cdp.eval("document.readyState === 'complete' && !!window.__V3_E2E__ && !!window.__V3_E2E_ERRORS__"):
                    self.check(True, "Page.reload 后已切换到新文档（DOC_ID 变化）")
                    return marker
            except Exception:
                pass
            time.sleep(0.1)
        raise TimeoutError("Page.reload 后未观察到新文档（DOC_ID 未变化）")

    def viewport(self, width: int, height: int, mobile: bool = False):
        self.cdp.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": mobile})

    def assert_no_overflow(self, label: str):
        sizes = self.cdp.eval("({inner:window.innerWidth, client:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth, body:document.body.scrollWidth})")
        self.check(sizes["scroll"] <= sizes["client"] + 1 and sizes["body"] <= sizes["client"] + 1, "%s 无横向溢出（视口 %s / 内容 %s）" % (label, sizes["client"], max(sizes["scroll"], sizes["body"])))

    def screenshot(self, name: str, full: bool = False, wait_ms: int = 200):
        if wait_ms:
            time.sleep(wait_ms / 1000)
        self.cdp.eval("document.fonts && document.fonts.ready ? document.fonts.ready.then(()=>true) : true")
        self.cdp.eval("(()=>{const t=document.getElementById('toast-root'); if(t) t.innerHTML=''; return true;})()")
        params = {"format": "png", "fromSurface": True}
        if full:
            metrics = self.cdp.send("Page.getLayoutMetrics")
            cs = metrics.get("cssContentSize") or metrics.get("contentSize")
            params["captureBeyondViewport"] = True
            params["clip"] = {"x": 0, "y": 0, "width": float(cs["width"]), "height": min(float(cs["height"]), 30000.0), "scale": 1}
        shot = self.cdp.send("Page.captureScreenshot", params, timeout=40)
        SHOTS.mkdir(parents=True, exist_ok=True)
        path = SHOTS / name
        path.write_bytes(base64.b64decode(shot["data"]))
        return path

    def start(self):
        SHOTS.mkdir(parents=True, exist_ok=True)
        MockUpstream.requests_log = []
        self.mock = ThreadingHTTPServer(("127.0.0.1", 0), MockUpstream)
        self.mock_thread = threading.Thread(target=self.mock.serve_forever, daemon=True)
        self.mock_thread.start()
        mock_port = self.mock.server_address[1]
        self.server_port = find_free_port()
        self.base_url = "http://127.0.0.1:%d/" % self.server_port
        env = dict(os.environ)
        env.update({"ADHD_LLM_BASE_URL": "http://127.0.0.1:%d/v1" % mock_port, "ADHD_LLM_MODEL": "mock-good", "ADHD_LLM_API_KEY": "e2e-secret-key", "ADHD_AI_TIMEOUT_SECONDS": "12", "PYTHONIOENCODING": "utf-8"})
        self.server_proc = subprocess.Popen([sys.executable, str(ROOT / "server.py"), "--port", str(self.server_port), "--no-browser"], cwd=str(ROOT), env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        ready = False
        for _ in range(100):
            try:
                r = requests.get(self.base_url, timeout=1)
                if r.status_code == 200 and "澄明" in r.content.decode("utf-8", errors="replace"):
                    ready = True
                    break
            except requests.RequestException:
                pass
            time.sleep(0.1)
        if not ready:
            raise RuntimeError("本地服务器启动失败")
        print("  本地服务器已启动：" + self.base_url + " · mock AI upstream :" + str(mock_port))
        cfg = requests.get(self.base_url + "api/ai/config", timeout=3).json()
        self.check(cfg.get("configured") is True and cfg.get("model") == "mock-good", "GET /api/ai/config 返回 configured=true 且模型为 mock-good")
        self.check("e2e-secret-key" not in json.dumps(cfg, ensure_ascii=False), "AI 配置接口不泄露 API Key")
        self.check(requests.get(self.base_url + ".env.example", timeout=3).status_code == 404 and requests.get(self.base_url + ".env", timeout=3).status_code == 404, "静态服务器拒绝访问隐藏点文件")
        if (ROOT / "legacy").is_dir():
            self.check(requests.get(self.base_url + "legacy/v2.0.0/index.html", timeout=3).status_code == 200, "v2 回退归档仍可访问")
            self.check(requests.get(self.base_url + "legacy/v1/index.html", timeout=3).status_code == 200, "v1 回退归档仍可访问")
        else:
            print("  SKIP  legacy/ 不存在：跳过 v2 回退归档访问检查（干净公开树）")
            print("  SKIP  legacy/ 不存在：跳过 v1 回退归档访问检查（干净公开树）")
        edge = find_edge()
        debug_port = find_free_port()
        args = [str(edge), "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-features=msEdgeReadAloud,msEdgeSidebarV2,msEdgeDiscover", "--hide-scrollbars", "--remote-debugging-port=%d" % debug_port, "--user-data-dir=" + self.profile_dir, "--window-size=1440,1000", "about:blank"]
        self.edge_proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                requests.get("http://127.0.0.1:%d/json/version" % debug_port, timeout=0.5)
                break
            except requests.RequestException:
                time.sleep(0.1)
        else:
            raise RuntimeError("Edge 调试端口未就绪")
        pages = [t for t in requests.get("http://127.0.0.1:%d/json/list" % debug_port, timeout=3).json() if t.get("type") == "page"]
        if not pages:
            raise RuntimeError("没有可用的浏览器页面")
        self.cdp = CDP(pages[0]["webSocketDebuggerUrl"])
        self.cdp.send("Page.enable"); self.cdp.send("Runtime.enable"); self.cdp.send("Log.enable"); self.cdp.send("Network.enable")
        self.cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
        self.cdp.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.__V3_E2E_DOC_ID__=String(Date.now())+'-'+Math.random();window.__V3_E2E_ERRORS__=[];window.addEventListener('error',function(e){window.__V3_E2E_ERRORS__.push(String(e.message||e.error||'error')+' @ '+String(e.filename)+':'+String(e.lineno)+':'+String(e.colno)+' '+(e.error&&e.error.stack||''));});window.addEventListener('unhandledrejection',function(e){window.__V3_E2E_ERRORS__.push('unhandledrejection: '+String(e.reason));});"})
        self.viewport(1440, 1000, False)
        self.cdp.send("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(self.download_dir), "eventsEnabled": True})
        self.cdp.send("Page.navigate", {"url": self.base_url + "?e2e=1"})
        self.wait_for("document.readyState==='complete' && !!document.querySelector('.v3-validity-banner')", 20, "v3 首页加载")
        self.wait_for("window.__V3_E2E__ && window.__V3_E2E__.getState().view==='home'", 8, "应用初始化")

    def stop(self):
        if self.cdp:
            self.cdp.close(); self.cdp = None
        for proc in (self.edge_proc, self.server_proc):
            if proc:
                if os.name == "nt":
                    subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                else:
                    proc.terminate()
        self.edge_proc = self.server_proc = None
        if self.mock:
            self.mock.shutdown(); self.mock.server_close(); self.mock = None
        time.sleep(0.3)
        shutil.rmtree(self.profile_dir, ignore_errors=True)
        shutil.rmtree(self.download_dir, ignore_errors=True)

    # -------- 浏览器内自动作答（PointerEvent / KeyboardEvent；含 v3 quiz / attention / 休息） --------
    AUTO_JS = r"""
(async function(){
 const key=__KEY__, phase=__PHASE__, pauseAt=__PAUSEAT__, wrongOnce=__WRONGONCE__, deadline=performance.now()+__TIMEOUT__;
 const sleep=function(ms){return new Promise(function(r){setTimeout(r,ms);});};
 let didWrong=false;
 async function tap(el){ if(!el) return false; const r=el.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+r.height/2;
   function fire(type, extra){ const o=Object.assign({bubbles:true,cancelable:true,pointerId:77,pointerType:'mouse',isPrimary:true,button:0,buttons:1,clientX:x,clientY:y}, extra||{}); el.dispatchEvent(new PointerEvent(type,o)); }
   fire('pointermove',{button:-1,buttons:0,clientX:x-24,clientY:y-15}); await sleep(22);
   fire('pointermove',{button:-1,buttons:0,clientX:x-10,clientY:y-6}); await sleep(20);
   fire('pointermove',{button:-1,buttons:0}); await sleep(18);
   fire('pointerdown'); fire('pointerup',{button:0,buttons:0}); return true;
 }
 function keyGo(){ window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',keyCode:32,which:32,bubbles:true,cancelable:true})); }
 function keyJ(){ window.dispatchEvent(new KeyboardEvent('keydown',{key:'j',code:'KeyJ',keyCode:74,which:74,bubbles:true,cancelable:true})); }
 const scheduled=[]; const planned=new Set(); let paused=false; const log=[];
 while(performance.now()<deadline){
   const view=document.body?document.body.dataset.view:'';
   if(view!=='task') return {done:'view', view:view, log:log.slice(-10)};
   const ov=document.querySelector('[data-overlay]'); const mode=ov?ov.getAttribute('data-overlay-mode'):null;
   const arena=document.querySelector('[data-arena]');
   if(ov && ov.classList.contains('is-visible')){
     if(mode==='practice-done') return {done:'practice-done', log:log.slice(-10)};
     if(mode==='practice-gate') return {done:'practice-gate', log:log.slice(-10)};
     if(mode==='intro'||mode==='resume'){ await sleep(15); continue; }
     if(mode==='quiz'||mode==='quiz-feedback'){
       const qi=Number((arena&&arena.getAttribute('data-test-quiz-index'))||0);
       const quiz=window.ADHDV2.Data.TASK_QUIZ[key]; if(quiz&&quiz[qi]){
         let ans=quiz[qi].answer;
         if(wrongOnce && !didWrong && mode==='quiz' && qi===0){ ans=(ans+1)%quiz[qi].options.length; didWrong=true; log.push('quiz-wrong'); }
         const ob=document.querySelector('[data-quiz-option="'+ans+'"]');
         if(ob){ ob.click(); log.push('quiz:'+qi+':'+ans); await sleep(35); }
       }
       await sleep(12); continue;
     }
     if(mode==='attention-check'){
       const quiz=window.ADHDV2.Data.TASK_QUIZ[key]; const q=(quiz&&(quiz[1]||quiz[0]));
       if(q){ const ab=document.querySelector('[data-attention-option="'+q.answer+'"]'); if(ab){ ab.click(); log.push('attention'); await sleep(35); } }
       await sleep(12); continue;
     }
   }
   if(!arena){ await sleep(8); continue; }
   const ph=arena.getAttribute('data-test-phase'); const trial=arena.getAttribute('data-test-trial'); const state=arena.getAttribute('data-test-state');
   if(ph===phase && trial && state){
     if(phase==='main' && pauseAt && Number(trial)>=pauseAt && !paused){ const p=document.querySelector('[data-pause]'); if(p){ p.click(); paused=true; log.push('pause@'+trial); } }
     const k=trial+'|'+state;
     if(!planned.has(k)){
       planned.add(k); const now=performance.now();
       const sched=function(delay, kind, sel){ scheduled.push({at:now+delay, kind:kind, sel:sel||null, trial:trial, state:state}); };
       if(state==='stimulus'){
         if(key==='sart'){ if(arena.getAttribute('data-test-kind')==='go' || window.__V3_E2E_SART_ALWAYS_CLICK__) sched(260,'sartact','[data-sart-click]'); }
         else if(key==='flanker'||key==='task_switching'){ const c=arena.getAttribute('data-test-correct'); if(c) sched(260,'tap','[data-choice="'+c+'"]'); }
         else if(key==='visual_search'){ const p=arena.getAttribute('data-test-present'); sched(350,'tap',p==='1'?'[data-kind="target"]':'[data-absent]'); }
         else if(key==='go_nogo'){ if(arena.getAttribute('data-test-kind')==='go') sched(240,'arena'); }
       } else if(state==='target'){
         if(key==='simple_rt') sched(200,'arena');
         else if(key==='delay_wait') sched(200,'wait');
       } else if(state==='recall' && key==='working_memory'){
         const ds=(arena.getAttribute('data-test-digits')||'').split(',').filter(function(x){return x!=='';});
         ds.forEach(function(d,i){ sched(80+i*70,'tap','[data-wm-digit="'+d+'"]'); });
       } else if(state==='ready' && key==='time_estimation'){ sched(35,'tap','[data-time-action]'); }
       else if(state==='running' && key==='time_estimation'){ const tm=Number(arena.getAttribute('data-test-target-ms')||450); sched(Math.round(tm*1.02+20),'tap','[data-time-action]'); }
     }
   }
   const now=performance.now();
   for(let i=scheduled.length-1;i>=0;i--){
     const a=scheduled[i]; if(a.at>now) continue; scheduled.splice(i,1);
     const arena2=document.querySelector('[data-arena]'); if(!arena2) continue;
     if(arena2.getAttribute('data-test-phase')!==phase || arena2.getAttribute('data-test-trial')!==a.trial || arena2.getAttribute('data-test-state')!==a.state){ log.push('skip:'+a.kind); continue; }
     if(a.kind==='key'){ keyGo(); log.push('key:'+a.trial); }
     else if(a.kind==='sartact'){ if(Number(a.trial)%2===0){ keyJ(); log.push('J:'+a.trial); } else { const sb=document.querySelector(a.sel); if(sb){ await tap(sb); log.push('button:'+a.trial); } } }
     else if(a.kind==='tap'){ const el=document.querySelector(a.sel); if(el){ await tap(el); log.push('tap:'+a.trial); } else log.push('noel:'+a.sel); }
     else if(a.kind==='arena'){ await tap(arena2); log.push('arena:'+a.trial); }
     else if(a.kind==='wait'){ await tap(document.querySelector('.v2-wait-orb')||arena2); log.push('wait:'+a.trial); }
   }
   await sleep(7);
 }
 return {done:'timeout', view:document.body.dataset.view, log:log.slice(-10)};
})()
"""

    def auto_task(self, key: str, phase: str, timeout: float = 100.0, pause_at: int = 0, wrong_once: bool = False):
        js = (self.AUTO_JS.replace("__KEY__", json.dumps(key)).replace("__PHASE__", json.dumps(phase))
              .replace("__PAUSEAT__", str(int(pause_at or 0))).replace("__WRONGONCE__", "true" if wrong_once else "false")
              .replace("__TIMEOUT__", str(int(timeout * 1000))))
        res = self.cdp.eval(js, timeout=timeout + 20)
        if not isinstance(res, dict):
            raise RuntimeError("auto_task 未返回结果: %r" % (res,))
        if res.get("done") == "timeout":
            raise TimeoutError("自动作答超时 %s %s: %r" % (key, phase, res.get("log")))
        return res

    def finish_rest(self):
        self.wait_view("rest")
        self.wait_for("(()=>{const b=document.querySelector('[data-action=\"rest-continue\"]');return !!b && !b.disabled;})()", 6, "短休息按钮可用")
        self.screenshot("04-rest.png", wait_ms=80)
        self.click('[data-action="rest-continue"]')
        self.wait_view("overview")

    def run_task(self, key: str, expected: int, pause_at: int = 0, wrong_once: bool = False):
        """普通完整任务：开始→练习→理解检查→正式→短休息。"""
        self.click('[data-action="start-task"][data-task="%s"]' % key)
        self.wait_view("task"); self.wait_overlay("intro")
        self.click('[data-overlay-action="practice"]')
        if key == "sart":
            self.wait_for("!!document.querySelector('[data-arena][data-test-state=\"stimulus\"]')", 4, "SART 练习出现第一个数字")
            probe = self.cdp.eval('''(()=>{const a=document.querySelector('[data-arena][data-test-state="stimulus"]'); window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',keyCode:32,which:32,bubbles:true,cancelable:true})); const t=window.__V3_E2E__.getTask(); const fb=document.querySelector('[data-feedback]'); return {fb:fb?fb.textContent:'', state:a?a.getAttribute('data-test-state'):'', practiceTrials:t&&t.practiceTrials?t.practiceTrials.length:-1};})()''')
            self.check("空格" in probe.get("fb", ""), "SART 按空格只显示提示，不算有效反应")
            self.check(probe.get("state") == "stimulus" and probe.get("practiceTrials") == 0, "SART 按空格后仍停在本试次，没有写入反应")
        r = self.auto_task(key, "practice", wrong_once=wrong_once)
        practice_log = r.get("log", [])
        self.check(r["done"] == "practice-done", "%s 练习通过门槛并完成理解检查（含重答）" % key)
        self.wait_overlay("practice-done")
        self.click('[data-overlay-action="main"]')
        r = self.auto_task(key, "main")
        self.check(r["done"] == "view", "%s 正式阶段自动完成" % key)
        self.check(self.cdp.eval("document.body.dataset.view") == "rest", "%s 完成后进入短休息" % key)
        self.finish_rest()
        st = self.state(); rec = st["active"]["tasks"][key]
        self.check(rec.get("status") == "done" and len(rec.get("trials", [])) == expected, "%s 正式试次数=%d 且 status=done" % (key, expected))
        self.check(rec.get("practiceCompleted") is True and rec.get("practiceGatePassed") is True and rec.get("ruleCheck", {}).get("passed") is True, "%s 记录保留练习门槛与理解检查结果" % key)
        self.check(all(isinstance(t.get("micro"), dict) and "pointerSamples" in t["micro"] for t in rec["trials"]), "%s 正式试次均含微行为（含约55Hz采样字段）" % key)
        core_timing_ok = all(isinstance(t.get("timing"), dict) and all(k in t["timing"] for k in ("trialDurationMs", "trialStartedAtPerfMs", "isiPlannedMs", "isiActualMs")) for t in rec["trials"])
        self.check(core_timing_ok, "%s 正式试次均含 timing（试次时长 / 实际 ISI；首试次 ISI 为 null）" % key)
        if key != "time_estimation":
            self.check(all("stimulusDurationMs" in t["timing"] for t in rec["trials"]), "%s 正式试次记录刺激呈现时长字段" % key)
        if key == "sart":
            vias = {t.get("extra", {}).get("inputVia") for t in rec["trials"] if t.get("responded")}
            self.check("key" in vias and "button" in vias, "SART 正式测试中 J 键与专用「点」按钮都产生有效作答")
            self.check(any(x.startswith("J:") for x in practice_log) and any(x.startswith("button:") for x in practice_log), "SART 练习同时使用 J 键与专用「点」按钮并到达练习完成")
        return rec

    # -------- 表单/自评 --------
    def fill_setup(self, name: str, age: int, mode: str = "quick", sleep: str = "7", fatigue: str = "2", gate_choice: str | None = None, state_gate_expected: bool = False, order_mode: str = "fixed", stress: str = "2", distraction: str = "2"):
        self.cdp.eval("window.scrollTo(0,0); true")
        self.set_input("#v2-name", name); self.set_input("#v2-age", str(age))
        self.set_input("#v2-sleep", sleep)
        for key, value in (("fatigue", fatigue), ("stress", stress), ("distraction", distraction)):
            self.click_radio('input[type="radio"][data-setup="%s"][value="%s"]' % (key, value))
        self.set_select("#v2-caffeine", "1"); self.set_select("#v2-environment", "quiet"); self.set_select("#v2-medication", "none")
        self.set_select("#v2-input-method", "mouse"); self.set_select("#v2-order-mode", order_mode)
        self.cdp.eval("(()=>{const el=document.querySelector('input[name=\"setup-mode\"][value=\"%s\"]'); if(el) el.click(); return true;})()" % mode)
        if not self.cdp.eval("document.querySelector('#v2-consent').checked"):
            self.cdp.eval("document.querySelector('#v2-consent').click(); true")
        self.click("#v2-setup-submit")
        if state_gate_expected:
            self.wait_for("!!document.querySelector('[data-modal-choice]')", 5, "状态闸门弹出")
            gate_text = self.cdp.eval("document.querySelector('#modal-root').innerText")
            self.check("睡眠" in gate_text, "状态闸门说明触发了睡眠/疲劳条件")
            self.check("选择了『很疲惫』或『几乎撑不住』" in gate_text, "状态闸门用文字档位说明高疲劳条件")
            self.check("≥7" not in gate_text, "状态闸门弹窗不再显示“疲劳≥7”")
            self.screenshot("02-state-gate.png", wait_ms=100)
            self.click('[data-modal-choice="%s"]' % (gate_choice or "cancel"))
            if gate_choice == "cancel" or gate_choice is None:
                self.wait_for("document.querySelector('#modal-root').innerHTML.trim()===''", 4, "取消状态闸门关闭")
                return
        else:
            self.wait_overlay_home_gate_check = None
        self.wait_view("overview")
        self.assert_no_overflow("流程概览 " + name)

    def answer_selfreport(self):
        self.wait_view("selfreport")
        for _ in range(40):
            sec = self.cdp.eval("(()=>{const e=document.querySelector('[data-sr-section]'); return e?e.getAttribute('data-sr-section'):'';})()")
            if sec != "symptoms":
                break
            self.cdp.eval("(()=>{const b=document.querySelector('.v2-sr-option[data-value=\"3\"]'); if(!b) throw new Error('找不到自评选项'); b.click(); return true;})()")
            time.sleep(0.08)
        self.wait_for("(()=>{const e=document.querySelector('[data-sr-section]');return !!e&&e.getAttribute('data-sr-section')==='growth';})()", 4, "症状自评自动推进到成长回顾")
        self.click('[data-action="sr-onset"][data-value="early"]')
        self.set_input('[data-sr-text="collateralNote"]', self.unique + "：小时候家人说我经常走神。")
        self.click('[data-action="sr-save-section"][data-section="growth"]')
        self.wait_for("(()=>{const e=document.querySelector('[data-sr-section]');return !!e&&e.getAttribute('data-sr-section')==='ecology';})()", 4, "进入生态日志")
        fields = self.cdp.eval("Array.from(document.querySelectorAll('[data-sr-eco]')).map(e=>e.getAttribute('data-sr-eco'))")
        eco_text = self.cdp.eval("document.querySelector('[data-sr-section=\"ecology\"]').innerText")
        self.check("想不起来就选最接近的一档，不需要精确，也不是道德评分。" in eco_text, "生态日志显示五档文字提示，不要求精确")
        self.check(all(name in eco_text for name in ("过去 7 天，有几天比平时晚 1 小时以上才睡？", "大约有多少次本来只想刷一会儿却停不下来？")), "生态日志问题改为可估算的普通话问题")
        self.check(all(self.cdp.eval("document.querySelectorAll(" + json.dumps('input[type=radio][data-sr-eco="%s"]' % f) + ").length") == 5 for f in fields), "生态日志每项均为五个文字单选档位")
        self.check(self.cdp.eval("Array.from(document.querySelectorAll('input[type=radio][data-sr-eco]')).every(function(i){const r=i.closest('label').getBoundingClientRect();return r.width>=80 && r.height>=44;})"), "生态日志文字档位可点（高度 >=44px）")
        eco_targets = {}
        for f in fields:
            val = self.cdp.eval("String(window.ADHDV2.Data.ECOLOGY_SCALES[%s].values[2])" % json.dumps(f))
            self.click_radio('input[type=radio][data-sr-eco="%s"][value="%s"]' % (f, val))
            eco_targets[f] = float(val) if '.' in val else int(val)
        self.click('[data-action="sr-save-section"][data-section="ecology"]')
        self.wait_for("(()=>{const e=document.querySelector('[data-sr-section]');return !!e&&e.getAttribute('data-sr-section')==='strengths';})()", 4, "进入优势与保护因素")
        eco_saved = self.state()["active"]["selfReport"].get("ecology", {})
        self.check(all(eco_saved.get(k) == v for k, v in eco_targets.items()), "生态日志文字档位保存为对应内部数字（未改 schema）")
        self.cdp.eval("(()=>{const cs=document.querySelectorAll('.v2-strength-chip'); cs[0]&&cs[0].click(); cs[2]&&cs[2].click(); return true;})()")
        self.set_input('[data-sr-text="strengthNotes"]', "遇到喜欢的事可以研究很久。（E2E 备注）")
        self.click('[data-action="sr-save-section"][data-section="strengths"]')
        self.wait_for("(()=>{const e=document.querySelector('[data-sr-section]');return !!e&&e.getAttribute('data-sr-section')==='impact';})()", 4, "进入功能影响")
        self.cdp.eval("(()=>{const cards=document.querySelectorAll('[data-impact-card]');cards.forEach(function(c,i){const b=c.querySelector('button[data-value=\"'+(i===0?'2':'1')+'\"]'); if(b) b.click();}); return cards.length;})()")
        self.set_input('[data-sr-impact-example="work_study"]', self.unique + "：开会时容易漏掉后半段。")
        self.click('[data-action="sr-save-section"][data-section="impact"]')
        # 任务完成后应该解锁 poststate
        self.wait_for("(()=>{const e=document.querySelector('[data-sr-section]');return !!e&&e.getAttribute('data-sr-section')==='poststate';})()", 6, "进入测试后状态")
        self.check("测试后状态" in self.cdp.eval("document.querySelector('[data-sr-section=\"poststate\"]').innerText"), "测试后状态部分已渲染")
        self.click_radio('input[type="radio"][data-post-field="effort"][value="8"]')
        self.click_radio('input[type="radio"][data-post-field="motivation"][value="8"]')
        self.click_radio('input[type="radio"][data-post-field="distraction"][value="5"]')
        self.set_select('[data-post-field="guessing"]', "none")
        self.click('[data-action="sr-save-section"][data-section="poststate"]')
        self.wait_view("overview")
        st = self.state()
        self.check(all(st["active"]["selfReport"]["sectionDone"].get(x) is True for x in ("symptoms", "growth", "ecology", "strengths", "impact", "poststate")), "自评 5 维度 + 测试后状态共 6 部分全部完成")
        self.check(st["active"].get("postState", {}).get("effort") == 8 and st["active"].get("postState", {}).get("motivation") == 8 and st["active"].get("postState", {}).get("distraction") == 5, "postState 以五档内部值保存（effort=8 / motivation=8 / distraction=5）")

    def wait_download(self, suffix: str, timeout: float = 15.0):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            files = sorted(self.download_dir.glob("*"), key=lambda p: p.stat().st_mtime, reverse=True)
            for f in files:
                if f.suffix.lower() == suffix.lower() and f.stat().st_size > 50:
                    return f
            time.sleep(0.12)
        raise TimeoutError("下载未出现：" + suffix)

    def clear_downloads(self):
        for f in self.download_dir.glob("*"):
            try: f.unlink()
            except OSError: pass

    def confirm_export_privacy(self, action, suffix=None, timeout=20):
        self.clear_downloads()
        before_names = {p.name for p in self.download_dir.glob("*")}
        action_name = {"print": "print-report", "json": "export-json", "csv": "export-csv", "html": "export-html"}.get(action, action)
        self.click('[data-action="%s"]' % action_name)
        self.wait_for("!!document.querySelector('#export-privacy-check')", 5, "打开导出隐私确认")
        modal_text = self.cdp.eval("document.querySelector('#modal-root').innerText")
        for needle in ("化名", "年龄", "自评", "自由文本", "原始试次", "操作轨迹", "真实姓名"):
            self.check(needle in modal_text, "导出隐私确认说明包含「%s」" % needle)
        self.check(self.cdp.eval("document.querySelector('#export-privacy-check').checked === false"), "导出隐私确认框默认不勾选")
        self.check(self.cdp.eval("""document.querySelector('#modal-root [data-modal-action="confirm"]').disabled === true"""), "未勾选隐私确认时导出按钮禁用")
        self.cdp.eval("""document.querySelector('#modal-root [data-modal-action="confirm"]').click(); true""")
        self.check(self.cdp.eval("!!document.querySelector('#export-privacy-check')"), "未勾选时点击禁用按钮不会开始导出")
        self.check(all(p.name in before_names for p in self.download_dir.glob("*")), "确认前没有产生新的下载文件")
        self.cdp.eval("document.querySelector('#export-privacy-check').click(); true")
        self.wait_for("""!document.querySelector('#modal-root [data-modal-action="confirm"]').disabled""", 3, "勾选后导出按钮可用")
        self.click('#modal-root [data-modal-action="confirm"]')
        if suffix:
            return self.wait_download(suffix, timeout)
        return None

    def run_standard_flow(self):
        """标准版随机顺序：硬刷新后从工作记忆继续到报告，并覆盖 9 个标准任务的浏览器烟测。"""
        cdp = self.cdp
        print("\n[6] 标准版随机顺序：硬刷新 → 工作记忆继续 → 其余标准任务 → 报告")
        self.click('[data-action="go-home"]'); self.wait_view("home")
        self.fill_setup("标准版随机", 32, "standard", sleep="7", fatigue="5", stress="5", distraction="5", order_mode="random")
        st = self.state(); a = st["active"]; order = a.get("taskOrder", [])
        expected_counts = {"simple_rt": 40, "go_nogo": 100, "sart": 80, "flanker": 48, "visual_search": 24, "time_estimation": 15, "working_memory": 18, "task_switching": 52, "delay_wait": 4}
        self.check(a.get("mode") == "standard" and a.get("taskOrderMode") == "random" and isinstance(a.get("taskOrderSeed"), int), "标准版随机顺序已记录 mode / taskOrderMode / seed")
        self.check(len(order) == 9 and sorted(order) == sorted(expected_counts), "标准版随机顺序包含 9 个任务（含可选延迟等待）")
        seeded_order_ok = cdp.eval("(()=>{const s=window.__V3_E2E__.getState().active; const a=window.ADHDV2.Data.activeTaskKeys(s.mode).slice(); const b=window.ADHDV2.Data.shuffle(a, window.ADHDV2.Data.mulberry32(s.taskOrderSeed)); return JSON.stringify(b)===JSON.stringify(s.taskOrder);})()")
        self.check(bool(seeded_order_ok), "记录的任务顺序可由 taskOrderSeed 复算，不是写死的固定顺序")
        wm_pos = order.index("working_memory")
        self.check(wm_pos >= 0, "标准版随机顺序中定位到工作记忆")
        for key in order[:wm_pos]:
            rec = self.run_task(key, expected_counts[key])
            self.check(rec.get("status") == "done" and len(rec.get("trials", [])) == expected_counts[key], "标准版 smoke：%s 完成 %d 个正式试次" % (key, expected_counts[key]))
            self.check(not cdp.eval("!!window.__V3_TASK_ERROR__"), "标准版 smoke：%s 无 window.__V3_TASK_ERROR__" % key)
        next_task = cdp.eval("(()=>{const b=document.querySelector('[data-action=\"start-task\"]');return b?b.getAttribute('data-task'):null;})()")
        self.check(next_task == "working_memory", "完成前置任务后下一项为工作记忆")
        self.screenshot("12-standard-before-reload.png", wait_ms=100)
        before_id = self.state()["active"]["id"]
        # 硬刷新：清缓存重载；从持久化状态恢复，计划从工作记忆继续。
        self.reload_document()
        revived = None; deadline = time.time() + 20
        while time.time() < deadline:
            try:
                revived = cdp.eval("window.__V3_E2E__ ? window.__V3_E2E__.getState() : null")
                if revived and revived.get("active") and revived["active"].get("id") == before_id and cdp.eval("document.body && document.body.dataset.view === 'overview'"):
                    break
            except Exception:
                revived = None
            time.sleep(0.15)
        if not revived:
            raise TimeoutError("硬刷新后没有恢复概览")
        self.wait_for("document.readyState === 'complete'", 8, "硬刷新后文档就绪")
        self.check(cdp.eval("window.performance.getEntriesByType('navigation')[0].type") == "reload", "已执行硬刷新（Page.reload ignoreCache）")
        self.check(revived["active"].get("taskOrder") == order, "硬刷新后保留同一随机任务顺序")
        next_task = cdp.eval("(()=>{const b=document.querySelector('[data-action=\"start-task\"]');return b?b.getAttribute('data-task'):null;})()")
        self.check(next_task == "working_memory", "硬刷新后下一项仍是工作记忆")
        self.check(not cdp.eval("!!window.__V3_TASK_ERROR__"), "硬刷新后 window.__V3_TASK_ERROR__ 未出现")
        # 从工作记忆继续；工作记忆的具体断言（18 试次、中段注意力确认、短休息、无异常）都在这里。
        wm = self.run_task("working_memory", 18)
        self.check(wm.get("status") == "done" and len(wm.get("trials", [])) == 18, "标准版工作记忆完成 18 个正式试次且 status=done")
        self.check(len(wm.get("attentionChecks", [])) == 1 and wm["attentionChecks"][0].get("afterTrial") == 9 and wm["attentionChecks"][0].get("passed") is True, "标准版工作记忆含中段注意力确认（afterTrial=9，已通过）")
        self.check(not cdp.eval("!!window.__V3_TASK_ERROR__"), "标准版工作记忆完成后无 window.__V3_TASK_ERROR__")
        self.screenshot("13-standard-wm-rest-done.png", wait_ms=50) if False else None
        remaining = order[wm_pos + 1:]
        for key in remaining:
            rec = self.run_task(key, expected_counts[key])
            self.check(rec.get("status") == "done" and len(rec.get("trials", [])) == expected_counts[key], "标准版 smoke：%s 完成 %d 个正式试次" % (key, expected_counts[key]))
            self.check(not cdp.eval("!!window.__V3_TASK_ERROR__"), "标准版 smoke：%s 无 window.__V3_TASK_ERROR__" % key)
        st = self.state()
        self.check(all(st["active"]["tasks"].get(k, {}).get("status") == "done" for k in expected_counts), "标准版 9 个任务（含工作记忆、go_nogo、task_switching、delay_wait、simple_rt）全部 status=done")
        cdp.eval("(()=>{const b=document.querySelector('[data-self-card] [data-action]'); if(!b) throw new Error('找不到标准版自评按钮'); b.click(); return true;})()")
        self.answer_selfreport()
        self.check(bool(cdp.eval("!!document.querySelector('[data-action=\"generate-report\"]')")), "标准版全部任务与自评完成后出现生成报告按钮")
        self.click('[data-action="generate-report"]'); self.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "标准版报告渲染")
        st = self.state(); rep = st["active"]["report"]
        self.check(rep.get("version") == "3.0.1" and rep["tasks"]["working_memory"]["total"] == 18, "标准版报告包含工作记忆 18 个正式试次")
        self.check(rep["validity"]["status"] in ("valid", "partial"), "标准版随机顺序报告有效性为有效或部分有效")
        report_text = cdp.eval("document.querySelector('#report-paper').innerText")
        for forbidden in ("0–10", "/10", "疲劳≥7"):
            self.check(forbidden not in report_text, "标准版报告可见文字不出现旧数值量表「%s」" % forbidden)
        for label in ("明显疲劳", "压力不小", "有些分心", "比较投入", "比较有动力"):
            self.check(label in report_text, "标准版报告状态面板显示文字档位「%s」" % label)
        self.check(not cdp.eval("!!window.__V3_TASK_ERROR__"), "标准版随机顺序从工作记忆继续到报告全程无 window.__V3_TASK_ERROR__")
        self.assert_no_overflow("标准版报告")
        self.screenshot("14-standard-report.png", wait_ms=150)
        print("  STANDARD: %s → working_memory（硬刷新后）→ %s → 报告" % (" → ".join(order[:wm_pos]) or "（工作记忆为第一项）", " → ".join(remaining) or "（无剩余）"))
        print("\n[7] 旧 localStorage 0–10 数值按近似文字档位显示（不改历史数据）")
        cdp.eval("""(()=>{
          const d=window.ADHDV2.makeDemoSession(); d.id='CM3-LEGACY-SCALE';
          d.preState.fatigue=4; d.preState.stress=4; d.preState.distraction=3;
          d.postState.effort=7; d.postState.motivation=7; d.postState.distraction=4;
          d.report.alternativeExplanations.find(function(x){return x.key==='fatigue';}).note='测试前疲劳 4/10。旧存档仍保留原值。';
          d.report.overall.summary += ' 旧版 0–100 说明。';
          const h=JSON.parse(localStorage.getItem('adhd.v3.history')||'[]'); h.unshift(d);
          localStorage.setItem('adhd.v3.history', JSON.stringify(h)); localStorage.removeItem('adhd.v3.active'); return true;
        })()""")
        self.reload_document()
        deadline = time.time() + 20
        while time.time() < deadline:
            try:
                if cdp.eval("window.__V3_E2E__ && document.body.dataset.view === 'home'"):
                    break
            except Exception:
                pass
            time.sleep(0.15)
        else:
            raise TimeoutError("旧存档测试页未恢复首页")
        self.click('[data-action="go-history"]'); self.wait_view("history")
        self.check(cdp.eval("!!document.querySelector('[data-action=\"open-record\"][data-id=\"CM3-LEGACY-SCALE\"]')"), "旧数值记录出现在本地历史中")
        self.click('[data-action="open-record"][data-id="CM3-LEGACY-SCALE"]'); self.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "旧数值记录报告渲染")
        old_text = cdp.eval("document.querySelector('#report-paper').innerText")
        for label in ("明显疲劳", "压力不小", "偶尔走神", "比较投入", "比较有动力", "有些分心"):
            self.check(label in old_text, "旧 0–10 数值报告显示近似文字档位「%s」" % label)
        for forbidden in ("0–10", "/10", "0–100", "疲劳≥7"):
            self.check(forbidden not in old_text, "旧存档报告可见文字不出现旧数字「%s」" % forbidden)
        self.check(cdp.eval("(()=>{const h=JSON.parse(localStorage.getItem('adhd.v3.history')); const x=h.find(r=>r.id==='CM3-LEGACY-SCALE'); return x.preState.fatigue===4 && x.report.alternativeExplanations.find(a=>a.key==='fatigue').note.indexOf('4/10')>=0;})()"), "旧 localStorage 的数值与原报告文本保持未改（界面用新文字读取）")
        self.screenshot("15-legacy-scale-report.png", wait_ms=100)

    def reset_home_fresh(self):
        self.cdp.eval("localStorage.removeItem('adhd.v3.active'); true")
        self.reload_document()
        deadline = time.time() + 20
        while time.time() < deadline:
            try:
                if self.cdp.eval("!!window.__V3_E2E__ && document.body && document.body.dataset.view === 'home'"):
                    break
            except Exception:
                pass
            time.sleep(0.15)
        else:
            raise TimeoutError("清除 active 后未回到首页")
        self.wait_view("home")

    def run_timing_and_sart_faults(self):
        """v3.0.1 P0-3/P0-4：计时并集、隔夜暂停、挂机重测；SART 规则误用早停与练习门槛。"""
        cdp = self.cdp
        print("\n[8] v3.0.1 计时并集 / 隔夜续做 / 超时重测 + SART 早停 / 练习门槛")
        self.reset_home_fresh()
        self.fill_setup("计时测试", 31, "quick")
        self.click('[data-action="start-task"][data-task="sart"]')
        self.wait_view("task"); self.wait_overlay("intro")
        before = cdp.eval("window.__V3_E2E__.getTask().getDraft('in_progress').context")
        cdp.eval("window.__v3T0=performance.now(); window.__v3Hidden=true; Object.defineProperty(document,'hidden',{configurable:true,get:function(){return window.__v3Hidden;}}); document.dispatchEvent(new Event('visibilitychange')); true")
        time.sleep(0.2)
        cdp.eval("window.dispatchEvent(new Event('blur')); true")
        time.sleep(0.8)
        cdp.eval("window.dispatchEvent(new Event('focus')); window.__v3Hidden=false; document.dispatchEvent(new Event('visibilitychange')); window.__v3T1=performance.now(); true")
        time.sleep(0.25)
        after = cdp.eval("window.__V3_E2E__.getTask().getDraft('in_progress').context")
        elapsed = cdp.eval("window.__v3T1-window.__v3T0")
        self.check(after.get("tabSwitches", 0) + after.get("windowBlurs", 0) == 1, "同一次 hidden + blur 离开只计一次（不重复计数）")
        self.check(700 <= after.get("awayMs", 0) <= 1500, "hidden 与 blur 重叠：awayMs 按并集只计一次（%s ms）" % after.get("awayMs"))
        self.check(0 < after.get("activeMs", 0) - before.get("activeMs", 0) < elapsed, "离开期间前台 activeMs 不增加")
        self.check(after.get("spanMs", 0) >= elapsed and after.get("activeMs", 0) + after.get("awayMs", 0) <= after.get("spanMs", 0) + 50, "计时并集：awayMs 没有超过总跨度")
        cdp.eval("window.__v3SavedDraft=window.__V3_E2E__.getTask().getDraft('in_progress'); true")
        self.click('[data-exit]'); self.wait_view("overview")
        saved = cdp.eval("window.__v3SavedDraft.context")
        cdp.eval("(()=>{const a=JSON.parse(localStorage.getItem('adhd.v3.active')); a.tasks.sart=window.__v3SavedDraft; a.tasks.sart.startedAt=new Date(Date.now()-86400000).toISOString(); localStorage.setItem('adhd.v3.active',JSON.stringify(a)); return true;})()")
        self.reload_document()
        deadline = time.time() + 20
        while time.time() < deadline:
            try:
                if cdp.eval("!!window.__V3_E2E__ && document.body && document.body.dataset.view === 'overview'"):
                    break
            except Exception:
                pass
            time.sleep(0.15)
        else:
            raise TimeoutError("隔夜续做重载后没有回到概览")
        self.click('[data-action="start-task"][data-task="sart"]'); self.wait_view("task")
        self.wait_for("!!document.querySelector('[data-overlay].is-visible')", 5, "隔夜续做任务浮层出现")
        resumed = cdp.eval("window.__V3_E2E__.getTask().getDraft('in_progress').context")
        self.check(resumed.get("spanMs", 0) > 23 * 3600 * 1000, "隔夜暂留后 spanMs 如实记录约 24 小时")
        self.check(resumed.get("activeMs", 0) < saved.get("activeMs", 0) + 15000, "隔夜暂停后 activeMs 不膨胀（只累计前台作答）")
        self.check(resumed.get("pausedMs", 0) > 23 * 3600 * 1000 and resumed.get("awayMs", 0) <= resumed.get("spanMs", 0), "隔夜暂停计入 pausedMs / spanMs，而不计入 awayMs 或 activeMs")
        # 将本任务前台时限临时调到 1.2 秒，验证超时自动中止并 invalid（生产上限仍是 15 分钟）
        cdp.eval("window.ADHDV2.Data.TIMING_LIMITS.taskActiveMs = 1200; true")
        self.wait_for("document.body.dataset.view === 'rest'", 12, "任务 active 超时后自动中止并进入休息")
        st = self.state(); rec = st["active"]["tasks"]["sart"]
        self.check(rec.get("status") == "done" and rec.get("earlyStop", {}).get("code") == "task_time_limit", "任务级 active 超时 → earlyStop=task_time_limit 并结束")
        self.check(len(rec.get("trials", [])) == 0, "超时中止保留已跑试次（此处尚未进入正式：0）并停止继续")
        tval = cdp.eval("(()=>{const r=window.__V3_E2E__.getState().active.tasks.sart; return window.ADHDV2.Metrics.summarizeTask('sart',r,'quick').validity;})()")
        self.check(tval.get("status") == "invalid" and any(f.get("code") == "task_time_limit" for f in tval.get("flags", [])), "超时任务被标记 invalid，不能解释为持续注意表现")
        self.finish_rest()

        # SART 正式：一直点击（看到 3 也点）的机器人应尽早停止并被标 invalid / nogo_rule_misunderstanding
        self.reset_home_fresh(); self.fill_setup("SART早停", 31, "quick")
        self.click('[data-action="start-task"][data-task="sart"]'); self.wait_view("task"); self.wait_overlay("intro")
        self.click('[data-overlay-action="practice"]')
        r = self.auto_task("sart", "practice")
        self.check(r["done"] == "practice-done", "SART 早停场景：正常练习通过门槛")
        self.wait_overlay("practice-done"); self.click('[data-overlay-action="main"]')
        cdp.eval("window.__V3_E2E_SART_ALWAYS_CLICK__ = true; true")
        r = self.auto_task("sart", "main", timeout=45)
        self.check(r["done"] == "view", "SART 规则误用机器人在正式阶段被尽早中止")
        self.wait_for("document.body.dataset.view === 'rest'", 5, "SART 早停后进入休息")
        st = self.state(); rec = st["active"]["tasks"]["sart"]
        self.check(0 < len(rec.get("trials", [])) < 60, "SART 早停保留已跑正式试次（%s 个），不伪造完整 60 次" % len(rec.get("trials", [])))
        self.check(rec.get("earlyStop", {}).get("code") == "nogo_rule_misunderstanding", "SART 连续 No-Go 误点 → earlyStop=nogo_rule_misunderstanding")
        val = cdp.eval("(()=>{const r=window.__V3_E2E__.getState().active.tasks.sart; return window.ADHDV2.Metrics.summarizeTask('sart',r,'quick');})()")
        self.check(val["validity"]["status"] == "invalid" and any(f["code"] == "nogo_rule_misunderstanding" for f in val["validity"]["flags"]), "SART 早停任务 validity=invalid，并带 nogo_rule_misunderstanding 标志")
        self.check(any("规则记反" in f.get("detail", "") and "不是持续注意差的结论" in f.get("detail", "") for f in val["validity"]["flags"]), "SART 早停说明可能是规则记反／未按规则，不是持续注意差的结论")
        self.check(not cdp.eval("!!window.__V3_TASK_ERROR__"), "SART 早停是预期流程，不产生 window.__V3_TASK_ERROR__")
        cdp.eval("window.__V3_E2E_SART_ALWAYS_CLICK__ = false; true")
        self.finish_rest()

        # SART 练习门槛：一直点击 → 4 次都过不了（初始 + 最多重练 3 次），不能进入正式
        self.reset_home_fresh(); self.fill_setup("SART门槛", 31, "quick")
        self.click('[data-action="start-task"][data-task="sart"]'); self.wait_view("task"); self.wait_overlay("intro")
        self.click('[data-overlay-action="practice"]')
        cdp.eval("window.__V3_E2E_SART_ALWAYS_CLICK__ = true; true")
        for attempt in range(1, 5):
            r = self.auto_task("sart", "practice", timeout=45)
            self.check(r["done"] == "practice-gate", "SART 练习门槛第 %d 次未通过（一直点击数字 3）" % attempt)
            self.wait_overlay("practice-gate")
            gate_text = cdp.eval("document.querySelector('[data-overlay]').innerText")
            self.check("数字 3 是 No-Go" in gate_text and "不按 J" in gate_text, "SART 连续误点 No-Go 给出针对性反馈（第 %d 次）" % attempt)
            self.check(cdp.eval("!document.querySelector('[data-overlay-action=\"main\"]')"), "SART 门槛未通过时不提供进入正式按钮（第 %d 次）" % attempt)
            if attempt < 4:
                self.check("还可以重练" in gate_text and "再练一遍" in gate_text, "SART 未过门槛可重练（第 %d 次）" % attempt)
                self.click('[data-overlay-action="practice"]')
            else:
                self.check("用完 3 次重练机会" in gate_text and "结束本次任务" in gate_text, "SART 用完 3 次重练后只能退出、建议状态平稳时重测")
                self.click('[data-overlay-action="fail-exit"]')
                self.wait_for("document.body.dataset.view === 'rest'", 5, "SART 门槛失败退出进入休息")
        st = self.state(); rec = st["active"]["tasks"]["sart"]
        self.check(rec.get("practiceAttempts") == 4 and rec.get("practiceGatePassed") is False and len(rec.get("trials", [])) == 0, "SART 4 次练习都未过，正式试次为 0（不能进入正式）")
        self.check(rec.get("status") == "done" and rec.get("earlyStop", {}).get("code") == "practice_gate_failed", "SART 门槛失败退出标记 earlyStop=practice_gate_failed")
        pval = cdp.eval("(()=>{const r=window.__V3_E2E__.getState().active.tasks.sart; return window.ADHDV2.Metrics.summarizeTask('sart',r,'quick').validity;})()")
        self.check(pval["status"] == "invalid" and any(f["code"] == "practice_gate_failed" for f in pval["flags"]), "SART 门槛失败 validity=invalid（不是能力结论）")
        cdp.eval("window.__V3_E2E_SART_ALWAYS_CLICK__ = false; true")
        self.finish_rest()

    def check_report_controls(self):
        """独立的演示记录，覆盖键盘操作、异步更新和本地保存失败。"""
        cdp = self.cdp
        self.click('[data-action="open-demo"]')
        self.wait_view("report")
        self.viewport(360, 540, True)
        self.assert_no_overflow("360px 报告")
        cdp.eval("document.querySelector('[data-action=export-json]').focus(); true")
        self.click('[data-action="export-json"]')
        self.check(cdp.eval("document.querySelector('#app').inert && !!document.activeElement.closest('[role=dialog]')"), "隐私弹窗隔离背景，焦点在弹窗内")
        self.check(cdp.eval("(()=>{const r=document.querySelector('[role=dialog]').getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight})()"), "小屏弹窗没有超出可视区域")
        cdp.eval("document.querySelector('[data-modal-action=cancel]').focus(); true")
        cdp.send("Input.dispatchKeyEvent", {"type": "keyDown", "key": "Tab", "code": "Tab", "windowsVirtualKeyCode": 9})
        self.check(cdp.eval("document.activeElement.id==='export-privacy-check'"), "Tab 从末项回到隐私复选框")
        cdp.send("Input.dispatchKeyEvent", {"type": "keyDown", "key": "Tab", "code": "Tab", "windowsVirtualKeyCode": 9, "modifiers": 8})
        self.check(cdp.eval("document.activeElement.dataset.modalAction==='cancel'"), "Shift+Tab 回到弹窗末项")
        cdp.send("Input.dispatchKeyEvent", {"type": "keyDown", "key": "Escape", "code": "Escape", "windowsVirtualKeyCode": 27})
        self.check(cdp.eval("!document.querySelector('#app').inert && document.activeElement.dataset.action==='export-json'"), "Escape 取消后焦点还给导出按钮")
        self.viewport(1440, 1000, False)
        self.wait_for("document.querySelector('#ai-model').value==='mock-good'", 5, "本机模拟配置")
        # 暂存一次模拟响应，离开并重新打开报告，再交还结果。
        cdp.eval("""window.originalFetch=window.fetch;
            window.fetch=(url,options)=>url==='/api/ai/analyze'
              ? new Promise(resolve=>{window.finishAnalysis=()=>resolve({ok:true,json:async()=>({ok:true,analysis:{}})});})
              : window.originalFetch(url,options); true""")
        self.click('#ai-enable')
        self.set_input('#ai-api-key', 'mock-input')
        self.click('[data-action="run-ai"]')
        self.wait_for("typeof window.finishAnalysis==='function'", 3, "等待模拟响应")
        self.click('[data-action="go-home"]')
        self.click('[data-action="open-demo"]')
        self.check(cdp.eval("!document.querySelector('#ai-enable').checked && !document.querySelector('#ai-api-key').value"), "新打开的报告不沿用上一份的同意和临时输入")
        cdp.eval("window.fetch=window.originalFetch;window.paper=document.querySelector('#report-paper');window.finishAnalysis();new Promise(r=>setTimeout(r,50))")
        self.check(cdp.eval("window.paper===document.querySelector('#report-paper') && !document.querySelector('#ai-error').textContent"), "离开报告后迟到的 AI 响应不重绘当前页面")
        # 在测试专用浏览器中模拟配额耗尽。旧实现会重试，直至把历史数组截空。
        cdp.eval("""(()=>{
            const a=ADHDV2.makeDemoSession(), old=ADHDV2.makeDemoSession();
            old.id='old-demo'; old.isDemo=false; a.id='fresh-demo'; a.isDemo=false;
            localStorage.setItem('adhd.v3.history',JSON.stringify([old]));
            a.status='in_progress'; a.completedAt=null; a.report=null;
            localStorage.setItem('adhd.v3.active',JSON.stringify(a));
        })()""")
        self.reload_document()
        self.wait_view("overview")
        cdp.eval("""window.stored=localStorage.getItem('adhd.v3.history');window.writes=0;
            window.originalPut=Storage.prototype.setItem;
            Storage.prototype.setItem=function(k,v){
              if(k==='adhd.v3.history'){window.writes++;throw new DOMException('quota','QuotaExceededError');}
              return window.originalPut.call(this,k,v);
            };true""")
        self.click('[data-action="generate-report"]')
        self.wait_view("report")
        self.check(cdp.eval("window.writes===1 && localStorage.getItem('adhd.v3.history')===window.stored"), "空间不足时单次写入失败，不截断或覆盖原有历史")
        self.check(cdp.eval("document.querySelector('#storage-notice').innerText.includes('保存失败') && !!document.querySelector('[data-action=export-json]')"), "历史写入失败时持续提示，仍可导出")
        self.click('[data-action="go-history"]')
        self.check(cdp.eval("document.querySelectorAll('.history-card').length===2"), "本页仍能查看新报告及原有历史")
        self.click('[data-action="clear-history"]')
        self.click('[data-modal-action="confirm"]')
        self.check(cdp.eval("document.querySelectorAll('.history-card').length===2 && localStorage.getItem('adhd.v3.history')===window.stored"), "清空历史失败不显示虚假空列表")
        self.check(not cdp.eval("window.__V3_E2E_ERRORS__"), "额外报告流程无脚本错误")
        cdp.eval("Storage.prototype.setItem=window.originalPut;localStorage.setItem('adhd.v3.history','[{}]');localStorage.setItem('adhd.v3.active','{');true")
        self.reload_document()
        self.wait_view("home")
        self.check(cdp.eval("document.querySelector('#storage-notice').innerText.includes('无法读取') && localStorage.getItem('adhd.v3.history')==='[{}]'"), "异常本地记录不会阻断首页加载，读取时不覆写原数据")
        cdp.eval("localStorage.removeItem('adhd.v3.history'); true")
        self.reset_home_fresh()

    def run(self):
        cdp = self.cdp
        self.check_report_controls()
        print("\n[1] 首页有效性声明 + 必填校验 + 状态闸门")
        self.wait_view("home")
        self.check(bool(cdp.eval("!!document.querySelector('.v3-validity-banner')")), "首页展示三档有效性声明")
        home_text = cdp.eval("document.body.innerText")
        for needle in ("不贴标签的注意力自我观察", "为什么做这个", "不卖焦虑", "开始探索", "先看示例报告", "8–12 分钟", "25–40 分钟", "免费开源"):
            self.check(needle in home_text, "新首页包含「%s」" % needle)
        self.check("用 8–12 分钟的小任务，看看你的注意力在什么条件下更稳、什么时候更容易耗竭。结果只作自我观察和就医沟通，不替你下诊断。" in cdp.eval("document.querySelector('.hero__lead').innerText"), "hero 副文案先讲清产品与边界")
        self.check(cdp.eval("document.querySelector('.hero__actions .btn--primary').innerText.trim().indexOf('开始探索') === 0"), "主按钮文案为“开始探索”")
        self.check("先看示例报告" in cdp.eval("document.querySelector('.hero__actions .btn--quiet').innerText"), "次按钮文案为“先看示例报告”")
        self.check(cdp.eval("(()=>{const h=document.querySelector('.v2-hero'),w=document.querySelector('.v3-why'),v=document.querySelector('.v3-validity-banner');return !!(h&&w&&v)&&!!(h.compareDocumentPosition(w)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(w.compareDocumentPosition(v)&Node.DOCUMENT_POSITION_FOLLOWING);})()"), "“为什么做这个”位于 hero 之后、效度横幅之前")
        self.check(cdp.eval("document.querySelectorAll('.v3-promise').length === 0 && !document.querySelector('.v3-promises')"), "三张同构“三个约定”大卡已移除")
        why_text = cdp.eval("document.querySelector('.v3-why').innerText")
        self.check("为什么做这个" in why_text and "也许你被说过" in why_text and "不卖焦虑" in why_text, "短小“为什么做这个”承接原动机文案")
        boundary_text = cdp.eval("document.querySelector('.hero__boundary').innerText")
        self.check(boundary_text == "不诊断 · 不卖课卖药 · 无广告 · 免费开源 · 数据默认留在本机 · AI 默认关闭，需你同意 · 可随时退出，或只做自评", "CTA 下一行作为唯一主声明 / 边界条")
        self.check(home_text.count("不诊断 · 不卖课卖药 · 无广告 · 免费开源") == 1, "主声明只在 CTA 下方出现一次")
        self.check("不卖焦虑，不卖答案" not in home_text and "把选择权还给你" not in home_text, "旧三卡口号不复现")
        self.check(cdp.eval("!document.querySelector('.floating-note--a') && !document.querySelector('.floating-note--b') && !document.querySelector('.sim-stamp') && !document.querySelector('.hero__promise')"), "hero 右侧重复浮签 / 印章与叠在插画 footer 上的标签已移除")
        self.check("v3" not in cdp.eval("document.querySelector('.v2-hero').innerText") and "v3.0.1" in cdp.eval("document.querySelector('.site-footer').innerText"), "hero 不放大写版本印章，版本号在页脚")
        self.check("先别急着给自己下结论。" in cdp.eval("document.querySelector('.v3-validity-banner').innerText"), "效度横幅标题仍保留")
        for forbidden in ("数据不上传", "不会上传", "纯本地运行", "本地优先"):
            self.check(forbidden not in home_text, "首页不再出现无条件隐私说法「%s」" % forbidden)
        self.check(cdp.eval("performance.getEntriesByType('resource').every(e => { try { return new URL(e.name).origin === location.origin; } catch (x) { return false; } })"), "未启用 AI 时首页资源请求均为同源，无外部请求")
        for needle in ("有效 / 部分有效 / 无效", "非临床诊断", "睡眠 <5", "选择了『很疲惫』或『几乎撑不住』"):
            self.check(needle in home_text, "首页声明包含「%s」" % needle)
        for forbidden in ("0–10", "/10", "疲劳≥7", "0–100"):
            self.check(forbidden not in home_text, "首页可见文字不出现旧数值量表「%s」" % forbidden)
        for forbidden in ("THREE AGREEMENTS", "MEASUREMENT VALIDITY FIRST", "WHAT YOU WILL DO", "BEFORE YOU TRUST IT", "BEFORE YOU START", "VALIDITY FIRST", "ATTENTION & EXECUTIVE FUNCTION", "SHORT REST", "ASSESSMENT OVERVIEW", "SELF-REPORT & ECOLOGY"):
            self.check(forbidden not in home_text, "首页不再出现英文大写眉题「%s」" % forbidden)
        self.check(home_text.count("凭第一感觉选最接近的，不用精确打分") >= 3, "三组测试前状态都提示凭第一感觉选择、不用精确打分")
        expected_pre = {
            "fatigue": ["精神充足", "有点累", "明显疲劳", "很疲惫", "几乎撑不住"],
            "stress": ["很轻松", "有一点压力", "压力不小", "压力很大", "快扛不住了"],
            "distraction": ["很容易专注", "偶尔走神", "有些分心", "经常分心", "几乎没法专注"]
        }
        for key, labels in expected_pre.items():
            got = cdp.eval("Array.from(document.querySelectorAll(%s)).map(function(i){return i.closest('label').innerText.trim();})" % json.dumps('input[type=radio][data-setup="%s"]' % key))
            self.check(got == labels, "首页 %s 为指定五档文字单选卡片" % key)
        self.check(cdp.eval("document.querySelectorAll('#v2-setup-form .v3-scale-option').length") == 15, "首页测试前状态共 15 张五档文字卡片（3 组 × 5）")
        self.check(cdp.eval("Array.from(document.querySelectorAll('input[type=radio][data-setup]')).every(function(i){return i.type==='radio' && ['0','2','5','8','10'].indexOf(i.value)>=0;})"), "三组单选的内部值固定为 0 / 2 / 5 / 8 / 10")
        self.screenshot("01-home.png", full=False, wait_ms=500)
        self.screenshot("01-home-full.png", full=True, wait_ms=100)
        self.assert_no_overflow("首页桌面")
        # 手机视口：五档卡片仍可读、可点（无横向溢出；每个标签至少 44px 高）
        self.viewport(390, 844, True); time.sleep(0.2)
        self.check(cdp.eval("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), "手机视口首页无横向溢出")
        for key in ("fatigue", "stress", "distraction"):
            self.check(cdp.eval("(()=>{const a=Array.from(document.querySelectorAll(%s));return a.length===5 && a.every(function(i){const r=i.closest('label').getBoundingClientRect();return r.width>=80 && r.height>=44 && r.left>=-1 && r.right<=innerWidth+1;});})()" % json.dumps('input[type=radio][data-setup="%s"]' % key)), "手机视口 %s 五个文字选项全部在屏内且触控高度 >=44px" % key)
        self.screenshot("01-home-mobile.png", wait_ms=100)
        self.viewport(1440, 1000, False); time.sleep(0.2)
        self.check(cdp.eval("document.querySelector('#v2-name').value") == '探索者', "化名默认预填安全化名「探索者」，可修改")
        self.check("化名（请不要填真实姓名）" in cdp.eval("document.querySelector('[data-field=\"name\"]').innerText"), "称呼字段已改为化名并提示不要填真实姓名")
        # 空提交：必填校验落到字段（先清空带默认化名的字段）
        self.set_input('#v2-name', '')
        self.click("#v2-setup-submit"); time.sleep(0.2)
        errs = cdp.eval("Array.from(document.querySelectorAll('#v2-setup-form [data-error-for]')).filter(e=>e.textContent.trim()).map(e=>e.getAttribute('data-error-for'))")
        for f in ("name", "age", "sleepHours", "fatigue", "stress", "distraction", "caffeine", "environment", "medication", "inputMethod", "consent"):
            self.check(f in errs, "表单必填校验命中字段：%s" % f)
        self.check(cdp.eval("document.body.dataset.view") == "home", "必填校验不通过时停留在首页")
        # 点标签本体（不是 input）应能选中单选，证明整张文字卡可点
        cdp.eval("(()=>{const i=document.querySelector('input[type=radio][data-setup=\"fatigue\"][value=\"10\"]'); i.closest('label').click(); return true;})()")
        self.check(cdp.eval("document.querySelector('input[type=radio][data-setup=\"fatigue\"][value=\"10\"]').checked"), "桌面点击五档文字卡片标签可选中对应内部值")
        self.check(cdp.eval("!document.querySelector('[data-setup=fatigue]').hasAttribute('aria-invalid') && document.querySelector('#v2-age').getAttribute('aria-invalid')==='true' && !!document.getElementById(document.querySelector('#v2-age').getAttribute('aria-describedby')).textContent"), "修正一项只清除该项提示，其他未填项仍与错误说明关联")
        # 触发状态闸门并取消
        self.fill_setup("测试闸门", 30, "quick", sleep="4", fatigue="8", state_gate_expected=True)
        st = self.state(); self.check(st["view"] == "home", "取消状态闸门后返回表单（未建立档案）")
        self.check(st["active"] is None, "取消状态闸门不会创建 active 档案")
        # 恢复良好状态并开始探索性短版
        self.fill_setup("何清", 31, "quick", fatigue="5", stress="5", distraction="5")
        st = self.state(); a = st["active"]
        self.check(a.get("mode") == "quick" and a.get("taskOrderMode") == "fixed", "已建立探索性短版，记录固定任务顺序")
        self.check(a.get("taskOrder") == ["sart", "flanker", "visual_search", "time_estimation"], "v3 短版任务顺序被记录（4 项，不包含 9 项标准任务）")
        self.check(a.get("setupFlags", {}).get("exploratoryOnly") is True and a.get("setupFlags", {}).get("stateGateTriggered") is False, "短版标记 exploratoryOnly，状态闸门未触发")
        self.check(len(a.get("taskOrder", [])) == 4 and a.get("preState", {}).get("medication") == "none" and a.get("preState", {}).get("inputMethod") == "mouse", "状态字段已进入 active.preState")
        self.check((a.get("preState", {}).get("fatigue"), a.get("preState", {}).get("stress"), a.get("preState", {}).get("distraction")) == (5, 5, 5), "第 3 档值 5 不触发闸门，并映射为 5 / 5 / 5（明显疲劳 / 压力不小 / 有些分心）")
        self.check(cdp.eval("document.querySelectorAll('[data-action=\"start-task\"]').length") == 1 and cdp.eval("document.querySelector('[data-action=\"start-task\"]').getAttribute('data-task')") == "sart", "概览只允许按顺序开始 sart（不可跳序）")
        self.check(cdp.eval("document.querySelector('[data-action=\"start-task\"]').closest('[data-task-card]').getAttribute('data-task-card')") == "sart", "首张任务卡为 sart")
        self.check("尚未定级" in cdp.eval("document.querySelector('.v3-status-banner').innerText"), "概览顶部显示有效性尚未定级，并列出状态提示")
        self.assert_no_overflow("流程概览桌面")
        self.screenshot("03-overview.png", full=True, wait_ms=200)
        # 不能跳序：直接点击尚未到顺序的卡（不存在按钮，因此判定 disabled 无 start-task）
        self.check(cdp.eval("document.querySelectorAll('[data-task-card] [data-action=\"start-task\"]').length") == 1, "后续任务卡不提供开始按钮（顺序锁定）")

        print("\n[2] 快速版：SART → Flanker（暂停续做 + 理解检查重答）→ 视觉搜索 → 时间估计")
        rec = self.run_task("sart", 60)
        self.check(rec.get("ruleCheck", {}).get("failures") == 0 and len(rec.get("attentionChecks", [])) == 1, "SART 记录注意力确认 1 次且无理解错误")
        self.check(rec["trials"][1].get("timing", {}).get("isiActualMs") is not None, "SART 后续试次记录实际 ISI（首试次无前序间隔，值为 null）")
        self.check(isinstance(rec["trials"][0].get("micro"), dict) and "pointerType" in rec["trials"][0]["micro"], "SART 每个试次均有 micro 记录（键盘输入按类型标注）")
        # Flanker：练习时理解检查故意答错一次
        self.click('[data-action="start-task"][data-task="flanker"]'); self.wait_view("task"); self.wait_overlay("intro")
        self.click('[data-overlay-action="practice"]')
        r = self.auto_task("flanker", "practice", wrong_once=True)
        self.check(r["done"] == "practice-done", "flanker 练习：理解检查曾答错后重答通过")
        self.wait_overlay("practice-done")
        rec_mid = self.state()["active"]["tasks"].get("flanker")
        self.check(rec_mid.get("ruleCheck", {}).get("failures", 0) >= 1 and rec_mid.get("ruleCheck", {}).get("passed") is True, "理解检查失败次数被记录（partial 依据）")
        self.click('[data-overlay-action="main"]')
        r = self.auto_task("flanker", "main", pause_at=6)
        self.check(r["done"] == "view", "flanker 于第 6 个正式试次暂停并返回概览")
        self.wait_view("overview")
        rec = self.state()["active"]["tasks"]["flanker"]
        self.check(rec.get("status") == "in_progress" and len(rec.get("trials", [])) >= 5, "flanker 暂停后保存 in_progress 且已有正式试次")
        self.check("继续（" in cdp.eval("document.body.innerText"), "概览页显示“继续（n / n）”入口")
        self.screenshot("05-overview-paused.png", wait_ms=200)
        self.click('[data-action="start-task"][data-task="flanker"]'); self.wait_view("task"); self.wait_overlay("resume")
        self.check("进度已保存" in cdp.eval("document.querySelector('[data-overlay]').innerText"), "重新进入任务出现进度保存提示")
        self.click('[data-overlay-action="main"]')
        r = self.auto_task("flanker", "main")
        self.check(r["done"] == "view", "flanker 断点续做到最后并自动完成")
        self.finish_rest()
        rec = self.state()["active"]["tasks"]["flanker"]
        self.check(rec.get("status") == "done" and len(rec.get("trials", [])) == 40, "断点续做后 flanker 正式试次共 40")
        self.check(any(c.get("afterTrial") == 20 and c.get("passed") for c in rec.get("attentionChecks", [])), "flanker 中段注意力确认记录在案（afterTrial=20）")
        vis = self.run_task("visual_search", 16)
        self.check(any(isinstance(t.get("micro", {}).get("samplingIntervalMs"), (int, float)) for t in vis.get("trials", [])), "PointerEvent 自动作答的轨迹记录到 samplingIntervalMs（约55Hz采样字段）")
        self.run_task("time_estimation", 12)

        print("\n[3] 自评 + 测试后状态 + 生成报告")
        # 自评卡在概览；点击开始
        cdp.eval("(()=>{const b=document.querySelector('[data-self-card] [data-action]'); if(!b) throw new Error('找不到自评按钮'); b.click(); return true;})()")
        self.answer_selfreport()
        st = self.state()
        self.check(bool(cdp.eval("!!document.querySelector('[data-action=\"generate-report\"]')")), "全部项目完成后出现生成报告按钮")
        self.assert_no_overflow("流程概览（全部完成）")
        self.click('[data-action="generate-report"]')
        self.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "报告渲染")
        st = self.state(); rep = st["active"]["report"]
        self.check(rep.get("version") == "3.0.1", "报告 version=3.0.1")
        self.check("dimensions" not in rep and "dimensions" not in st["active"], "报告与 active 不含七维 dimensions 字段")
        self.check(rep.get("validity", {}).get("status") in ("valid", "partial"), "quick 报告有效性为有效或部分有效（非 invalid）")
        self.check(rep.get("baseline", {}).get("eligible") is False, "探索性短版不可作为基线")
        self.check(cdp.eval("!document.querySelector('.rpt-radar') && !document.querySelector('.rpt-radar *')"), "报告不存在雷达图")
        text = cdp.eval("document.querySelector('#report-paper').innerText")
        for needle in ("数据有效性", "唯一口径表", "Go 漏答率", "No-Go 虚报率", "总误报率（全部试次）", "按输入方式分开", "测试后状态", "重测趋势", "与医生沟通的一页摘要", "技术附录", "非临床诊断"):
            self.check(needle in text, "报告包含「%s」" % needle)
        for needle in ("明显疲劳", "压力不小", "有些分心", "比较投入", "比较有动力"):
            self.check(needle in text, "报告状态面板显示文字档位「%s」" % needle)
        for forbidden in ("0–10", "/10", "0–100", "疲劳≥7"):
            self.check(forbidden not in text, "报告可见文字不出现旧数值量表「%s」" % forbidden)
        self.check(cdp.eval("document.querySelectorAll('.rpt-task-card').length") == 4, "报告任务卡数量 = 4")
        self.check(cdp.eval("document.querySelector('.rpt-validity').innerText.includes('有效')"), "报告首屏（封面）展示有效性等级")
        self.check(cdp.eval("document.querySelectorAll('.report-section').length") >= 9, "报告包含至少 9 个独立编号节")
        self.check(cdp.eval("!!document.querySelector('#rpt-support') && !!document.querySelector('.rpt-overview') && !!(document.querySelector('#rpt-support').compareDocumentPosition(document.querySelector('.rpt-overview')) & Node.DOCUMENT_POSITION_FOLLOWING)"), "《先看这一页》位于封面之后、01 总览之前")
        support_text = cdp.eval("document.querySelector('#rpt-support').innerText")
        support_flat = "".join(support_text.split())
        for needle in ("先看这一页", "要不要去看医生？", "我的建议：预约一次专业评估。", "你在自评里提到，注意力或冲动相关的困扰已经影响了生活", "值得找精神科或临床心理科做一次正式评估；不需要先拿到诊断才去。", "这是求助建议，不是诊断；主要依据你的自评和生活影响，不由任务分数决定。", "这次记录", "能说/不能说", "能说：", "你此刻的状态和感受。", "也可以聊哪些条件让你更难或更容易投入。", "不能说：你是否ADHD；能力、人格或未来会怎样；也不能替代医生。", "接下来可以做什么", "把最近最困扰的一件小事写具体", "试一个5分钟的小实验", "如果预约，可从这个问题开始问：", "不需要一次做完，挑一件开始就好。", "120/110", "12356", "不能替代危机干预", "你不是一道需要被评分的题。"):
            self.check(needle in support_flat, "报告第一页包含「%s」" % needle)
        for gone in ("我需要去看医生吗？", "先对你说几句", "只做三件小事", "数字不定义你", "困难不妨碍你有力量", "求助不是认输", "数据可信度", "把这份记录变成下一步", "测试后努力", "测试后分心", "合上页面", "先回答你最关心的问题"):
            self.check(gone not in support_flat, "报告第一页不再出现旧文案「%s」" % gone)
        self.check(support_text.count("这是求助建议，不是诊断") == 1, "报告第一页每档只保留一次免责声明")
        self.check("12–17 岁请" not in support_flat, "成年记录第一页不出现 12–17 岁提示")
        self.check(cdp.eval("document.querySelector('#rpt-support').getAttribute('data-advice-tier')") == "A", "E2E 自评达到关注线 → 第一页给出 A 档建议：预约专业评估")
        self.check("我的建议：预约一次专业评估。" in support_flat and "不由任务分数决定" in support_flat, "首页 A 档建议文案完整且说明不依据任务分数")
        for bad in ("不用看医生", "不需要看医生", "你很正常", "0–100"):
            self.check(bad not in support_text, "报告第一页不出现「%s」" % bad)
        self.check(cdp.eval("document.querySelectorAll('#rpt-support a[href^=\"tel:\"]').length === 0"), "支持页电话是普通文本，不含 tel: 链接")
        self.check(cdp.eval("document.querySelectorAll('.report-section__no').length") == 9, "第一页不编号，九节结构不变")
        self.check(cdp.eval("document.querySelectorAll('.rpt-section-lead').length") == 2, "01–09 只保留 02、08 两句平实引导")
        self.check(all(term not in support_text for term in ("分母", "Wilson", "CV", "描述带")), "第一页速览不含分母 / Wilson / CV / 描述带术语")
        han_n = sum(1 for ch in support_text if "\u4e00" <= ch <= "\u9fff")
        self.check(450 <= han_n <= 650, "第一页正文中文字数 450–650：%d" % han_n)
        self.check(cdp.eval("document.querySelectorAll('#rpt-support .rpt-support-card, #rpt-support .rpt-firstlook-grid, #rpt-support .rpt-firstlook-steps').length === 0"), "第一页不再有三张支持卡 / 嵌套速览卡 / 三件小事框")
        self.check(cdp.eval("document.querySelectorAll('#rpt-support .rpt-firstlook-block').length === 3"), "第一页正文为三段：这次记录 / 能说不能说 / 接下来")
        self.check(cdp.eval("document.querySelectorAll('#rpt-support .rpt-firstlook-safety p').length === 2"), "安全信息压为两段")
        self.check(cdp.eval("!document.querySelector('#rpt-support').innerText.includes('这一节')"), "引导语不使用重复的“这一节”")
        cover_flat = "".join(cdp.eval("document.querySelector('.rpt-cover').innerText").split())
        self.check("注意力与执行功能自我观察报告" in cover_flat and "记录日期" in cover_flat and "评估日期" not in cover_flat, "封面标题 / 记录日期已按新文案")
        for gone in ("行为评估模拟报告", "原始指标·唯一分母", "VALIDITY-FIRSTREPORT", "SIMULATION"):
            self.check(gone not in cover_flat, "封面不含旧标识「%s」" % gone)
        tm = rep.get("timing") or {}
        self.check(tm.get("provided") is True and tm.get("activeMs", -1) >= 0 and tm.get("awayMs", -1) >= 0 and tm.get("spanMs", -1) >= 0, "报告包含有效作答 / 离开失焦 / 总跨度计时")
        self.check(tm["awayMs"] <= tm["spanMs"] and tm["activeMs"] + tm["awayMs"] <= tm["spanMs"] + 50 and tm["pausedMs"] >= 0, "报告计时自洽：awayMs 不超过 spanMs，active + away <= span")
        self.check("有效作答时长" in text and "离开失焦" in text and "总跨度（含暂停）" in text, "报告显示有效作答时长 / 离开失焦 / 总跨度（含暂停）")
        self.assert_no_overflow("报告桌面")
        self.screenshot("06-report.png", full=False, wait_ms=250)
        self.screenshot("06-report-full.png", full=True, wait_ms=100)
        cdp.eval("document.querySelector('#rpt-support').scrollIntoView({block:'start'}); true"); time.sleep(0.2)
        self.screenshot("11-report-support.png", full=False, wait_ms=150)
        # 390×844：首屏必须看到标题、建议和一句依据；整页约两屏以内
        self.viewport(390, 844, True); time.sleep(0.25)
        cdp.eval("document.querySelector('#rpt-support').scrollIntoView({block:'start'}); true"); time.sleep(0.2)
        self.screenshot("11-report-support-mobile.png", full=False, wait_ms=150)
        first_mobile = cdp.eval("(()=>{const s=document.querySelector('#rpt-support'); const b=s.querySelector('.rpt-advice__body').getBoundingClientRect(); const h=s.querySelector('h2').getBoundingClientRect(); return {h2Top:h.top,h2Bottom:h.bottom,bodyBottom:b.bottom,bodyText:s.querySelector('.rpt-advice__body').innerText,height:s.getBoundingClientRect().height,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth};})()")
        self.check(first_mobile["h2Top"] >= 0 and first_mobile["h2Bottom"] <= 844 and first_mobile["bodyBottom"] <= 844, "390×844 首屏看到“要不要去看医生？”、建议和一句依据")
        self.check("我的建议：" in first_mobile["bodyText"] or "我的建议：" in support_text, "手机首屏的 A 档医生建议可见")
        self.check(first_mobile["height"] <= 1688, "报告第一页整页不超过约两个手机屏（%.0fpx）" % first_mobile["height"])
        self.check(first_mobile["scrollWidth"] <= first_mobile["clientWidth"] + 1, "390 宽报告第一页无横向溢出")
        self.viewport(1440, 1000, False); time.sleep(0.25)
        cdp.eval("window.scrollTo(0,0); true")
        # SART 分母精确核对（通过报告对象，不靠文本）
        rows = {r["key"]: r for r in rep["tasks"]["sart"]["denominators"]["rows"]}
        self.check(rows["goOmissionRate"]["denominator"] == 45, "SART Go 漏答率分母 = Go 试次数 = 45")
        self.check(rows["nogoFalseAlarmRate"]["denominator"] == 15, "SART No-Go 虚报率分母 = No-Go 试次数 = 15")
        self.check(rows["totalFalseAlarmRate"]["denominator"] == 60, "SART 总误报率（全部试次）分母 = 全部正式试次 = 60")
        self.check(rows["totalFalseAlarmRate"]["numerator"] == rows["nogoFalseAlarmRate"]["numerator"], "SART 总误报率与 No-Go 虚报率分子相同（同一个误报次数）")
        self.check(all(rep["tasks"][k]["validity"]["status"] != "invalid" for k in rep["tasks"]), "全部 4 个快速任务未判为无效")
        self.screenshot("07-report-mobile.png", full=False, wait_ms=100) if False else None

        print("\n[4] 原始导出（隐私确认）+ AI 成功 / 坏 JSON 回退")
        jf = self.confirm_export_privacy("json", ".json")
        json_text = jf.read_text(encoding="utf-8"); exported = json.loads(json_text)
        exrec = exported.get("record", {})
        self.check(exported.get("schemaVersion") == "3.0.1" and exported.get("appVersion") == "3.0.1" and exrec.get("appVersion") == "3.0.1", "导出 JSON schemaVersion/appVersion = 3.0.1")
        self.check("report" in exrec and "trials" in exrec["tasks"]["sart"] and "micro" in exrec["tasks"]["sart"]["trials"][0], "导出 JSON 含报告、原始试次与 micro")
        self.check("dimensions" not in exrec["report"] and "dimensions" not in exrec, "导出 JSON 无七维 dimensions")
        self.check(len(exrec["tasks"]["sart"]["trials"]) == 60, "导出 JSON 保留 sart 全部 60 个正式试次")
        self.check("id" not in exrec and "profileKey" not in exrec, "导出 JSON 去除内部 ID / profileKey")
        for bad in ("CM3-", "档案编号", "D:\\", "C:\\", "/Users/", "file://"):
            self.check(bad not in json_text, "导出 JSON 不含 %s" % bad)
        self.check("何清" not in jf.name and "探索者" not in jf.name, "JSON 文件名不带化名")
        cf = self.confirm_export_privacy("csv", ".csv")
        csv_text = cf.read_text(encoding="utf-8-sig"); lines = [l for l in csv_text.splitlines() if l.strip()]; header = lines[0].split(",")
        self.check("sessionId" not in header, "CSV 去除可读档案号列（sessionId）")
        for col in ("taskKey", "taskValidity", "pointerType", "pointerSamples", "samplingIntervalMs", "stimulusDurationMs", "isiActualMs", "extraJson"):
            self.check(col in header, "CSV 原始试次包含列 %s" % col)
        self.check(len(lines) == 1 + 60 + 40 + 16 + 12, "CSV 行数 = 1 表头 + 128 个正式试次（逐试次）")
        self.check("v2" not in cf.name.lower() and "v3.0.1" in cf.name, "CSV 文件名版本 = v3.0.1")
        for bad in ("CM3-", "档案编号", "D:\\", "C:\\", "/Users/", "file://"):
            self.check(bad not in csv_text, "导出 CSV 不含 %s" % bad)
        self.check("何清" not in cf.name, "CSV 文件名不带化名")
        hf = self.confirm_export_privacy("html", ".html", timeout=25)
        html_text = hf.read_text(encoding="utf-8", errors="ignore")
        self.check(hf.stat().st_size > 30000 and "非临床诊断" in html_text, "离线 HTML 导出含 v3.0.1 报告与非临床声明")
        self.check("要不要去看医生？" in html_text and "先看这一页" in html_text and "我需要去看医生吗？" not in html_text, "离线 HTML 包含新的报告第一页")
        for bad in ("档案编号", "CM3-", "D:\\", "C:\\", "/Users/", "file://"):
            self.check(bad not in html_text, "离线 HTML 不含 %s" % bad)
        self.check("何清" not in hf.name, "HTML 文件名不带化名")
        pdf = self.cdp.print_pdf()
        self.check(pdf[:5] == b"%PDF-" and len(pdf) > 20000, "打印 / PDF 输出有效 PDF 字节（%d bytes）" % len(pdf))
        # 打印前同样必须经过隐私确认；取消不打印，确认后才调用 window.print
        self.cdp.eval("window.__printCalls=0; window.print=function(){window.__printCalls=(window.__printCalls||0)+1;}; true")
        self.click('[data-action="print-report"]')
        self.wait_for("!!document.querySelector('#export-privacy-check')", 5, "打印前出现隐私确认")
        self.check("打印" in self.cdp.eval("document.querySelector('#modal-root').innerText"), "打印前隐私确认标题含打印")
        self.click('#modal-root [data-modal-action="cancel"]')
        self.wait_for("!document.querySelector('#export-privacy-check')", 3, "取消打印隐私确认")
        self.check(self.cdp.eval("window.__printCalls || 0") == 0, "取消打印确认不会调用打印")
        self.confirm_export_privacy("print", None)
        self.wait_for("(window.__printCalls || 0) === 1", 3, "确认打印后才调用 window.print")
        self.check(True, "打印 / 保存 PDF 前已弹隐私确认且确认后调用打印")
        time.sleep(0.6)
        # AI：明确勾选后成功
        self.check(cdp.eval("document.querySelector('#ai-enable').checked === false"), "AI 默认关闭（同意框未预先勾选）")
        self.check(cdp.eval("performance.getEntriesByType('resource').every(e => { try { return new URL(e.name).origin === location.origin; } catch (x) { return false; } })"), "报告页在明确启用 AI 前没有外部模型请求")
        consent_text = cdp.eval("document.querySelector('.v2-ai-check').innerText")
        for needle in ("我已知悉并同意", "脱敏摘要仍可能包含健康相关信息", "请只选择你信任的模型服务商"):
            self.check(needle in consent_text, "AI 同意文案包含「%s」" % needle)
        self.cdp.eval("(()=>{const c=document.querySelector('#ai-enable'); if(!c) throw new Error('找不到 AI 同意框'); if(!c.checked) c.click(); return true;})()")
        self.click('[data-action="run-ai"]')
        self.wait_for("window.__V3_E2E__.getState().active.report.ai && window.__V3_E2E__.getState().active.report.ai.status==='ok'", 30, "AI 解读成功返回")
        self.check("AI 深度解读" in cdp.eval("document.querySelector('#report-paper').innerText"), "报告渲染可选 AI 段落（AI 成功）")
        self.check(len(MockUpstream.requests_log) >= 1, "本地代理向上游转发了请求")
        last = MockUpstream.requests_log[-1]["body"]
        prompt = json.dumps(last, ensure_ascii=False)
        self.check("E2E隐私标记文字_v3" not in prompt and "collateralNote" not in prompt and "trials" not in prompt.split("system")[0], "AI 请求不含隐私自由文本/逐试次原始数据")
        self.check("schemaVersion" in prompt and "3.0.1" in prompt and "dimensions" not in prompt, "AI 请求携带 v3 schemaVersion 3.0.1 且无 dimensions")
        # 坏 JSON 回退
        ai_before = self.state()["active"]["report"]["ai"].get("generatedAt")
        self.set_input("#ai-model", "mock-badjson")
        self.click('[data-action="run-ai"]')
        self.wait_for("(()=>{const e=document.querySelector('#ai-error'); return !!e && e.textContent.trim().length>0;})()", 20, "坏 JSON 返回时显示 AI 错误")
        st = self.state()
        self.check(self.cdp.eval("document.querySelector('#ai-error').innerText").find("AI 解读未生成") >= 0, "坏 JSON 错误被明确提示为“AI 解读未生成”并保留本地报告")
        self.check(st["active"]["report"]["ai"].get("generatedAt") == ai_before, "坏 JSON 不会覆盖此前的成功 AI 结果 / 不会标为新的成功")
        self.check(cdp.eval("!!document.querySelector('#report-paper') && document.querySelectorAll('.rpt-task-card').length===4"), "AI 失败时本地报告仍完整保留")
        self.screenshot("08-report-ai-fallback.png", wait_ms=100)

        print("\n[5] 历史记录 + 仅自评状态闸门")
        self.click('[data-action="go-home"]'); self.wait_view("home")
        self.click('[data-action="go-history"]'); self.wait_view("history")
        self.check(cdp.eval("document.querySelectorAll('.history-card').length") == 1, "历史中新增 1 条 v3 记录")
        ht = cdp.eval("document.querySelector('.history-card').innerText")
        self.check("有效性" in ht and "可用任务 4 / 4" in ht and "不可作基线" in ht, "历史卡展示有效性、可用任务数、基线资格")
        self.check("已测维度" not in ht and " / 7" not in ht, "历史卡不再显示七维已测维度")
        self.screenshot("09-history.png", wait_ms=150)
        # 清空 active 需要在 home: go-home then fill state gate selfonly
        self.click('[data-action="go-home"]'); self.wait_view("home")
        self.fill_setup("只自评者", 28, "quick", sleep="4", fatigue="8", gate_choice="selfonly", state_gate_expected=True)
        st = self.state(); a = st["active"]
        self.check(a["setupFlags"].get("selfReportOnly") is True and a["setupFlags"].get("stateGateChoice") == "selfonly", "状态闸门选择只做自评并写入 setupFlags")
        self.check(a.get("taskOrder") == [] and len(a.get("tasks", {})) == 0, "仅自评档案没有行为任务")
        self.check(cdp.eval("document.querySelectorAll('[data-task-card]').length") == 0, "仅自评概览不显示任务卡")
        self.check("仅自评" in cdp.eval("document.body.innerText"), "仅自评提示在概览中可见")
        # 通过继续按钮进入自评
        self.click('[data-action="continue-next-step"]'); self.wait_view("selfreport")
        self.viewport(390, 844, True)
        self.assert_no_overflow("390px 自评")
        self.check(cdp.eval("document.activeElement.matches('.v2-sr-question') && document.querySelector('.v2-sr-option').getBoundingClientRect().bottom<=innerHeight"), "手机自评首屏看到问题及选项，键盘从当前问题继续")
        cdp.eval("document.dispatchEvent(new KeyboardEvent('keydown',{key:'3',repeat:true}));true")
        self.check(not self.state()["active"]["selfReport"]["symptomAnswers"], "按住数字键不重复填写自评")
        self.viewport(1440, 1000, False)
        self.answer_selfreport()
        st = self.state(); self.check(st["active"].get("postState", {}).get("guessing") == "none", "仅自评档案的测试后状态可保存")
        self.click('[data-action="generate-report"]'); self.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "仅自评报告渲染")
        st = self.state(); rep2 = st["active"]["report"]
        self.check(rep2["validity"]["status"] == "partial", "仅自评报告有效性 = 部分有效")
        self.check("仅自评" in self.cdp.eval("document.querySelector('#report-paper').innerText"), "仅自评报告明确说明无行为任务数据")
        self.check(self.cdp.eval("document.querySelectorAll('.rpt-task-card').length") == 0, "仅自评报告无行为任务卡，不伪造任务表现")
        self.check(rep2.get("baseline", {}).get("eligible") is False, "仅自评档案不可作为基线")
        first = cdp.eval("document.querySelector('#rpt-support').innerText")
        self.check("没有行为任务" in first and "你填写的状态、困扰和生活影响" in first, "仅自评第一页只说明填写的信息")
        self.check(all(t not in first for t in ("有效部分所描述的表现", "这次任务里的表现", "这次流程有部分限制")), "仅自评第一页不暗示完成过任务")
        self.assert_no_overflow("仅自评报告")
        self.screenshot("10-report-self-only.png", wait_ms=200)
        self.run_standard_flow()
        self.run_timing_and_sart_faults()
        # E2E 浏览器错误列表
        errs_js = cdp.eval("window.__V3_E2E_ERRORS__ || []")
        self.check(len(errs_js) == 0, "整个浏览器流程无未捕获脚本错误")
        elapsed = time.time() - self.started
        print("\nRESULT: %d checks passed in %.1fs" % (len(self.checks), elapsed))
        return {"checks": self.checks, "elapsed": elapsed, "passed": len(self.checks)}


def main():
    os.environ.setdefault("PYTHONIOENCODING", "utf-8")
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    e2e = V3E2E()
    result = None
    failure = None
    try:
        e2e.start()
        result = e2e.run()
    except Exception as exc:
        failure = {"error": str(exc), "trace": traceback.format_exc()}
        print("E2E FAILED:", exc)
        print(traceback.format_exc())
        try:
            if e2e.cdp:
                e2e.screenshot("_failure.png", wait_ms=50)
                print("page errors:", e2e.cdp.eval("window.__V3_E2E_ERRORS__ || []"))
                print("view:", e2e.cdp.eval("document.body.dataset.view"))
                print("modal:", e2e.cdp.eval("document.querySelector('#modal-root').innerText.slice(0,300)"))
                print("task error:", e2e.cdp.eval("window.__V3_TASK_ERROR__ || ''"))
                print("active tasks:", e2e.cdp.eval("JSON.stringify(Object.fromEntries(Object.entries((window.__V3_E2E__.getState().active||{}).tasks||{}).map(([k,v])=>[k,{status:v.status,trials:(v.trials||[]).length,practiceCompleted:v.practiceCompleted,practiceAccuracy:v.practiceAccuracy,practiceGatePassed:v.practiceGatePassed,ruleCheck:v.ruleCheck}])))"))
        except Exception:
            pass
    finally:
        e2e.stop()
    DOCS.mkdir(parents=True, exist_ok=True)
    if result is not None:
        (DOCS / "v3-e2e-result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        (ROOT / "tests" / "v3-e2e-last.log").write_text("\n".join(e2e.checks), encoding="utf-8")
        print("saved", DOCS / "v3-e2e-result.json")
        return 0
    (ROOT / "tests" / "v3-e2e-last.log").write_text(json.dumps(failure, ensure_ascii=False, indent=2), encoding="utf-8")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
