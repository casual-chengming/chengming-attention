#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the v3.0.1 GitHub Release full zip + Toy zip and the local release manifest.
Run after final tests / artifact regeneration. Never pushes; never includes .env, legacy, dist, build, site.
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
REL = ROOT / "docs" / "release"
FULL_NAME = "澄明注意力评估模拟系统_v3.0.1.zip"
TOY_NAME = "澄明_Toy_v3.0.1.zip"

TOP_FILES = ["index.html", "server.py", "启动测评.bat", "README.md", "LICENSE", "PRIVACY.md", "CONTRIBUTING.md", ".env.example", ".gitignore", ".gitattributes"]
EXTRA_FILES = ["docs/UPGRADE_PLAN_v3.md", "docs/schema_v3.json", "docs/LAUNCH_PLAYBOOK.md"]
INCLUDE_DIRS = ["assets", "scripts", "tests", "docs/v3", "docs/release", ".github"]
SKIP_NAMES = {"__pycache__", ".pytest_cache"}
SKIP_SUFFIX = {".pyc", ".pyo"}
SKIP_FILES = {"docs/release/RELEASE_MANIFEST.json", "scripts/build_single_file.py", "HANDOFF_TO_GPT.md"}


def should_skip(rel: str) -> bool:
    p = rel.replace("\\", "/")
    if any(part in SKIP_NAMES or part == ".env" or part.startswith(".env.") for part in p.split("/")):
        return True
    if Path(p).suffix in SKIP_SUFFIX:
        return True
    if p in SKIP_FILES:
        return True
    if p.startswith("tests/_") or p.startswith("docs/_"):
        return True
    if p.endswith("/_toy_failure.png") or p.endswith("/_failure.png"):
        return True
    if p == "assets/js/core.js":  # legacy unused script, not part of v3 page
        return True
    return False


def collect_full() -> list[tuple[Path, str]]:
    files: dict[str, Path] = {}
    for f in TOP_FILES + EXTRA_FILES:
        f = f.replace("\\", "/")
        if not (ROOT / f).is_file():
            raise FileNotFoundError(f)
        files[f] = ROOT / f
    for d in INCLUDE_DIRS:
        base = ROOT / d
        if not base.exists():
            raise FileNotFoundError(d)
        for p in sorted(base.rglob("*")):
            if p.is_file():
                rel = p.relative_to(ROOT).as_posix()
                if not should_skip(rel):
                    files[rel] = p
    return [(files[k], k) for k in sorted(files)]


def write_zip(dest: Path, entries: list[tuple[Path, str]]) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    temporary = dest.with_suffix(".zip.tmp")
    with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for src, arc in entries:
            zi = zipfile.ZipInfo(arc, date_time=(2027, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = (0o644 & 0xFFFF) << 16
            z.writestr(zi, src.read_bytes())
    temporary.replace(dest)
    print("wrote", dest.relative_to(ROOT).as_posix(), dest.stat().st_size, "bytes;", len(entries), "entries")


def sha(path: Path) -> str:
    h = hashlib.sha256(); h.update(path.read_bytes()); return h.hexdigest()


def count_result(rel: str) -> int | None:
    try:
        d = json.loads((ROOT / rel).read_text(encoding="utf-8"))
        return d.get("passed") if isinstance(d.get("passed"), int) else d.get("checks") if isinstance(d.get("checks"), int) else None
    except Exception:
        return None


def main():
    DIST.mkdir(exist_ok=True); REL.mkdir(parents=True, exist_ok=True)
    # Clean clones don't track build/ or site/. Rebuild static first so the exact
    # sequence finalize_links -> package_release works without a manual build step.
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build_static.py")], check=True, cwd=str(ROOT))
    print("rebuilt static site/build (build/toy + site) before packaging")
    full_entries = collect_full()
    # safety: never carry secrets / archives / unbuilt dirs
    bad = []
    for src, arc in full_entries:
        if arc.startswith(("legacy/", "dist/", "build/", "site/")) or arc.startswith(".env.") and arc != ".env.example":
            bad.append(arc)
        if arc.endswith("_toy_iframe_probe.html"):
            bad.append(arc)
    if bad:
        raise RuntimeError("release zip would contain forbidden entries: " + repr(bad))
    full_zip = DIST / FULL_NAME
    write_zip(full_zip, full_entries)

    toy_dir = ROOT / "build" / "toy"
    toy_files = sorted([p for p in toy_dir.rglob("*") if p.is_file()])
    toy_entries = [(p, p.relative_to(toy_dir).as_posix()) for p in toy_files]
    top = sorted(p.name for p in toy_dir.iterdir())
    if top != ["assets", "index.html"]:
        raise RuntimeError("build/toy layout is not exactly index.html + assets/: " + repr(top))
    toy_zip = DIST / TOY_NAME
    write_zip(toy_zip, toy_entries)

    # collect counts / sizes from latest test outputs
    counts = {
        "unit": count_result("tests/v3-unit-result.json"),
        "schema": count_result("docs/v3/v3-schema-result.json"),
        "e2e": count_result("docs/v3/v3-e2e-result.json"),
        "release": count_result("docs/release/v3-release-check-result.json"),
        "toy": count_result("docs/release/v3-toy-check-result.json"),
    }
    # detect unresolved README link tokens (intentional before owner known)
    unresolved = []
    for rel in ["README.md", "docs/LAUNCH_PLAYBOOK.md", "docs/release/GITHUB_RELEASE_v3.0.1.md", "docs/release/RELEASE_NOTES_v3.0.1.md", "docs/release/TOY_SUBMISSION_v3.0.1.md"]:
        try:
            s = (ROOT / rel).read_text(encoding="utf-8")
            import re as _re
            unresolved += sorted(set(_re.findall(r"\{\{[A-Z0-9_]+\}\}", s)))
        except OSError as exc:
            raise RuntimeError(f"无法读取发布文档 {rel}") from exc
    manifest = {
        "project": "澄明 · 不贴标签的注意力自我观察",
        "version": "3.0.1", "tag": None, "releaseDate": None, "status": "local-candidate",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "license": "AGPL-3.0-only",
        "measurementCoreFrozen": {"protocolVersion": "v3-validity-3.0.1", "rulesVersion": "local-rules-3.0.1", "schemaVersion": "3.0.1"},
        "tests": counts,
        "assets": {
            "fullReleaseZip": {"path": "dist/" + FULL_NAME, "bytes": full_zip.stat().st_size, "sha256": sha(full_zip)},
            "toyZip": {"path": "dist/" + TOY_NAME, "bytes": toy_zip.stat().st_size, "sha256": sha(toy_zip)},
            "toyBuild": {"path": "build/toy", "bytes": sum(p.stat().st_size for p in toy_files), "files": len(toy_files)},
            "pagesBuild": {"path": "site", "bytes": sum(p.stat().st_size for p in (ROOT / "site").rglob("*") if p.is_file()) if (ROOT / "site").exists() else None},
        },
        "git": {"branch": "main", "tag": None, "remotePushed": False, "note": "Local working tree build. Existing tags do not identify this build. See docs/release/GITHUB_RELEASE_v3.0.1.md."},
        "externalActionsNotDone": ["git push / create GitHub repo", "enable GitHub Pages", "create GitHub Release and upload assets", "Bilibili Toy submit / review / publish", "fill real links in README / playbook", "record actual release date & URLs"],
        "credentialsIncluded": False,
        "unresolvedLinkTokens": sorted(set(unresolved)),
        "pendingToyApproval": "待审批后补" in (ROOT / "README.md").read_text(encoding="utf-8"),
    }
    (REL / "RELEASE_MANIFEST.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote docs/release/RELEASE_MANIFEST.json; tests:", counts, "unresolved tokens:", sorted(set(unresolved)))
    print("full zip MB %.2f; toy zip bytes %d; toy dir bytes %d" % (full_zip.stat().st_size / 1024 / 1024, toy_zip.stat().st_size, manifest["assets"]["toyBuild"]["bytes"]))
    return manifest


if __name__ == "__main__":
    main()
