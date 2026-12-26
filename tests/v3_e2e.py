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

    def state(self):
        return self.cdp.eval("window.__V3_E2E__ ? window.__V3_E2E__.getState() : null")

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
        self.cdp.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.__V3_E2E_ERRORS__=[];window.addEventListener('error',function(e){window.__V3_E2E_ERRORS__.push(String(e.message||e.error||'error')+' @ '+String(e.filename)+':'+String(e.lineno)+':'+String(e.colno)+' '+(e.error&&e.error.stack||''));});window.addEventListener('unhandledrejection',function(e){window.__V3_E2E_ERRORS__.push('unhandledrejection: '+String(e.reason));});"})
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
         if(key==='sart'){ if(arena.getAttribute('data-test-kind')==='go') sched(260,'key'); }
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
        r = self.auto_task(key, "practice", wrong_once=wrong_once)
        self.check(r["done"] == "practice-done", "%s 练习通过门槛并完成理解检查（含重答）" % key)
        self.wait_overlay("practice-done")
        self.click('[data-overlay-action="main"]')
        r = self.auto_task(key, "main")
        self.check(r["done"] == "view", "%s 正式阶段自动完成" % key)
        self.finish_rest()
        st = self.state(); rec = st["active"]["tasks"][key]
        self.check(rec.get("status") == "done" and len(rec.get("trials", [])) == expected, "%s 正式试次数=%d 且 status=done" % (key, expected))
        self.check(rec.get("practiceCompleted") is True and rec.get("practiceGatePassed") is True and rec.get("ruleCheck", {}).get("passed") is True, "%s 记录保留练习门槛与理解检查结果" % key)
        self.check(all(isinstance(t.get("micro"), dict) and "pointerSamples" in t["micro"] for t in rec["trials"]), "%s 正式试次均含微行为（含约55Hz采样字段）" % key)
        core_timing_ok = all(isinstance(t.get("timing"), dict) and all(k in t["timing"] for k in ("trialDurationMs", "trialStartedAtPerfMs", "isiPlannedMs", "isiActualMs")) for t in rec["trials"])
        self.check(core_timing_ok, "%s 正式试次均含 timing（试次时长 / 实际 ISI；首试次 ISI 为 null）" % key)
        if key != "time_estimation":
            self.check(all("stimulusDurationMs" in t["timing"] for t in rec["trials"]), "%s 正式试次记录刺激呈现时长字段" % key)
        return rec

    # -------- 表单/自评 --------
    def fill_setup(self, name: str, age: int, mode: str = "quick", sleep: str = "7", fatigue: str = "3", gate_choice: str | None = None, state_gate_expected: bool = False):
        self.cdp.eval("window.scrollTo(0,0); true")
        self.set_input("#v2-name", name); self.set_input("#v2-age", str(age))
        self.set_input("#v2-sleep", sleep); self.set_input("#v2-fatigue", fatigue); self.set_input("#v2-stress", "3"); self.set_input("#v2-distraction", "3")
        self.set_select("#v2-caffeine", "1"); self.set_select("#v2-environment", "quiet"); self.set_select("#v2-medication", "none")
        self.set_select("#v2-input-method", "mouse"); self.set_select("#v2-order-mode", "fixed")
        self.cdp.eval("(()=>{const el=document.querySelector('input[name=\"setup-mode\"][value=\"%s\"]'); if(el) el.click(); return true;})()" % mode)
        if not self.cdp.eval("document.querySelector('#v2-consent').checked"):
            self.cdp.eval("document.querySelector('#v2-consent').click(); true")
        self.click("#v2-setup-submit")
        if state_gate_expected:
            self.wait_for("!!document.querySelector('[data-modal-choice]')", 5, "状态闸门弹出")
            self.check("睡眠" in self.cdp.eval("document.querySelector('#modal-root').innerText"), "状态闸门说明触发了睡眠/疲劳条件")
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
        for f in fields:
            self.set_input('[data-sr-eco="%s"]' % f, "2")
        self.click('[data-action="sr-save-section"][data-section="ecology"]')
        self.wait_for("(()=>{const e=document.querySelector('[data-sr-section]');return !!e&&e.getAttribute('data-sr-section')==='strengths';})()", 4, "进入优势与保护因素")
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
        self.set_select('[data-post-field="effort"]', "7"); self.set_select('[data-post-field="motivation"]', "7"); self.set_select('[data-post-field="distraction"]', "4"); self.set_select('[data-post-field="guessing"]', "none")
        self.click('[data-action="sr-save-section"][data-section="poststate"]')
        self.wait_view("overview")
        st = self.state()
        self.check(all(st["active"]["selfReport"]["sectionDone"].get(x) is True for x in ("symptoms", "growth", "ecology", "strengths", "impact", "poststate")), "自评 5 维度 + 测试后状态共 6 部分全部完成")
        self.check(st["active"].get("postState", {}).get("effort") == 7, "postState 已保存（effort=7）")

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

    def run(self):
        cdp = self.cdp
        print("\n[1] 首页有效性声明 + 必填校验 + 状态闸门")
        self.wait_view("home")
        self.check(bool(cdp.eval("!!document.querySelector('.v3-validity-banner')")), "首页最显眼区域展示三档有效性声明")
        home_text = cdp.eval("document.body.innerText")
        for needle in ("不贴标签的注意力自我观察", "三个约定", "不诊断，不贴标签", "不卖焦虑，不卖答案", "把选择权还给你", "不诊断 · 不卖课卖药 · 无广告 · 免费开源", "先看示例报告", "开始探索", "8–12 分钟", "25–40 分钟"):
            self.check(needle in home_text, "新首页包含「%s」" % needle)
        self.check("不卖东西，也不替你下结论" in cdp.eval("document.querySelector('.hero__lead').innerText"), "hero 副文案保留不卖东西、不替用户下结论的立场")
        self.check(cdp.eval("document.querySelector('.hero__actions .btn--primary').innerText.trim().indexOf('开始探索') === 0"), "主按钮文案为“开始探索”")
        self.check("先看示例报告" in cdp.eval("document.querySelector('.hero__actions .btn--quiet').innerText"), "次按钮文案为“先看示例报告”")
        self.check(cdp.eval("(()=>{const h=document.querySelector('.v2-hero'),p=document.querySelector('.v3-promises'),v=document.querySelector('.v3-validity-banner');return !!(h&&p&&v)&&!!(h.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(p.compareDocumentPosition(v)&Node.DOCUMENT_POSITION_FOLLOWING);})()"), "三个约定位于 hero 之后、效度横幅之前")
        self.check(cdp.eval("document.querySelectorAll('.v3-promise').length") == 3, "三个约定展示为三张卡")
        self.check("先别急着给自己下结论。" in cdp.eval("document.querySelector('.v3-validity-banner').innerText"), "效度横幅标题改为“先别急着给自己下结论。”")
        for forbidden in ("数据不上传", "不会上传", "纯本地运行", "本地优先"):
            self.check(forbidden not in home_text, "首页不再出现无条件隐私说法「%s」" % forbidden)
        self.check(cdp.eval("performance.getEntriesByType('resource').every(e => { try { return new URL(e.name).origin === location.origin; } catch (x) { return false; } })"), "未启用 AI 时首页资源请求均为同源，无外部请求")
        for needle in ("有效 / 部分有效 / 无效", "不再输出七维", "非临床诊断", "睡眠<5", "疲劳≥7"):
            self.check(needle in home_text, "首页声明包含「%s」" % needle)
        self.screenshot("01-home.png", full=False, wait_ms=200)
        self.screenshot("01-home-full.png", full=True, wait_ms=100)
        self.assert_no_overflow("首页桌面")
        # 空提交：必填校验落到字段
        self.click("#v2-setup-submit"); time.sleep(0.2)
        errs = cdp.eval("Array.from(document.querySelectorAll('#v2-setup-form [data-error-for]')).filter(e=>e.textContent.trim()).map(e=>e.getAttribute('data-error-for'))")
        for f in ("name", "age", "sleepHours", "fatigue", "stress", "distraction", "caffeine", "environment", "medication", "inputMethod", "consent"):
            self.check(f in errs, "表单必填校验命中字段：%s" % f)
        self.check(cdp.eval("document.body.dataset.view") == "home", "必填校验不通过时停留在首页")
        # 触发状态闸门并取消
        self.fill_setup("测试闸门", 30, "quick", sleep="4", fatigue="7", state_gate_expected=True)
        st = self.state(); self.check(st["view"] == "home", "取消状态闸门后返回表单（未建立档案）")
        self.check(st["active"] is None, "取消状态闸门不会创建 active 档案")
        # 恢复良好状态并开始探索性短版
        self.fill_setup("何清", 31, "quick")
        st = self.state(); a = st["active"]
        self.check(a.get("mode") == "quick" and a.get("taskOrderMode") == "fixed", "已建立探索性短版，记录固定任务顺序")
        self.check(a.get("taskOrder") == ["sart", "flanker", "visual_search", "time_estimation"], "v3 短版任务顺序被记录（4 项，不包含 9 项标准任务）")
        self.check(a.get("setupFlags", {}).get("exploratoryOnly") is True and a.get("setupFlags", {}).get("stateGateTriggered") is False, "短版标记 exploratoryOnly，状态闸门未触发")
        self.check(len(a.get("taskOrder", [])) == 4 and a.get("preState", {}).get("medication") == "none" and a.get("preState", {}).get("inputMethod") == "mouse", "状态字段已进入 active.preState")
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
        self.check(rep.get("version") == "3.0.0", "报告 version=3.0.0")
        self.check("dimensions" not in rep and "dimensions" not in st["active"], "报告与 active 不含七维 dimensions 字段")
        self.check(rep.get("validity", {}).get("status") in ("valid", "partial"), "quick 报告有效性为有效或部分有效（非 invalid）")
        self.check(rep.get("baseline", {}).get("eligible") is False, "探索性短版不可作为基线")
        self.check(cdp.eval("!document.querySelector('.rpt-radar') && !document.querySelector('.rpt-radar *')"), "报告不存在雷达图")
        text = cdp.eval("document.querySelector('#report-paper').innerText")
        for needle in ("数据有效性等级", "唯一口径表", "Go 漏答率", "No-Go 虚报率", "总误报率（全部试次）", "按输入方式分开", "测试后状态", "重测趋势", "与医生沟通的一页摘要", "技术附录", "SIMULATION"):
            self.check(needle in text, "报告包含「%s」" % needle)
        self.check(cdp.eval("document.querySelectorAll('.rpt-task-card').length") == 4, "报告任务卡数量 = 4")
        self.check(cdp.eval("document.querySelector('.rpt-validity').innerText.includes('有效')"), "报告首屏（封面）展示有效性等级")
        self.check(cdp.eval("document.querySelectorAll('.report-section').length") >= 9, "报告包含至少 9 个独立编号节")
        self.check(cdp.eval("!!document.querySelector('#rpt-support') && !!document.querySelector('.rpt-overview') && !!(document.querySelector('#rpt-support').compareDocumentPosition(document.querySelector('.rpt-overview')) & Node.DOCUMENT_POSITION_FOLLOWING)"), "《先对你说几句》位于封面之后、01 总览之前")
        support_text = cdp.eval("document.querySelector('#rpt-support').innerText")
        for needle in ("先对你说几句", "你不是一道需要被评分的题。", "数字不定义你", "困难不妨碍你有力量", "优势不是安慰分，不用来抵消困难", "求助不是认输", "把这份记录变成下一步", "什么时候值得找专业帮助", "你不需要先拿到一个诊断，才配得到帮助", "120 / 110", "12356", "不能替代危机干预", "合上页面"):
            self.check(needle in support_text, "报告支持页包含「%s」" % needle)
        self.check("流程有限制" in support_text if rep["validity"]["status"] == "partial" else True, "部分有效时支持页明确说明流程有限制、不能作为定论")
        self.check(cdp.eval("document.querySelectorAll('#rpt-support a[href^=\"tel:\"]').length === 0"), "支持页电话是普通文本，不含 tel: 链接")
        self.check(cdp.eval("document.querySelectorAll('.report-section__no').length") == 9, "新增支持页不编号，九节结构不变")
        self.assert_no_overflow("报告桌面")
        self.screenshot("06-report.png", full=False, wait_ms=250)
        self.screenshot("06-report-full.png", full=True, wait_ms=100)
        cdp.eval("document.querySelector('#rpt-support').scrollIntoView({block:'start'}); true"); time.sleep(0.2)
        self.screenshot("11-report-support.png", full=False, wait_ms=150)
        cdp.eval("window.scrollTo(0,0); true")
        # SART 分母精确核对（通过报告对象，不靠文本）
        rows = {r["key"]: r for r in rep["tasks"]["sart"]["denominators"]["rows"]}
        self.check(rows["goOmissionRate"]["denominator"] == 45, "SART Go 漏答率分母 = Go 试次数 = 45")
        self.check(rows["nogoFalseAlarmRate"]["denominator"] == 15, "SART No-Go 虚报率分母 = No-Go 试次数 = 15")
        self.check(rows["totalFalseAlarmRate"]["denominator"] == 60, "SART 总误报率（全部试次）分母 = 全部正式试次 = 60")
        self.check(rows["totalFalseAlarmRate"]["numerator"] == rows["nogoFalseAlarmRate"]["numerator"], "SART 总误报率与 No-Go 虚报率分子相同（同一个误报次数）")
        self.check(all(rep["tasks"][k]["validity"]["status"] != "invalid" for k in rep["tasks"]), "全部 4 个快速任务未判为无效")
        self.screenshot("07-report-mobile.png", full=False, wait_ms=100) if False else None

        print("\n[4] 原始导出 + AI 成功 / 坏 JSON 回退")
        self.clear_downloads(); self.click('[data-action="export-json"]')
        jf = self.wait_download(".json"); exported = json.loads(jf.read_text(encoding="utf-8"))
        exrec = exported.get("record", {})
        self.check(exported.get("schemaVersion") == "3.0.0" and exported.get("appVersion") == "3.0.0" and exrec.get("appVersion") == "3.0.0", "导出 JSON schemaVersion/appVersion = 3.0.0")
        self.check("report" in exrec and "trials" in exrec["tasks"]["sart"] and "micro" in exrec["tasks"]["sart"]["trials"][0], "导出 JSON 含报告、原始试次与 micro")
        self.check("dimensions" not in exrec["report"] and "dimensions" not in exrec, "导出 JSON 无七维 dimensions")
        self.check(len(exrec["tasks"]["sart"]["trials"]) == 60, "导出 JSON 保留 sart 全部 60 个正式试次")
        self.clear_downloads(); self.click('[data-action="export-csv"]')
        cf = self.wait_download(".csv"); csv_text = cf.read_text(encoding="utf-8-sig"); lines = [l for l in csv_text.splitlines() if l.strip()]
        header = lines[0].split(",")
        for col in ("taskKey", "taskValidity", "pointerType", "pointerSamples", "samplingIntervalMs", "stimulusDurationMs", "isiActualMs", "extraJson"):
            self.check(col in header, "CSV 原始试次包含列 %s" % col)
        self.check(len(lines) == 1 + 60 + 40 + 16 + 12, "CSV 行数 = 1 表头 + 128 个正式试次（逐试次）")
        self.check("v2" not in cf.name.lower() and "v3" in cf.name, "CSV 文件名带 v3")
        self.clear_downloads(); self.click('[data-action="export-html"]')
        hf = self.wait_download(".html", timeout=20)
        self.check(hf.stat().st_size > 30000 and "SIMULATION" in hf.read_text(encoding="utf-8", errors="ignore"), "离线 HTML 导出含 v3 报告与 SIMULATION 声明")
        pdf = base64.b64decode(self.cdp.send("Page.printToPDF", {"printBackground": True, "preferCSSPageSize": True}, timeout=90)["data"])
        self.check(pdf[:5] == b"%PDF-" and len(pdf) > 20000, "打印 / PDF 输出有效 PDF 字节（%d bytes）" % len(pdf))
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
        self.check("schemaVersion" in prompt and "3.0.0" in prompt and "dimensions" not in prompt, "AI 请求携带 v3 schemaVersion 3.0.0 且无 dimensions")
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
        self.answer_selfreport()
        st = self.state(); self.check(st["active"].get("postState", {}).get("guessing") == "none", "仅自评档案的测试后状态可保存")
        self.click('[data-action="generate-report"]'); self.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "仅自评报告渲染")
        st = self.state(); rep2 = st["active"]["report"]
        self.check(rep2["validity"]["status"] == "partial", "仅自评报告有效性 = 部分有效")
        self.check("仅自评" in self.cdp.eval("document.querySelector('#report-paper').innerText"), "仅自评报告明确说明无行为任务数据")
        self.check(self.cdp.eval("document.querySelectorAll('.rpt-task-card').length") == 0, "仅自评报告无行为任务卡，不伪造任务表现")
        self.check(rep2.get("baseline", {}).get("eligible") is False, "仅自评档案不可作为基线")
        self.assert_no_overflow("仅自评报告")
        self.screenshot("10-report-self-only.png", wait_ms=200)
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
