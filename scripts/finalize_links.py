#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""发布前填入真实 GitHub / Pages / Releases / Toy 链接（只改本地文档，不上传任何东西）。

用法（由维护者确认 GitHub 用户名后运行）：
  # 传入真实仓库名。Pages 已部署时才填写 --pages-url。
  python scripts/finalize_links.py --owner YOUR_NAME --repo chengming-attention
  # Toy 获批后补链接（可对已填过的文档再运行一次）
  python scripts/finalize_links.py --owner YOUR_NAME --toy-url "https://...真实 Toy 链接..."
  # 检查占位符与 Toy 待补状态
  python scripts/finalize_links.py --check
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = [
    ROOT / "README.md",
    ROOT / "docs" / "LAUNCH_PLAYBOOK.md",
    ROOT / "docs" / "release" / "GITHUB_RELEASE_v3.0.1.md",
    ROOT / "docs" / "release" / "RELEASE_NOTES_v3.0.1.md",
    ROOT / "docs" / "release" / "TOY_SUBMISSION_v3.0.1.md",
]
TOY_PENDING_TEXT = "待审批后补"
TOKEN_RE = re.compile(r"\{\{[A-Z0-9_]+\}\}")


def _read(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def check_docs(repo: str) -> int:
    left: list[str] = []
    for p in FILES:
        for m in TOKEN_RE.finditer(_read(p)):
            left.append(f"{p.relative_to(ROOT).as_posix()}: {m.group(0)}")
    toy_pending = TOY_PENDING_TEXT in _read(ROOT / "README.md")
    if left:
        print("以下宣传模板仍待填写，不影响源码本地运行。")
        for x in sorted(set(left)):
            print(" -", x)
        if any(x.endswith("{{TOY_URL}}") for x in left):
            print("提示：B站 Toy 仍待补。已获批请用 --toy-url <URL>；未获批请不传 --toy-url 运行 finalize_links，让 README 的 Toy 行成为纯文本“待审批后补”。")
        print("请运行：python scripts/finalize_links.py --owner <你的 GitHub 用户名> --repo " + repo + " [--toy-url URL]")
        return 2
    print("OK：公开文档中已无 {{...}} 占位。")
    if toy_pending:
        print("Toy 仍待补：README 的 B站 Toy 行为纯文本“待审批后补”（不是 Markdown 链接）；未获批不阻塞 GitHub Pages 首发。")
        print("Toy 获批后请补：python scripts/finalize_links.py --owner <owner> --toy-url <真实 Toy URL>，然后重新打包、核对提交与新标签。")
    else:
        print("Toy 链接已填。")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--owner", help="GitHub 用户名 / 组织名")
    ap.add_argument("--repo", default="chengming-attention")
    ap.add_argument("--pages-url", default="")
    ap.add_argument("--releases-url", default="")
    ap.add_argument("--toy-url", default="")
    ap.add_argument("--check", action="store_true", help="只检查占位符与 Toy 待补状态")
    args = ap.parse_args()
    if args.check:
        return check_docs(args.repo)
    if not args.owner:
        ap.error("--owner 必填（或在填好后用 --check 验证）")
    owner = args.owner.strip()
    repo = args.repo.strip() or "chengming-attention"
    github = f"https://github.com/{owner}/{repo}"
    pages = args.pages_url or f"https://{owner}.github.io/{repo}/"
    releases = args.releases_url or f"{github}/releases"
    toy_url = (args.toy_url or "").strip()
    if not owner or not re.fullmatch(r"[a-zA-Z0-9-]+", owner) or not re.fullmatch(r"[a-zA-Z0-9_.-]+", repo):
        ap.error("请分别传入 GitHub 用户名和仓库名")
    for url in [pages, releases, toy_url]:
        if url and not re.fullmatch(r"https?://[^\s|<>]+", url):
            ap.error("请使用有效的 http(s) 网址")

    common = {"{{GITHUB_URL}}": github, "{{PAGES_URL}}": pages, "{{RELEASES_URL}}": releases}
    for p in FILES:
        s = _read(p); n = 0
        if p == ROOT / "README.md":
            # 在站点或附件存在之前保留纯文字入口。模板仍可预填计划网址。
            for label, url, title in [
                ("GitHub Pages", args.pages_url, "打开在线版"),
                ("离线完整包", args.releases_url, "GitHub Releases"),
                ("B 站 Toy 互动版", toy_url, "在 B 站 Toy 打开"),
            ]:
                if url:
                    row = "| **" + label + "** | "
                    s, changes = re.subn("^" + re.escape(row) + r"[^|\n]+\|",
                                         lambda m: row + f"[{title}]({url}) |", s, flags=re.MULTILINE)
                    n += changes
        # 后续可重新运行，把待审批的 Toy 提示换为已确认的地址。
        if toy_url and p != ROOT / "README.md":
            n += s.count(TOY_PENDING_TEXT)
            s = s.replace(TOY_PENDING_TEXT, toy_url)
        n += s.count("{{TOY_URL}}")
        s = s.replace("{{TOY_URL}}", toy_url or TOY_PENDING_TEXT)
        for k, v in common.items():
            n += s.count(k); s = s.replace(k, v)
        p.write_text(s, encoding="utf-8")
        print("updated", p.relative_to(ROOT).as_posix(), "changes", n)

    print("已更新本地文档。README 只链接显式提供的 Pages、Releases 和 Toy 网址。")
    print("请运行 python scripts/finalize_links.py --check 并重新打包。核对提交后再选择新的发布标签，保留已有标签。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
