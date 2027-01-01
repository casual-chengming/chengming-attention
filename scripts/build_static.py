#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""构建两个不含 Python 后端的静态站：
  site/        GitHub Pages 完整静态版（有 AI 说明、无 AI 后端、绝不发起 AI 请求）
  build/toy/   B站 Toy 精简静态版（物理移除 AI 代码 / 面板；无外链、无外部请求）

只复制运行所需 assets；不修改测量内核（metrics / telemetry / tasks / data / report / demo 原样复制）。
Toy 的 app.js 由本脚本以经过断言的确定性 cut 生成；如源码后移导致 cut 失配会直接报错。
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = [
    "assets/styles.css", "assets/v2.css", "assets/favicon.svg", "assets/clinic-room.svg",
    "assets/js/data.js", "assets/js/metrics.js", "assets/js/telemetry.js", "assets/js/tasks.js",
    "assets/js/report.js", "assets/js/demo.js", "assets/js/app.js",
]


def cut(text: str, start: str, end: str) -> str:
    a = text.index(start)
    b = text.index(end, a)
    return text[:a] + text[b:]


def replace_once(text: str, old: str, new: str) -> str:
    if old not in text:
        raise RuntimeError("构建失配，缺少片段：" + old[:100])
    return text.replace(old, new, 1)


def toy_app(src: str) -> str:
    s = src
    # 1) 移除整个 AI 控制台 / 配置 / 调用逻辑（从 aiConsoleHTML 开始到 renderReportView 之前）
    s = cut(s, "  function aiConsoleHTML(record) {", "  function renderReportView() {")
    s = replace_once(s, " + aiConsoleHTML(record) +", " +")
    s = replace_once(s, "\n    if (ui.view === 'report') loadAiConfig();", "")
    s = replace_once(s, "      case 'run-ai': runAI(); break;\n", "")
    s = replace_once(s, " || action === 'run-ai'", "")
    # 2) 移除 AI 输入监听块
    marker = "    if (ui.view === 'report') {\n      if (t.id === 'ai-enable')"
    if marker in s:
        a = s.index(marker)
        b = s.index("    }\n", a) + len("    }\n")
        s = s[:a] + s[b:]
    # 3) Toy 专属文案：不显示任何 AI 配置提示 / 占位域名，也不放任何外部链接
    s = replace_once(s, "title=\"默认本地、默认不上传；仅在你明确同意启用 AI 时，才会发送白名单脱敏摘要\"", "title=\"默认本地、默认不上传\"")
    s = replace_once(s, "默认本地、默认不上传 &nbsp;·&nbsp; 仅在你明确同意启用 AI 时发送白名单脱敏摘要 &nbsp;·&nbsp; 非临床诊断", "默认本地、默认不上传 &nbsp;·&nbsp; 不诊断 · 不卖课卖药 · 无广告 · 免费开源")
    s = replace_once(s, "默认只保存在本机浏览器、默认不上传；仅当你明确同意启用 AI 时，才会将白名单脱敏摘要发送给你选择的模型服务商（脱敏摘要仍可能包含健康相关信息）。AI 默认关闭；v3 不与 v2 档案自动混合。", "默认只保存在本机浏览器、默认不上传。本页无外部请求；v3 不与 v2 档案自动混合。")
    # about 第三格（数据与 AI）在 Toy 中改成不提及不存在的 AI 功能
    m = re.search(r"<h3>数据与可选 AI</h3><p>.*?</p></div></div><div class=\"about-disclaimer\">", s)
    if not m:
        raise RuntimeError("构建失配：找不到 about 数据说明")
    old = m.group(0)
    new = old.replace(old[old.index("<h3>数据与可选 AI</h3>"):old.index("</div></div><div class=\"about-disclaimer\">")],
                      "<h3>数据与隐私</h3><p>不要求注册或账户，不加载在线字体；<b>默认本地、默认不上传</b>，本页无外部请求。JSON / CSV 原始导出让你可以复核每个指标。</p>")
    s = s.replace(old, new, 1)
    # 4) Toy footer legal：去掉 AI 条件句（本构建根本没有 AI）
    #    Data.LEGAL.long 从 data.js 读取，在 Toy 的 data.js 中同步替换。
    # 5) Toy 首页脚注（无链接）
    s = replace_once(s, "return lightPage('home', hero + whyThis()", "return lightPage('home', '<p class=\"v3-toy-source\">开源项目，源码见视频简介 · 本页无外部链接</p>' + hero + whyThis()")
    s = replace_once(s, "有效性优先 · 可选 AI", "有效性优先")
    s = replace_once(s, "。AI 默认关闭、失败自动回落。", "。")
    s = replace_once(s, "。所有演示性阈值、描述带与 AI 假设都未经临床常模验证。", "。所有演示性阈值与描述带都未经临床常模验证。")
    s = replace_once(s, " 本报告由本地规则生成，不含真实医疗记录。若使用 AI 解读，页面会明确标出；请把它当作与专业人员沟通时的讨论材料，而不是结论。", " 本报告由本地规则生成，不含真实医疗记录；请把它当作与专业人员沟通时的讨论材料，而不是结论。")
    s = replace_once(s, "没有云端账户或同步；默认只保存在本机浏览器、默认不上传。仅当你明确同意启用 AI 时，才会将白名单脱敏摘要发送给你选择的模型服务商（仍可能包含健康相关信息）。清除浏览器站点数据、更换设备或清除浏览器配置后，这些记录将无法找回；建议定期导出 JSON / CSV / 离线 HTML / PDF。v2 旧档案在旧 localStorage 键中原样保留，不会自动迁移或进入 v3 趋势。",
                     "没有云端账户或同步；默认只保存在本机浏览器、默认不上传。本页无外部请求。清除浏览器站点数据、更换设备或清除浏览器配置后，这些记录将无法找回；建议定期导出 JSON / CSV / 离线 HTML / PDF。")
    s = replace_once(s, " · AI 默认关闭，需你同意 · 可随时退出，或只做自评", " · 可随时退出，或只做自评")
    s = replace_once(s, "(STATIC_BUILD || TOY_BUILD ? '本页只在浏览器保存记录。' : '同意启用 AI 后，摘要会包含自评汇总和测试后状态，不含你写的例子和备注。')", "'本页只在浏览器保存记录。'")
    s = replace_once(s, "自由文本只保存在本机，不会发送给 AI；", "自由文本只保存在本机。")
    # sanity
    for needle in ["/api/ai", "api.openai.com", "data-action=\"run-ai\"", "aiConsoleHTML", "loadAiConfig", "runAI()"]:
        if needle in s:
            raise RuntimeError("Toy app 中仍残留 AI / 外部请求片段：" + needle)
    return s


def toy_data(src: str) -> str:
    # Toy 构建没有 AI：去掉法律文案中关于 AI 转发的条件句（默认本地仍是事实）。
    s = replace_once(src,
        "默认在本机浏览器运行、默认不上传，仅在你明确同意启用 AI 时才会发送白名单脱敏摘要。它是健康教育与自我观察工具，",
        "默认在本机浏览器运行、默认不上传。它是健康教育与自我观察工具，")
    return replace_once(s, "替代解释和 AI 解读均未经过", "替代解释均未经过")


def toy_report(src: str) -> str:
    """Toy 没有 AI，技术附录里不保留 AI 说明段落。"""
    old = "', '  <div class=\"rpt-tech-ai\"><b>AI 脱敏与边界：</b>' + esc(t.aiDeidentification || '') + '</div>', '  <div class=\"rpt-tech-ai\"><b>AI 结果性质：</b>' + esc(t.aiBoundary || '') + '</div>', '  <p class=\"report-footnote\">"
    s = replace_once(src, old, "', '<p class=\"report-footnote\">")
    s = cut(s, "  function aiSection(rep) {", "  function clinicianSection(rep, record) {")
    s = replace_once(s, "    if (rep.ai && rep.ai.status === 'ok') parts.push(aiSection(rep));\n", "")
    s = replace_once(s, "。AI 文本不在复算内容内。RT 以 performance.now", "。RT 以 performance.now")
    return replace_once(s, "用户填写的旁证备注（仅本地展示，不进 AI）", "用户填写的旁证备注（仅本地展示）")


def toy_index(src: str) -> str:
    s = replace_once(src, '<html lang="zh-CN">', '<html lang="zh-CN" data-build="toy">')
    s = replace_once(s, '  <title>澄明 · 不贴标签的注意力自我观察</title>', '  <title>澄明 · 不贴标签的注意力自我观察 · Toy 互动体验</title>')
    s = replace_once(s, '  <meta name="description" content="澄明：不贴标签的注意力与执行功能自我观察工具。免费开源、无广告、不卖课卖药；默认本地、默认不上传，仅当你明确同意启用 AI 时才发送白名单脱敏摘要。非临床诊断。">',
                     '  <meta name="description" content="澄明：不贴标签的注意力与执行功能自我观察工具 · B站 Toy 互动体验。免费开源、无广告、不卖课卖药；默认本地、默认不上传。非临床诊断。">')
    flag = '  <script>window.__CHENGMING_TOY__=true;window.__CHENGMING_STATIC__=true;</script>\n'
    s = replace_once(s, '  <script src="assets/js/data.js"></script>', flag + '  <script src="assets/js/data.js"></script>')
    return s


def pages_index(src: str) -> str:
    s = replace_once(src, '<html lang="zh-CN">', '<html lang="zh-CN" data-build="pages">')
    s = replace_once(s, '  <title>澄明 · 不贴标签的注意力自我观察</title>', '  <title>澄明 · 不贴标签的注意力自我观察 · 在线体验</title>')
    flag = '  <script>window.__CHENGMING_STATIC__=true;</script>\n'
    s = replace_once(s, '  <script src="assets/js/data.js"></script>', flag + '  <script src="assets/js/data.js"></script>')
    return s


def write_assets(dest: Path, overrides: dict[str, str] | None = None, skip_app: bool = False) -> None:
    for rel in ASSETS:
        if skip_app and rel == "assets/js/app.js":
            continue
        dst = dest / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        if overrides and rel in overrides:
            dst.write_text(overrides[rel], encoding="utf-8", newline="\n")
        else:
            shutil.copy2(ROOT / rel, dst)


def build() -> dict:
    src_app = (ROOT / "assets/js/app.js").read_text(encoding="utf-8")
    src_data = (ROOT / "assets/js/data.js").read_text(encoding="utf-8")
    src_index = (ROOT / "index.html").read_text(encoding="utf-8")

    # GitHub Pages 静态体验：不含 server.py；只复制运行所需 assets 与 index。
    site = ROOT / "site"
    if site.exists():
        shutil.rmtree(site)
    site.mkdir(parents=True)
    (site / "index.html").write_text(pages_index(src_index), encoding="utf-8", newline="\n")
    write_assets(site)
    # Pages uses .nojekyll so assets starting with _ (none now) would still work; harmless.
    (site / ".nojekyll").write_text("", encoding="utf-8")

    # Toy：只允许 index.html + assets/；AI 代码物理移除。
    toy = ROOT / "build" / "toy"
    if toy.exists():
        shutil.rmtree(toy)
    toy.mkdir(parents=True)
    (toy / "index.html").write_text(toy_index(src_index), encoding="utf-8", newline="\n")
    src_report = (ROOT / "assets/js/report.js").read_text(encoding="utf-8")
    write_assets(toy, overrides={"assets/js/app.js": toy_app(src_app), "assets/js/data.js": toy_data(src_data), "assets/js/report.js": toy_report(src_report)})

    # verify Toy layout exactly
    roots = sorted(p.name for p in toy.iterdir())
    if roots != ["assets", "index.html"]:
        raise RuntimeError("Toy 目录顶层不是恰好 index.html + assets: %r" % roots)
    for p in toy.rglob("*"):
        if p.is_file():
            rel = p.relative_to(toy).as_posix()
            if not (rel == "index.html" or rel.startswith("assets/")):
                raise RuntimeError("Toy 多余文件：" + rel)
    # verify site too
    for p in site.rglob("*"):
        if p.is_file():
            rel = p.relative_to(site).as_posix()
            if not (rel in (".nojekyll", "index.html") or rel.startswith("assets/")):
                raise RuntimeError("Pages 多余文件：" + rel)

    def summary(base: Path) -> dict:
        files = {}
        total = 0
        for p in sorted(base.rglob("*")):
            if p.is_file():
                b = p.read_bytes(); total += len(b)
                files[p.relative_to(base).as_posix()] = {"bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()}
        return {"files": files, "count": len(files), "bytes": total}

    toy_s = summary(toy); site_s = summary(site)
    out = ROOT / "docs" / "release"
    out.mkdir(parents=True, exist_ok=True)
    manifest = {
        "version": "3.0.1",
        "toy": {"path": "build/toy", **toy_s},
        "pages": {"path": "site", **site_s},
        "notes": "Toy build has AI code physically removed and no external links. Pages build has a static-only AI notice and no AI backend requests.",
    }
    (out / "static-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("site/ files=%d bytes=%d" % (site_s["count"], site_s["bytes"]))
    print("build/toy files=%d bytes=%d" % (toy_s["count"], toy_s["bytes"]))
    return manifest


if __name__ == "__main__":
    build()
