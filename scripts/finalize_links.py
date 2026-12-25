#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""发布前填入真实 GitHub / Pages / Releases / Toy 链接（只改本地文档，不上传任何东西）。

用法（由维护者确认 GitHub 用户名后运行）：
  python scripts/finalize_links.py --owner YOUR_NAME --repo chengming-attention
  python scripts/finalize_links.py --owner YOUR_NAME --toy-url "https://...真实 Toy 链接..."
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


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--owner", help="GitHub 用户名 / 组织名")
    ap.add_argument("--repo", default="chengming-attention")
    ap.add_argument("--pages-url", default="")
    ap.add_argument("--releases-url", default="")
    ap.add_argument("--toy-url", default="")
    ap.add_argument("--check", action="store_true", help="只检查占位符是否已填完")
    args = ap.parse_args()
    if args.check:
        left = []
        for p in FILES:
            for m in re.finditer(r"\{\{[A-Z0-9_]+\}\}", p.read_text(encoding="utf-8")):
                left.append(f"{p.relative_to(ROOT).as_posix()}: {m.group(0)}")
        if left:
            print("尚有未填链接占位（发布前必须由维护者补完）：")
            for x in sorted(set(left)):
                print(" -", x)
            print("请运行：python scripts/finalize_links.py --owner <你的 GitHub 用户名> --repo " + args.repo + " [--toy-url URL]")
            return 2
        print("OK：发布文档中已无 {{...}} 占位。")
        return 0
    if not args.owner:
        ap.error("--owner 必填（或在填好后用 --check 验证）")
    owner = args.owner.strip()
    repo = args.repo.strip() or "chengming-attention"
    github = f"https://github.com/{owner}/{repo}"
    pages = args.pages_url or f"https://{owner}.github.io/{repo}/"
    releases = args.releases_url or f"{github}/releases/tag/v3.0.0"
    toy = (args.toy_url or "").strip() or "（待 Toy 权限获批后补）"
    repl = {"{{GITHUB_URL}}": github, "{{PAGES_URL}}": pages, "{{RELEASES_URL}}": releases, "{{TOY_URL}}": toy}
    for p in FILES:
        s = p.read_text(encoding="utf-8"); n = 0
        for k, v in repl.items():
            n += s.count(k); s = s.replace(k, v)
        p.write_text(s, encoding="utf-8")
        print("updated", p.relative_to(ROOT).as_posix(), "tokens", n)
    print("已填文档链接；请用 git diff 核对，再按 docs/release/GITHUB_RELEASE_v3.0.0.md 执行 push / Pages / Release / Toy 步骤。")
    if not args.toy_url:
        print("注意：Toy 链接未填（暂记为待获批）。若 Toy 还没获批，请把口播/README 的 Toy 描述保留为‘待审批后上线’，不要写成已上线。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
