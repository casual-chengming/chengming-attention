#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""澄明 v3 · Schema / 脱敏载荷 / 服务端 AI 校验检查
用当前 JS 生成 demo session 与 deidentified payload，使用 jsonschema Draft 2020-12 校验；
再调用 server.py 的白名单重建、AI 返回校验和策略防线。也把 demo 导出为 docs/v3 的样例文件。
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs" / "v3"
SCHEMA = json.loads((ROOT / "docs" / "schema_v3.json").read_text(encoding="utf-8"))
PASS = []


def node_path() -> str:
    for p in (os.environ.get("DSH_ELECTRON"), r"D:\APPlication\ds\DeepSeek Harness.exe", os.environ.get("NODE")):
        if p and Path(p).is_file():
            return p
    raise RuntimeError("无法定位 Node/Electron，可设置 DSH_ELECTRON")


def validate(instance, ref: str | None = None, label: str = "instance") -> list:
    schema = SCHEMA if ref is None else {"$schema": SCHEMA["$schema"], "$defs": SCHEMA["$defs"], "$ref": ref}
    errs = sorted(Draft202012Validator(schema).iter_errors(instance), key=lambda e: list(e.path))
    if errs:
        print("FAIL schema", label, len(errs))
        for e in errs[:8]:
            print("  -", "/".join(str(x) for x in e.absolute_path), "::", e.message[:400])
    else:
        print("  PASS schema", label)
        PASS.append("schema " + label)
    return errs


def main() -> int:
    Draft202012Validator.check_schema(SCHEMA)
    print("  PASS schema_v3.json 本身是有效的 Draft 2020-12 schema")
    PASS.append("schema_v3.json Draft202012 check_schema")
    DOCS.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="cm-v3-schema-"))
    js_file = tmp / "gen.cjs"
    out_file = tmp / "out.json"
    js = "\n".join([
        "const fs=require('fs');",
        "const root=process.argv[2];",
        "require(root+'/assets/js/data.js'); require(root+'/assets/js/metrics.js'); require(root+'/assets/js/demo.js'); require(root+'/assets/js/report.js');",
        "const d=globalThis.ADHDV2.makeDemoSession(); const p=globalThis.ADHDV2.Metrics.buildDeidentifiedPayload(d,d.report);",
        "const html=globalThis.ADHDV2.Report.renderArticle(d);",
        "fs.writeFileSync(process.argv[3], JSON.stringify({session:d, payload:p, htmlLength:html.length}));",
        "fs.writeFileSync(process.argv[4], html);",
        "fs.writeFileSync(process.argv[5], JSON.stringify({appVersion:d.appVersion,exportedAt:new Date().toISOString(),record:d}, null, 2));",
    ])
    js_file.write_text(js, encoding="utf-8")
    env = dict(os.environ); env["ELECTRON_RUN_AS_NODE"] = "1"
    subprocess.run([node_path(), str(js_file), str(ROOT), str(out_file), str(tmp / "demo-report.html"), str(tmp / "demo-data-export.json")], check=True, cwd=str(ROOT), env=env)
    data = json.loads(out_file.read_text(encoding="utf-8"))
    session, payload = data["session"], data["payload"]
    errs = validate(session, None, "demo 标准版 session（含 report）")
    errs += validate(payload, "#/$defs/deidentifiedPayload", "demo deidentified payload")
    assert data["htmlLength"] > 50000
    PASS.append("demo report html length=%d" % data["htmlLength"])
    # 明确反七维 / 反 v2 字段
    assert "dimensions" not in session and "dimensions" not in session["report"] and "dimensions" not in payload
    assert "radar" not in json.dumps(session, ensure_ascii=False).lower()
    assert session["report"]["version"] == "3.0.0" and session["report"]["validity"]["status"] == "valid"
    assert session["report"]["baseline"]["eligible"] is True
    PASS.append("demo no dimensions/radar; validity valid; baseline eligible")
    # Task summary denominator sanity
    rows = {r["key"]: r for r in session["report"]["tasks"]["sart"]["denominators"]["rows"]}
    assert rows["totalFalseAlarmRate"]["denominator"] == 80 and rows["nogoFalseAlarmRate"]["denominator"] == 20 and rows["goOmissionRate"]["denominator"] == 60
    PASS.append("demo SART denominators 80/20/60 distinct")
    # 导出样例文件校验
    assert json.loads((tmp / "demo-data-export.json").read_text(encoding="utf-8"))["appVersion"] == "3.0.0"
    PASS.append("temp demo HTML / JSON export generated and validated")
    sys.path.insert(0, str(ROOT))
    import server  # noqa: E402
    sys.path.insert(0, str(ROOT / "tests"))
    from v3_e2e import GOOD_AI  # noqa: E402
    errs += validate(GOOD_AI, "#/$defs/aiAnalysis", "AI 返回样例（mock-good）")
    clean, err = server.sanitize_payload(payload)
    assert clean is not None, err
    print("  PASS server.sanitize_payload 重建成功，附加约束数量 =", len(clean["constraints"]))
    assert "constraints" in clean and any("不得诊断" in c for c in clean["constraints"])
    raw = json.dumps(clean, ensure_ascii=False)
    for forbidden in ["林知夏", "周报和需要持续专注", "妈妈说小学时", "CM3-DEMO-0001", "collateralNote", '"trials"', '"samples"', "e2e-secret-key", '"seed"', '"dimensions"']:
        assert forbidden not in raw, forbidden
    PASS.append("server whitelist payload no name/free text/id/raw trials/samples/key")
    bad = json.loads(json.dumps(payload)); bad["profile"] = {"name": "不该被发送"}; bad["tasks"]["sart"]["trials"] = [{"rt": 1}]
    result, error = server.sanitize_payload(bad)
    assert result is None and error and "未脱敏字段" in error
    PASS.append("server rejects unsanitized payload: " + str(error))
    analysis = server.validate_ai_analysis(GOOD_AI); server.policy_guard(analysis)
    PASS.append("server.validate_ai_analysis / policy_guard accepts valid sample")
    for bad_summary in ["根据结果，你就是 ADHD。", "这基本可以确诊为多动症。", "建议每天服用哌甲酯 18mg。"]:
        bad_ai = json.loads(json.dumps(GOOD_AI)); bad_ai["summary"] = bad_summary
        try:
            server.policy_guard(server.validate_ai_analysis(bad_ai))
            raise AssertionError("策略未拦截：" + bad_summary)
        except ValueError as exc:
            print("  PASS 策略拦截：", str(exc)[:80] + "…")
            PASS.append("policy guard rejects: " + bad_summary)
    try:
        server.validate_ai_analysis(dict(GOOD_AI, extra_key="x")); raise AssertionError("额外字段未拒绝")
    except ValueError:
        PASS.append("AI extra field rejected")
    # server version and schemaVersion match
    assert server.VERSION == "3.0.0" == session["schemaVersion"]
    PASS.append("server.VERSION == 3.0.0")
    (DOCS / "v3-schema-result.json").write_text(json.dumps({"passed": len(PASS), "checks": PASS, "failures": len(errs)}, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\nSchema / 脱敏 / 策略检查完成。checks=%d errors=%d" % (len(PASS), len(errs)))
    return 0 if not errs else 1


if __name__ == "__main__":
    raise SystemExit(main())
