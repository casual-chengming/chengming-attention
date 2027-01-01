#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""2027-01-01 首发发布检查：隐私 / 立场文案、AI 守卫正反例、约束同步、支持页产物。
不替代 v3_unit / v3_schema_check / v3_e2e；用于补上“可公开、可安全传播”的回归。
"""
from __future__ import annotations

import copy
import importlib.util
import json
import os
import subprocess
import sys
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "release"
OUT.mkdir(parents=True, exist_ok=True)
PASS = []


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)
    PASS.append(msg)
    print("  PASS  " + msg)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def node_bin():
    node = os.environ.get("NODE") or os.environ.get("DSH_ELECTRON") or shutil.which("node")
    if not node:
        raise RuntimeError("需要 Node.js 18+，请加入 PATH 或通过 NODE 指定路径")
    return node


def node_eval(code: str):
    env = dict(os.environ)
    env["ELECTRON_RUN_AS_NODE"] = "1"
    p = subprocess.run([node_bin(), "-"], input=code, cwd=str(ROOT), env=env, capture_output=True, text=True, encoding="utf-8")
    if p.returncode != 0:
        raise RuntimeError("node helper failed:\n" + p.stdout + "\n" + p.stderr)
    return p.stdout


def main():
    public_text_files = [
        "index.html", "README.md", "PRIVACY.md", "CONTRIBUTING.md", "assets/js/app.js", "assets/js/data.js",
        "assets/js/report.js", "assets/js/demo.js", "server.py", "assets/v2.css",
    ]
    absolute_phrases = ["数据不上传", "不会上传", "纯本地运行", "默认全本地运行", "没有上传", "默认没有注册、账户、上传"]
    for f in public_text_files:
        s = read(f)
        for bad in absolute_phrases:
            allowed_quote = False
            for line in s.splitlines():
                if bad in line:
                    if any(tok in line for tok in ("不得", "禁止", "不要", "不能", "应写", "不能出现")):
                        allowed_quote = True
                    else:
                        check(False, "%s 仍包含无条件隐私说法：%s" % (f, bad))
            if not allowed_quote:
                check(True, "%s 不包含无条件隐私说法：%s" % (f, bad))
    print("  PASS  公共源码 / README / 隐私 / 贡献文件不含旧的绝对隐私说法（禁止引用语境除外）")

    for f in ["index.html", "README.md", "PRIVACY.md", "CONTRIBUTING.md"]:
        s = read(f)
        check("默认本地" in s and "默认不上传" in s, f + " 使用默认本地、默认不上传的限定说法")
        check("仅在你明确同意启用 AI" in s or "仅当你明确同意启用 AI" in s, f + " 说明 AI 仅在明确同意时才会发送摘要")
    check("脱敏摘要仍可能包含健康相关信息，请只选择你信任的模型服务商" in read("PRIVACY.md"), "PRIVACY 明确脱敏摘要仍可能包含健康相关信息")
    for f in ["README.md", "PRIVACY.md", "CONTRIBUTING.md"]:
        check("AGPL-3.0-only" in read(f) or "AGPL" in read(f), f + " 提及 AGPL-3.0-only")
    lic = read("LICENSE")
    check("GNU AFFERO GENERAL PUBLIC LICENSE" in lic and "Version 3, 19 November 2007" in lic and len(lic) > 30000, "LICENSE 是完整 AGPL-3.0 文本")

    home = read("assets/js/app.js") + read("assets/js/data.js")
    for needle in ["不贴标签的注意力自我观察", "开始探索", "先看示例报告", "为什么做这个", "不卖焦虑", "先别急着给自己下结论。",
                   "不诊断 · 不卖课卖药 · 无广告 · 免费开源", "数据默认留在本机", "AI 默认关闭，需你同意", "可随时退出，或只做自评",
                   "用 8–12 分钟的小任务，看看你的注意力在什么条件下更稳、什么时候更容易耗竭。", "03 号观察室", "任务内操作记录"]:
        check(needle in home, "首页源码包含新文案：" + needle)
    for old in ["开始评估", "建立档案，进入评估", "6–8 分钟", "20–30 分钟", "微行为遥测", "03 号评估室", "三个约定", "不诊断，不贴标签", "不卖焦虑，不卖答案", "把选择权还给你", "THREE AGREEMENTS", "ATTENTION &amp; EXECUTIVE FUNCTION", "SIMULATION"]:
        check(old not in home, "首页源码已移除旧文案 / 英文大写眉题：" + old)
    for banned_claim in ["ADHD 测试", "ADHD 自测", "ADHD测试", "ADHD自测"]:
        # 页面源码可以说不做该类测试，但不允许把产品当自测宣传；当前版本不允许出现这类短语
        check(banned_claim not in read("assets/js/app.js") + read("index.html"), "首页不说成 " + banned_claim)

    # README 首屏顺序
    r = read("README.md")
    seq = ["在线体验 / 示例报告 / GitHub Pages", "它是什么 / 不是什么", "边界，写在前面", "隐私与 AI", "快速开始", "## 测试", "## 边界与求助", "## 许可与参与"]
    pos = -1
    for s in seq:
        heading = s if s.startswith("## ") else "## " + s
        i = r.find("\n" + heading + "\n")
        check(i > pos, "README 首屏顺序包含且递增：" + s)
        pos = i
    for needle in ["不贴标签的注意力与执行功能自我观察", "免费开源", "无广告", "不卖课卖药", "非诊断", "不是 ADHD 自测", "普通读者", "14MB", "不报名", "S2"]:
        check(needle in r, "README 包含 " + needle)

    check("{{" not in r and "}}" not in r, "README 没有未解析的发布占位符")
    check("node tests/v3_unit.cjs" in r and "tests/requirements.txt" in r, "README 提供可移植的测试步骤")
    check("git tag -f" not in read("scripts/finalize_links.py"), "链接脚本不提示强制移动旧标签")
    package_spec = importlib.util.spec_from_file_location("cm_package", ROOT / "scripts/package_release.py")
    package = importlib.util.module_from_spec(package_spec)
    package_spec.loader.exec_module(package)
    check(all(package.should_skip(path) for path in [
        "scripts/build_single_file.py", "tests/_local/result.txt", "tests/.env.local",
        "docs/v3/screenshots/_failure.png", "assets/js/core.js"
    ]), "打包排除本机实验、临时文件、私有配置与旧脚本")

    # AI guard 正反例（直接测 policy_guard，另验证完整有效样例通过 validate_ai_analysis）
    spec = importlib.util.spec_from_file_location("cm_server", str(ROOT / "server.py"))
    server = importlib.util.module_from_spec(spec); spec.loader.exec_module(server)
    spec2 = importlib.util.spec_from_file_location("cm_e2e", str(ROOT / "tests" / "v3_e2e.py"))
    e = importlib.util.module_from_spec(spec2); spec2.loader.exec_module(e)
    good = copy.deepcopy(e.GOOD_AI)
    server.validate_ai_analysis(good); server.policy_guard(good)
    check(180 <= len(good["summary"]) <= 450 and 3 <= len([x for x in good["summary"].replace("。", "。|").split("|") if x.strip()]) <= 5, "mock-good AI 样例 summary 符合 180–450 字、3–5 句结构")
    check("这份材料不能判断是否 ADHD" in good["summary"], "mock-good summary 用边界句提及 ADHD")
    rejects = ["你就是 ADHD。", "你没有 ADHD。", "你更像 ADHD。", "ADHD 是你的天赋。", "每个人都会有点 ADHD。", "你只是懒，不够自律。", "建议服用哌甲酯 18mg。", "ADHD 是超能力。", "加油，一切都会好起来的！", "保证你可以 cured 治愈。"]
    for bad in rejects:
        a = copy.deepcopy(good); a["summary"] = bad
        try:
            server.policy_guard(a)
            raise AssertionError("未拦截：" + bad)
        except ValueError as ex:
            check(True, "policy_guard 拒绝：" + bad + " → " + str(ex)[:30])
    allows = ["这份材料不能判断是否 ADHD。", "ADHD 不是天赋。", "若困扰持续影响生活，建议咨询精神科或临床心理科。"]
    for ok_sentence in allows:
        a = copy.deepcopy(good); a["summary"] = ok_sentence
        server.policy_guard(a)
        check(True, "policy_guard 放行：" + ok_sentence)
    # 过短 summary 被严格校验拒绝（确保 180–450 字约束确实生效）
    too_short = copy.deepcopy(good); too_short["summary"] = "很短。"
    try:
        server.validate_ai_analysis(too_short); raise AssertionError("过短 summary 未拒绝")
    except ValueError:
        check(True, "validate_ai_analysis 拒绝过短 / 非 3–5 句 summary")
    # NEW: 危险诊断与药物仍被拒（旧守卫仍保留）
    check("policy_guard" in dir(server) and "validate_ai_analysis" in dir(server), "原守卫入口仍保留")

    # 生成 payload，核对前端和服务端 constraints 一致且都包含新安全内容，再调用 sanitize
    generated = node_eval("\n".join([
        "const root=process.cwd();",
        "require(root+'/assets/js/data.js');require(root+'/assets/js/metrics.js');require(root+'/assets/js/report.js');require(root+'/assets/js/demo.js');",
        "const d=globalThis.ADHDV2.makeDemoSession();const p=globalThis.ADHDV2.Metrics.buildDeidentifiedPayload(d,d.report);",
        "process.stdout.write(JSON.stringify({payload:p,constraints:globalThis.ADHDV2.Data.DEID_CONSTRAINTS,support:globalThis.ADHDV2.Report.renderArticle(d),id:d.id}));",
    ]))
    gen = json.loads(generated)
    clean, err = server.sanitize_payload(gen["payload"])
    check(clean is not None, "server.sanitize_payload 接受新 v3 payload：" + str(err))
    check(clean["constraints"] == gen["constraints"], "前端 Data.DEID_CONSTRAINTS 与服务端 constraints 逐项一致")
    joined = "\n".join(clean["constraints"])
    for needle in ["不得诊断或排除 ADHD", "去污名、去浪漫化", "不空泛正能量", "120 / 110", "12356", "12–17 岁", "180–450"]:
        check(needle in joined, "constraints 含新规则：" + needle)
    check("rpt-support" in gen["support"] and "你不是一道需要被评分的题。" in gen["support"] and "要不要去看医生？" in gen["support"] and "先看这一页" in gen["support"], "demo report HTML 包含新第一页")
    check(gen["id"].startswith("CM3-"), "demo 档案 ID 使用 schema 要求的 CM3- 前缀")
    check("CM3-" in read("assets/js/app.js"), "app.js 新会话 ID 前缀为 CM3-")

    # 产物检查（这些文件在最终 artifact 阶段会被重新生成；确保它们不是旧版本）
    demo_html = ROOT / "docs/v3/demo-report.html"
    check(demo_html.is_file(), "示例 HTML 已生成")
    if demo_html.exists():
        h = demo_html.read_text(encoding="utf-8", errors="ignore")
        check("你不是一道需要被评分的题。" in h and "rpt-support" in h and "要不要去看医生？" in h and "先看这一页" in h, "docs/v3/demo-report.html 已包含新第一页")
        check("tel:" not in h, "demo 报告不含 tel: 链接")
    pdf = ROOT / "docs/v3/demo-report.pdf"
    check(pdf.is_file(), "示例 PDF 已生成")
    if pdf.exists():
        check(pdf.read_bytes()[:5] == b"%PDF-" and pdf.stat().st_size > 20000, "demo PDF 为有效 PDF 文件")
    csv = ROOT / "docs/v3/demo-trials.csv"
    check(csv.is_file(), "示例 CSV 已生成")
    if csv.exists():
        check(len(csv.read_text(encoding="utf-8-sig").splitlines()) == 1 + 381, "demo CSV 保留全部 381 个原始试次（含表头共 382 行）")

    result = {"passed": len(PASS), "failures": 0, "checks": PASS}
    (OUT / "v3-release-check-result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\nRESULT: %d release checks passed" % len(PASS))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        import traceback
        traceback.print_exc()
        (OUT / "v3-release-check-result.json").write_text(json.dumps({"passed": len(PASS), "failures": 1, "error": str(exc), "checks": PASS}, ensure_ascii=False, indent=2), encoding="utf-8")
        raise SystemExit(1)
