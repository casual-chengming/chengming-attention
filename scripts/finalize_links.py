#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""发布前填入真实 GitHub / Pages / Releases / Toy 链接（只改本地文档，不上传任何东西）。

用法（由维护者确认 GitHub 用户名后运行）：
  # Toy 未获批：README 的 Toy 行会写成纯文本“待审批后补”（不是链接）；不阻塞 Pages 首发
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
    ROOT / "docs" / "release" / "GITHUB_RELEASE_v3.0.0.md",
    ROOT / "docs" / "release" / "RELEASE_NOTES_v3.0.0.md",
    ROOT / "docs" / "release" / "TOY_SUBMISSION_v3.0.0.md",
]
TOKEN_LABELS = {
    "{{GITHUB_URL}}": "GitHub repo",
    "{{PAGES_URL}}": "GitHub Pages",
    "{{RELEASES_URL}}": "GitHub Releases",
    "{{TOY_URL}}": "Bilibili Toy",
}
TOY_PENDING_TEXT = "待审批后补"
TOY_README_PENDING_CELL = "| **B 站 Toy 互动版** | " + TOY_PENDING_TEXT + " |"
TOY_README_LINK_CELL = "| **B 站 Toy 互动版** | [在 B 站 Toy 打开]({url}) |"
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
        print("尚有未填链接占位（发布前必须由维护者补完）：")
        for x in sorted(set(left)):
            print(" -", x)
        if any(x.endswith("{{TOY_URL}}") for x in left):
            print("提示：B站 Toy 仍待补。已获批请用 --toy-url <URL>；未获批请不传 --toy-url 运行 finalize_links，让 README 的 Toy 行成为纯文本“待审批后补”。")
        print("请运行：python scripts/finalize_links.py --owner <你的 GitHub 用户名> --repo " + repo + " [--toy-url URL]")
        return 2
    print("OK：公开文档中已无 {{...}} 占位。")
    if toy_pending:
        print("Toy 仍待补：README 的 B站 Toy 行为纯文本“待审批后补”（不是 Markdown 链接）；未获批不阻塞 GitHub Pages 首发。")
        print("Toy 获批后请补：python scripts/finalize_links.py --owner <owner> --toy-url <真实 Toy URL>，然后重新 package_release / retag / push。")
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
    releases = args.releases_url or f"{github}/releases/tag/v3.0.0"
    toy_url = (args.toy_url or "").strip()
    if toy_url and not re.match(r"^https?://", toy_url):
        ap.error("--toy-url 必须是 http(s) 链接；Toy 未获批时请不要传 --toy-url（README 会用纯文本“待审批后补”）")

    common = {"{{GITHUB_URL}}": github, "{{PAGES_URL}}": pages, "{{RELEASES_URL}}": releases}
    for p in FILES:
        s = _read(p); n = 0
        # Toy 分支：未获批时把 README 的整个链接语法替换为纯文本，绝不把中文提示塞进链接地址。
        if toy_url:
            if p == ROOT / "README.md":
                old_cell = TOY_README_PENDING_CELL
                if old_cell in s:
                    s = s.replace(old_cell, TOY_README_LINK_CELL.format(url=toy_url), 1); n += 1
            # 获批后由待补纯文本补回链接；README 已单独恢复为 Markdown 链接，其余文档中裸 URL 即可。
            if TOY_PENDING_TEXT in s:
                n += s.count(TOY_PENDING_TEXT); s = s.replace(TOY_PENDING_TEXT, toy_url)
            n += s.count("{{TOY_URL}}"); s = s.replace("{{TOY_URL}}", toy_url)
        else:
            if p == ROOT / "README.md":
                old_link = "[在 B 站 Toy 打开]({{TOY_URL}})"
                if old_link in s:
                    s = s.replace(old_link, TOY_PENDING_TEXT, 1); n += 1
            n += s.count("{{TOY_URL}}"); s = s.replace("{{TOY_URL}}", TOY_PENDING_TEXT)
        for k, v in common.items():
            n += s.count(k); s = s.replace(k, v)
        p.write_text(s, encoding="utf-8")
        print("updated", p.relative_to(ROOT).as_posix(), "changes", n)

    if toy_url:
        print("已填 GitHub / Pages / Releases / Toy 链接；请先 package_release 重新生成两个 zip 与 manifest，再 commit 并把 v3.0.0 tag 移到新 HEAD（不要 push 旧 tag）。")
    else:
        print("GitHub / Pages / Releases 已填；Toy 链接未获批：README 的 Toy 行为纯文本“待审批后补”（不是链接）。未获批不阻塞 1/1 首发。")
    print("下一步：python scripts/package_release.py → git add / git commit → git tag -f -a v3.0.0 → git push origin main → git push origin v3.0.0。详见 docs/release/GITHUB_RELEASE_v3.0.0.md。")
    print("运行 python scripts/finalize_links.py --check 查看 Toy 待补提示。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
