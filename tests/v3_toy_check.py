#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.0.1 静态构建 / Toy 验收（真实 Edge + CDP，手机视口，触摸 PointerEvent）。
- build/toy：只含 index.html + assets；位于子路径；默认短版、无 AI、无外链 / 外部请求；
  手机视口完成快速版全流程（实际触摸型 PointerEvent），localStorage、报告、JSON/CSV、PDF、返回首页；
  另在同源 iframe + sandbox 中验证：隐藏导出/打印按钮并显示“完整导出请使用桌面完整版”。
- site/（GitHub Pages 静态体验）：打开即用；报告页仅显示“AI 需本地运行 python server.py”，不显示 AI 配置表单、不请求 AI。
运行：python tests/v3_toy_check.py（需要本地 Edge；不会打开有界面的窗口）
"""
from __future__ import annotations

import functools
import importlib.util
import json
import os
import shutil
import tempfile
import threading
import time
import traceback
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RELEASE = ROOT / "docs" / "release"
SHOTS = RELEASE / "screenshots"


def load_e2e():
    spec = importlib.util.spec_from_file_location("cm_v3_e2e_helpers", str(ROOT / "tests" / "v3_e2e.py"))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m


class QuietHTTP(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


class ToyHarness:
    def __init__(self):
        self.e3 = load_e2e(); self.e3.SHOTS = SHOTS
        self.h = self.e3.V3E2E()
        self.h.AUTO_JS = self.h.AUTO_JS.replace("pointerType:'mouse'", "pointerType:'touch'")
        self.cdp = None; self.httpd = None; self.edge_proc = None; self.profile_dir = tempfile.mkdtemp(prefix="adhd-v3-toy-profile-")
        self.download_dir = Path(tempfile.mkdtemp(prefix="adhd-v3-toy-download-"))
        self.base_url = ""; self.httpd_thread = None

    def check(self, cond, msg):
        if not cond:
            raise AssertionError(msg)
        self.h.checks.append(msg); print("  PASS  " + msg)

    def cdp_eval(self, expr, timeout=20.0):
        return self.cdp.eval(expr, timeout=timeout)

    def wait_for(self, expr, timeout, desc, interval=0.05):
        deadline = time.monotonic() + timeout
        last = None
        while time.monotonic() < deadline:
            last = self.cdp_eval(expr)
            if last:
                return last
            time.sleep(interval)
        errs = []
        try:
            errs = self.cdp_eval("window.__V3_E2E_ERRORS__ || []")
        except Exception:
            pass
        raise TimeoutError("等待超时：%s；last=%r；errors=%r" % (desc, last, errs))

    def navigate(self, url: str):
        self.cdp.send("Page.navigate", {"url": url})

    def launch_edge(self):
        e3 = self.e3
        edge = e3.find_edge(); debug_port = e3.find_free_port()
        args = [str(edge), "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                "--disable-extensions", "--disable-background-networking", "--disable-component-update",
                "--disable-features=msEdgeReadAloud,msEdgeSidebarV2,msEdgeDiscover", "--hide-scrollbars",
                "--remote-debugging-port=%d" % debug_port, "--user-data-dir=" + self.profile_dir,
                "--window-size=390,844", "about:blank"]
        import subprocess
        self.edge_proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        import requests
        for _ in range(100):
            try:
                requests.get("http://127.0.0.1:%d/json/version" % debug_port, timeout=0.5); break
            except Exception:
                time.sleep(0.1)
        else:
            raise RuntimeError("Edge 调试端口未就绪")
        pages = [t for t in requests.get("http://127.0.0.1:%d/json/list" % debug_port, timeout=3).json() if t.get("type") == "page"]
        self.cdp = e3.CDP(pages[0]["webSocketDebuggerUrl"])
        for m in ("Page.enable", "Runtime.enable", "Log.enable", "Network.enable"):
            self.cdp.send(m)
        self.cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
        self.cdp.send("Page.addScriptToEvaluateOnNewDocument", {"source": "window.__V3_E2E_ERRORS__=[];window.addEventListener('error',function(e){window.__V3_E2E_ERRORS__.push(String(e.message||e.error||'error')+' @ '+String(e.filename)+':'+String(e.lineno));});window.addEventListener('unhandledrejection',function(e){window.__V3_E2E_ERRORS__.push('unhandledrejection: '+String(e.reason));});"})
        self.cdp.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
        self.cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 1})
        self.cdp.send("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(self.download_dir), "eventsEnabled": True})
        self.h.cdp = self.cdp

    def start(self):
        SHOTS.mkdir(parents=True, exist_ok=True)
        handler = functools.partial(QuietHTTP, directory=str(ROOT))
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.httpd_thread = threading.Thread(target=self.httpd.serve_forever, daemon=True); self.httpd_thread.start()
        self.base_url = "http://127.0.0.1:%d/" % self.httpd.server_address[1]
        self.launch_edge()
        # verify sub-path deployment (Toy will be on /toy/<slug>/) and relative assets
        self.navigate(self.base_url + "build/toy/?e2e=1")
        self.wait_for("document.readyState==='complete' && !!document.querySelector('.v3-validity-banner')", 20, "Toy 首页加载")
        self.wait_for("window.__V3_E2E__ && window.__V3_E2E__.getState().view==='home'", 8, "Toy 应用初始化")
        print("  Toy subpath URL:", self.base_url + "build/toy/?e2e=1")

    def stop(self):
        if self.httpd:
            try: self.httpd.shutdown(); self.httpd.server_close()
            except Exception: pass
            self.httpd = None
        if self.cdp:
            try: self.cdp.close()
            except Exception: pass
            self.cdp = None
        if self.edge_proc:
            import subprocess
            subprocess.run(["taskkill", "/PID", str(self.edge_proc.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            self.edge_proc = None
        shutil.rmtree(self.profile_dir, ignore_errors=True); shutil.rmtree(self.download_dir, ignore_errors=True)

    def wait_download(self, suffix, timeout=15.0):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            fs = sorted(self.download_dir.glob("*"), key=lambda p: p.stat().st_mtime, reverse=True)
            for f in fs:
                if f.suffix.lower() == suffix.lower() and f.stat().st_size > 50:
                    return f
            time.sleep(0.12)
        raise TimeoutError("下载未出现：" + suffix)

    def clear_downloads(self):
        for f in self.download_dir.glob("*"):
            try: f.unlink()
            except OSError: pass

    def screenshot(self, name, full=False, wait_ms=100):
        return self.h.screenshot(name, full=full, wait_ms=wait_ms)

    def export_confirm(self, action, suffix):
        self.clear_downloads()
        self.h.click('[data-action="%s"]' % action)
        self.wait_for("!!document.querySelector('#export-privacy-check')", 5, "Toy 导出隐私确认")
        self.check(self.cdp_eval("document.querySelector('#export-privacy-check').checked === false"), "Toy 导出隐私确认默认未勾选")
        self.check(self.cdp_eval('document.querySelector(\'#modal-root [data-modal-action="confirm"]\').disabled === true'), "Toy 未勾选隐私确认时不能导出")
        self.cdp_eval("document.querySelector('#export-privacy-check').click(); true")
        self.wait_for('!document.querySelector(\'#modal-root [data-modal-action="confirm"]\').disabled', 2, "Toy 勾选后导出按钮可用")
        self.h.click('#modal-root [data-modal-action="confirm"]')
        return self.wait_download(suffix)

    def run(self):
        cdp = self.cdp; h = self.h
        print("\n[Toy 1] 手机端首页 / 默认短版 / 无 AI / 无外链")
        home = cdp.eval("document.body.innerText")
        for needle in ("不贴标签的注意力自我观察", "为什么做这个", "不卖焦虑", "免费开源", "不诊断 · 不卖课卖药 · 无广告 · 免费开源"):
            self.check(needle in home, "Toy 首页包含「%s」" % needle)
        for label in ("现在有多累？", "最近一周压力有多大？", "开始前此刻有多容易分心？"):
            self.check(label in home, "Toy 手机首页显示文字量表问题「%s」" % label)
        for forbidden in ("0–10", "/10", "疲劳≥7"):
            self.check(forbidden not in home, "Toy 手机首页可见文字不出现旧数值量表「%s」" % forbidden)
        self.check(cdp.eval("document.querySelectorAll('input[type=radio][data-setup]').length") == 15, "Toy 手机首页渲染 15 张五档文字单选卡片")
        self.check(cdp.eval("(()=>{const a=Array.from(document.querySelectorAll('input[type=radio][data-setup]'));return a.every(function(i){const r=i.closest('label').getBoundingClientRect();return r.width>=80 && r.height>=44 && r.left>=-1 && r.right<=innerWidth+1;});})()"), "Toy 手机端五档选项全部在屏内且触控高度 >=44px")
        self.check(cdp.eval("document.querySelector('input[name=\"setup-mode\"]:checked').value === 'quick'"), "Toy 默认选中探索性短版")
        self.check("建议桌面端" in home, "Toy 说明标准版建议桌面端")
        self.check("AI" not in home, "Toy 首页可见文案不出现 AI（无 AI 面板）")
        for gone in ("THREE AGREEMENTS", "MEASUREMENT VALIDITY FIRST", "WHAT YOU WILL DO", "BEFORE YOU TRUST", "BEFORE YOU START", "VALIDITY FIRST", "三个约定"):
            self.check(gone not in home, "Toy 首页不出现旧英文大写眉题 / 旧三卡文案「%s」" % gone)
        self.check("用 8–12 分钟的小任务，看看你的注意力在什么条件下更稳、什么时候更容易耗竭。结果只作自我观察和就医沟通，不替你下诊断。" in cdp.eval("document.querySelector('.hero__lead').innerText"), "Toy 首页 hero 副文案已更新")
        self.check(cdp.eval("document.querySelectorAll('.v3-promise').length === 0 && !!document.querySelector('.v3-why')"), "Toy 首页不渲染三张同构大卡，改用“为什么做这个”")
        self.check(cdp.eval("!document.querySelector('#ai-console') && !document.querySelector('[data-action=\"run-ai\"]') && !document.querySelector('#ai-enable')"), "Toy DOM 无 AI 控制台 / 同意框 / 生成按钮")
        self.check(cdp.eval("Array.from(document.querySelectorAll('a[href]')).every(a => !/^(https?:|tel:)/i.test(a.getAttribute('href')))"), "Toy 首页无外链 / tel: 链接")
        self.check(cdp.eval("performance.getEntriesByType('resource').every(e => {try{return new URL(e.name).origin===location.origin}catch(x){return false;}})"), "Toy 首页资源全部同源，无外部请求")
        self.check(cdp.eval("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), "Toy 手机首页无横向溢出")
        self.screenshot("toy-home-mobile.png", wait_ms=200)

        print("\n[Toy 2] 手机触摸快速版全流程（实际触摸 PointerEvent）")
        h.fill_setup("Toy测试", 31, "quick")
        st = h.state(); self.check(st["active"]["mode"] == "quick" and st["active"]["taskOrder"] == ["sart", "flanker", "visual_search", "time_estimation"], "Toy 手机端已建立探索性短版及固定顺序")
        h.assert_no_overflow("Toy 手机流程概览")
        self.screenshot("toy-overview-mobile.png", full=True, wait_ms=150)
        rec = h.run_task("sart", 60)
        self.check(len(rec["trials"]) == 60 and cdp.eval("JSON.parse(localStorage.getItem('adhd.v3.active')).tasks.sart.status === 'done'"), "Toy 第 1 个任务完成并写入 localStorage")
        recf = h.run_task("flanker", 40)
        touch_types = [t.get("micro", {}).get("pointerType") for t in recf["trials"]]
        self.check("touch" in touch_types, "Flanker 在手机端由 pointerType=touch 的 PointerEvent 完成（非鼠标事件）")
        h.run_task("visual_search", 16); h.run_task("time_estimation", 12)
        st = h.state(); self.check(all(st["active"]["tasks"][k]["status"] == "done" for k in ("sart", "flanker", "visual_search", "time_estimation")), "Toy 手机端 4 个任务全部完成")
        cdp.eval("document.querySelector('[data-self-card] [data-action]').click(); true")
        h.answer_selfreport()
        self.check(bool(cdp.eval("!!document.querySelector('[data-action=\"generate-report\"]')")), "Toy 手机端可完成 6 部分自评并看到生成报告")
        h.click('[data-action="generate-report"]'); h.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "Toy 报告渲染")
        rep_text = cdp.eval("document.querySelector('#report-paper').innerText")
        for needle in ("数据有效性", "先看这一页", "要不要去看医生？", "你不是一道需要被评分的题。", "接下来可以做什么", "测试后状态", "重测趋势", "技术附录"):
            self.check(needle in rep_text, "Toy 手机报告包含「%s」" % needle)
        self.check(cdp.eval("!document.querySelector('#ai-console') && !document.querySelector('[data-action=\"run-ai\"]')"), "Toy 报告不含 AI 面板")
        self.check("AI" not in cdp.eval("document.querySelector('#report-paper').innerText"), "Toy 报告可见文字不含 AI（此构建已移除 AI）")
        self.check("tel:" not in cdp.eval("document.querySelector('#report-paper').innerHTML"), "Toy 支持页无 tel: 链接")
        self.check(cdp.eval("Array.from(document.querySelectorAll('a[href]')).every(a => !/^(https?:|tel:)/i.test(a.getAttribute('href')))"), "Toy 报告无外链 / tel: 链接")
        self.check(cdp.eval("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1"), "Toy 手机报告无横向溢出")
        self.check(cdp.eval("document.querySelectorAll('.rpt-meta-grid strong').length===7 && Array.from(document.querySelectorAll('.rpt-meta-grid strong')).every(e=>e.scrollWidth<=e.clientWidth+1)"), "手机封面的记录时间和版本字段完整显示")
        self.screenshot("toy-report-mobile.png", wait_ms=150)
        cdp.eval("document.querySelector('#rpt-support').scrollIntoView({block:'start'}); true"); time.sleep(0.2)
        self.screenshot("toy-report-support-mobile.png", wait_ms=100)
        self.check(cdp.eval("performance.getEntriesByType('resource').every(e => {try{return new URL(e.name).origin===location.origin}catch(x){return false;}})"), "Toy 完整流程后资源仍全部同源，无外部请求")

        print("\n[Toy 3] Toy 手机端导出 / 打印 / 返回")
        jf = self.export_confirm("export-json", ".json"); ej_text = jf.read_text(encoding="utf-8"); ej = json.loads(ej_text)
        self.check(ej.get("schemaVersion") == "3.0.1" and "id" not in ej.get("record", {}) and "profileKey" not in ej.get("record", {}), "Toy 可导出 JSON（schemaVersion 3.0.1，去除档案 ID / profileKey）")
        self.check("CM3-" not in ej_text and "档案编号" not in ej_text, "Toy JSON 不出现可读档案号")
        self.check(len(ej["record"]["tasks"]["sart"]["trials"]) == 60 and "micro" in ej["record"]["tasks"]["sart"]["trials"][0], "Toy JSON 含原始试次 / micro")
        cf = self.export_confirm("export-csv", ".csv"); lines = cf.read_text(encoding="utf-8-sig").splitlines()
        self.check(len(lines) == 1 + 60 + 40 + 16 + 12 and "pointerSamples" in lines[0] and "samplingIntervalMs" in lines[0], "Toy 可导出 CSV 原始试次（128 行 + 表头）")
        pdf = cdp.print_pdf()
        self.check(pdf[:5] == b"%PDF-" and len(pdf) > 20000, "Toy 报告可打印 / 保存 PDF（%d bytes）" % len(pdf))
        h.click('[data-action="go-home"]'); h.wait_view("home")
        self.check(cdp.eval("localStorage.getItem('adhd.v3.active') === null && JSON.parse(localStorage.getItem('adhd.v3.history') || '[]').length === 1"), "Toy 返回首页成功；active 清理、history 保存在本地 localStorage")
        self.check(cdp.eval("window.__V3_E2E_ERRORS__.length === 0"), "Toy 手机全流程无未捕获脚本错误")

        print("\n[Toy 4] 同源 iframe + sandbox 限制：隐藏导出/打印并提示桌面完整版")
        wrapper = ROOT / "tests" / "_toy_iframe_probe.html"
        wrapper.write_text('<!doctype html><meta charset="utf-8"><title>toy iframe probe</title><style>html,body{margin:0} iframe{display:block;width:390px;height:844px;border:0}</style><body><iframe id="toy-frame" sandbox="allow-scripts allow-same-origin" src="' + urllib.parse.quote(self.base_url + "build/toy/?e2e=1", safe=":/?=&") + '"></iframe></body>', encoding="utf-8")
        try:
            self.navigate(self.base_url + "tests/_toy_iframe_probe.html")
            self.wait_for("(()=>{try{const f=document.getElementById('toy-frame');return !!(f&&f.contentWindow&&f.contentWindow.__V3_E2E__&&f.contentWindow.__V3_E2E__.getState().view==='home')}catch(e){return false}})()", 20, "iframe Toy 初始化")
            self.check(cdp.eval("(()=>{try{return document.getElementById('toy-frame').contentWindow.__CHENGMING_TOY__===true}catch(e){return false}})()"), "iframe 内运行的是 Toy 构建（window.__CHENGMING_TOY__）")
            self.check(cdp.eval("(()=>{try{return document.getElementById('toy-frame').contentDocument.querySelector('.v3-validity-banner')!==null}catch(e){return false}})()"), "iframe 内 Toy 首页正常渲染")
            cdp.eval("(()=>{const f=document.getElementById('toy-frame');f.contentDocument.querySelector('[data-action=\"open-demo\"]').click();return true})()")
            self.wait_for("(()=>{try{const f=document.getElementById('toy-frame');return !!(f&&f.contentDocument&&f.contentDocument.querySelector('#report-paper'))}catch(e){return false}})()", 15, "iframe 示例报告渲染")
            self.check(cdp.eval("(()=>{const d=document.getElementById('toy-frame').contentDocument;return !!d.querySelector('#rpt-support') && d.querySelector('#report-paper').innerText.indexOf('你不是一道需要被评分的题。')>=0})()"), "iframe 内示例报告含《先看这一页》")
            self.check(cdp.eval("(()=>{const d=document.getElementById('toy-frame').contentDocument;const a=d.querySelector('.report-actions');return !!a && a.innerText.indexOf('完整导出请使用桌面完整版')>=0})()"), "iframe 内显示“完整导出请使用桌面完整版”提示")
            self.check(cdp.eval("(()=>{const d=document.getElementById('toy-frame').contentDocument;return d.querySelectorAll('.report-actions [data-action=\"export-json\"],.report-actions [data-action=\"export-csv\"],.report-actions [data-action=\"export-html\"],.report-actions [data-action=\"print-report\"]').length===0})()"), "iframe 内隐藏所有导出 / 打印按钮（不留坏按钮）")
            self.check(cdp.eval("(()=>{const f=document.getElementById('toy-frame');const es=[...performance.getEntriesByType('resource'),...f.contentWindow.performance.getEntriesByType('resource')];return es.every(e=>{try{return new URL(e.name).origin===location.origin}catch(x){return false}})})()"), "iframe Toy 全部资源同源，无外部请求")
            self.screenshot("toy-iframe-report.png", wait_ms=150)
        finally:
            try: wrapper.unlink()
            except OSError: pass

        print("\n[Pages] 静态 GitHub Pages 体验：立刻可用；无 AI 后端，不显示 AI 表单 / 不请求 AI")
        self.navigate(self.base_url + "site/?e2e=1")
        self.wait_for("document.readyState==='complete' && !!document.querySelector('.v3-validity-banner') && window.__V3_E2E__ && window.__V3_E2E__.getState().view==='home'", 20, "Pages 静态首页加载")
        self.check("不贴标签的注意力自我观察" in cdp.eval("document.body.innerText") and "开始探索" in cdp.eval("document.body.innerText"), "Pages 静态首页使用新首页与开始探索 CTA")
        self.check(cdp.eval("!document.querySelector('#ai-console')"), "Pages 首页没有 AI 面板")
        cdp.eval("document.querySelector('[data-action=\"open-demo\"]').click(); true"); h.wait_view("report"); self.wait_for("!!document.querySelector('#report-paper')", 10, "Pages 示例报告渲染")
        ai_console = cdp.eval("document.querySelector('#ai-console') ? document.querySelector('#ai-console').innerText : ''")
        for needle in ("AI 需本地运行 python server.py", "在线静态版不含 AI 后端", "不需要填写 API Key"):
            self.check(needle in ai_console, "Pages 报告 AI 提示包含「%s」" % needle)
        self.check(cdp.eval("!document.querySelector('#ai-enable') && !document.querySelector('#ai-base-url') && !document.querySelector('#ai-model') && !document.querySelector('#ai-api-key') && !document.querySelector('[data-action=\"run-ai\"]')"), "Pages 报告不显示 AI 同意框 / Key 表单 / 生成按钮")
        self.check(cdp.eval("performance.getEntriesByType('resource').every(e => {try{return new URL(e.name).origin===location.origin}catch(x){return false;}})"), "Pages 报告加载与展示未发起外部请求")
        self.check("先看这一页" in cdp.eval("document.querySelector('#report-paper').innerText") and "要不要去看医生？" in cdp.eval("document.querySelector('#report-paper').innerText"), "Pages 示例报告同样含第一页")
        self.screenshot("site-demo-report.png", wait_ms=150)
        cdp.send("Emulation.setDeviceMetricsOverride", {"width": 1440, "height": 1000, "deviceScaleFactor": 1, "mobile": False})
        self.navigate(self.base_url + "site/?e2e=1"); self.wait_for("document.readyState==='complete' && !!document.querySelector('.v3-validity-banner')", 15, "Pages 桌面首页")
        self.screenshot("site-home.png", wait_ms=450)

        errs = cdp.eval("window.__V3_E2E_ERRORS__ || []")
        self.check(len(errs) == 0, "全部静态构建流程无未捕获脚本错误")
        print("\nRESULT: %d toy/static checks passed" % len(h.checks))
        return {"passed": len(h.checks), "checks": h.checks}

    def run_safe(self):
        result = None; failure = None
        try:
            self.start(); result = self.run()
        except Exception as exc:
            failure = {"error": str(exc), "trace": traceback.format_exc()}
            print("TOY CHECK FAILED:", exc); print(traceback.format_exc())
            try:
                print("view:", self.cdp_eval("document.body.dataset.view"))
                print("errors:", self.cdp_eval("window.__V3_E2E_ERRORS__ || []"))
                print("text:", self.cdp_eval("document.body.innerText.slice(0,500)"))
                self.screenshot("_toy_failure.png", wait_ms=50)
            except Exception:
                pass
        finally:
            self.stop()
        RELEASE.mkdir(parents=True, exist_ok=True)
        out = RELEASE / "v3-toy-check-result.json"
        if result is not None:
            out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"); print("saved", out); return 0
        out.write_text(json.dumps({"passed": len(self.h.checks), "failure": failure}, ensure_ascii=False, indent=2), encoding="utf-8")
        return 1


if __name__ == "__main__":
    raise SystemExit(ToyHarness().run_safe())
