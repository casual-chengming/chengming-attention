#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用内置 demo 报告重拍宣传用的第一页（桌面 1440×1000 / 手机 390×844）。

背景：E2E 截图里会出现测试用户的 E2E 隐私标记，不能当宣传图。
本脚本只打开 docs/v3/demo-report.html（内置演示数据），不读取用户记录，不上传。
"""
from __future__ import annotations

import base64
import importlib.util
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "docs" / "v3" / "screenshots"

spec = importlib.util.spec_from_file_location("cm_e2e_for_promo", str(ROOT / "tests" / "v3_e2e.py"))
e = importlib.util.module_from_spec(spec)
spec.loader.exec_module(e)


def wait_ready(cdp, timeout=30.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if cdp.eval("document.readyState==='complete' && !!document.querySelector('#report-paper') && !!document.querySelector('#rpt-support')"):
                return
        except Exception:
            pass
        time.sleep(0.1)
    raise TimeoutError("demo 报告未加载完成")


def mark_and_scroll(cdp):
    cdp.eval("""(()=>{
      let f=document.getElementById('promo-demo-flag');
      const first=document.querySelector('#rpt-support');
      if(f){ f.remove(); }
      f=document.createElement('div'); f.id='promo-demo-flag';
      f.textContent='示例报告 · 内置演示数据，非真实用户';
      f.style.cssText='display:flex;justify-content:flex-end;align-items:center;min-height:32px;padding:3px 0;color:#456a60;font:600 12px/1.4 system-ui,sans-serif;letter-spacing:.01em;';
      first.parentNode.insertBefore(f, first);
      document.documentElement.style.scrollBehavior='auto';
      window.scrollTo(0, f.getBoundingClientRect().top + window.scrollY);
      return true;
    })()""")


def shot(cdp, path: Path):
    data = base64.b64decode(cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True}, timeout=60)["data"])
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    print("wrote", path.relative_to(ROOT).as_posix(), len(data), "bytes")


def main():
    edge = e.find_edge()
    port = e.find_free_port()
    profile = tempfile.mkdtemp(prefix="cm-v3-promo-")
    args = [str(edge), "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
            "--disable-extensions", "--disable-background-networking", "--hide-scrollbars",
            "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile, "--window-size=1440,1000", "about:blank"]
    proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    cdp = None
    try:
        pages = None
        for _ in range(120):
            try:
                pages = [t for t in requests.get("http://127.0.0.1:%d/json/list" % port, timeout=0.5).json() if t.get("type") == "page"]
                if pages:
                    break
            except Exception:
                pass
            time.sleep(0.1)
        if not pages:
            raise RuntimeError("Edge 调试端口未就绪")
        cdp = e.CDP(pages[0]["webSocketDebuggerUrl"])
        cdp.send("Page.enable")
        cdp.send("Runtime.enable")
        cdp.send("Emulation.setDeviceMetricsOverride", {"width": 1440, "height": 1000, "deviceScaleFactor": 1, "mobile": False})
        cdp.send("Page.navigate", {"url": (ROOT / "docs" / "v3" / "demo-report.html").as_uri()})
        wait_ready(cdp)
        mark_and_scroll(cdp)
        time.sleep(0.3)
        shot(cdp, SHOTS / "demo-report-first-page-desktop.png")

        cdp.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True})
        time.sleep(0.3)
        mark_and_scroll(cdp)
        time.sleep(0.3)
        shot(cdp, SHOTS / "demo-report-first-page-mobile.png")
    finally:
        if cdp is not None:
            try:
                cdp.close()
            except Exception:
                pass
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == "__main__":
    main()
