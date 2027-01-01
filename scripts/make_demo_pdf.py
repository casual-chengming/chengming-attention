#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Print docs/v3/demo-report.html to docs/v3/demo-report.pdf via local Edge headless."""
from __future__ import annotations

import importlib.util
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("cm_e2e", str(ROOT / "tests" / "v3_e2e.py"))
e = importlib.util.module_from_spec(spec); spec.loader.exec_module(e)


def main():
    edge = e.find_edge(); port = e.find_free_port(); profile = tempfile.mkdtemp(prefix="cm-v3-demo-pdf-")
    proc = subprocess.Popen([str(edge), "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--hide-scrollbars", "--remote-debugging-port=%d" % port, "--user-data-dir=" + profile, "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                pages = [t for t in requests.get("http://127.0.0.1:%d/json/list" % port, timeout=0.5).json() if t.get("type") == "page"]
                if pages: break
            except Exception:
                pass
            time.sleep(0.1)
        else:
            raise TimeoutError("Edge 未建立打印页面")
        cdp = e.CDP(pages[0]["webSocketDebuggerUrl"]); cdp.send("Page.enable"); cdp.send("Runtime.enable")
        cdp.send("Emulation.setDeviceMetricsOverride", {"width": 1180, "height": 1000, "deviceScaleFactor": 1, "mobile": False})
        cdp.send("Page.navigate", {"url": (ROOT / "docs/v3/demo-report.html").as_uri()})
        for _ in range(150):
            if cdp.eval("document.readyState==='complete' && !!document.querySelector('#report-paper') && document.querySelector('#report-paper').innerText.indexOf('要不要去看医生？') >= 0 && document.querySelector('#report-paper').innerText.indexOf('先看这一页') >= 0"):
                break
            time.sleep(0.1)
        else:
            raise TimeoutError("示例报告未加载完整，保留已有 PDF")
        pdf = cdp.print_pdf(timeout=120)
        (ROOT / "docs/v3/demo-report.pdf").write_bytes(pdf)
        print("demo-report.pdf bytes", len(pdf))
        cdp.close()
    finally:
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == "__main__":
    main()
