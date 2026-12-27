# v3.0.1 开源发布 / GitHub Release 操作清单（发布前阅读）

> 状态：**本机封板完成；未 push、未创建 GitHub Release、未部署 Pages、未提交 Toy。** 以下外部步骤需要仓库所有者在登录并确认后自行执行。
> 这是 [`GITHUB_RELEASE_v3.0.0.md`](GITHUB_RELEASE_v3.0.0.md) 的 v3.0.1 增补说明；v3.0.0 的 tag 和记录保持不动。

## 0. 先确认版本

- 当前源码：`VERSION = 3.0.1`、`PROTOCOL_VERSION = v3-validity-3.0.1`、`RULES_VERSION = local-rules-3.0.1`，schema `docs/schema_v3.json` 的 const 同为 `3.0.1`。
- 本地新 tag：**`v3.0.1`**；**不要移动或删除 `v3.0.0`**。
- 旧 v3.0.0 本地记录会在历史里显示为旧记录，原样保留，不自动迁移，也不进入 v3.0.1 趋势。

## 1. 本地封板检查（已完成）

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
& 'D:\APPlication\ds\DeepSeek Harness.exe' tests/v3_unit.cjs
python -X utf8 tests/v3_schema_check.py
python -X utf8 tests/v3_e2e.py
python -X utf8 tests/v3_release_check.py
python -X utf8 scripts/build_static.py
python -X utf8 tests/v3_toy_check.py
```

最新通过数与证据位置见 [`ACCEPTANCE_v3.0.1.md`](ACCEPTANCE_v3.0.1.md) 及 `docs/release/RELEASE_MANIFEST.json`。不要只改文字或截图而不重跑测试。

## 2. 重新生成发布物料（由维护者在本地）

1. `python -X utf8 tests/v3_make_demo.cjs`（或项目现有 demo 生成命令），再 `python -X utf8 scripts/make_demo_pdf.py`：更新 `docs/v3/demo-report.html`、`demo-report.pdf`、`demo-data-export.json`、`demo-trials.csv`。
2. `python -X utf8 tests/v3_e2e.py`：更新真实 Edge 截图与 `docs/v3/v3-e2e-result.json`。重点核对 `06-report.png`、`11-report-support.png`、`11-report-support-mobile.png`、`15-legacy-scale-report.png`，以及用内置 demo 数据重拍的 `demo-report-first-page-desktop.png` / `demo-report-first-page-mobile.png`。
3. `python -X utf8 scripts/build_static.py`：重建 `site/` 与 `build/toy/`。
4. `python -X utf8 tests/v3_toy_check.py`：验证 Toy 手机端与 Pages，更新截图和 `v3-toy-check-result.json`。
5. `python -X utf8 scripts/package_release.py`：重建 `dist/澄明注意力评估模拟系统_v3.0.1.zip`、`dist/澄明_Toy_v3.0.1.zip` 与 `docs/release/RELEASE_MANIFEST.json`（含 SHA-256 / 字节数）。

**注意**：`docs/release/RELEASE_MANIFEST.json` 记录的是当时当次的测试数与 zip 哈希；如果之后又改了任何被 zip 收录的文件，需重新打包并更新 manifest。不要手动编造 zip 大小或哈希。

## 3. 提交与 tag（需所有者确认后）

```powershell
git add -A
git commit -m "release: v3.0.1 seal fixes"
git tag v3.0.1
git tag --list
# 由所有者登录并确认后，才执行：
# git push origin main --follow-tags
```

- 不 push 就没有外部发布；不要在没有确认前执行 push。
- 不要用 `git tag -f v3.0.0`，也不要 force push / 重写旧 tag。
- README 里的 `{{GITHUB_URL}}`、`{{PAGES_URL}}`、`{{RELEASES_URL}}`、`{{TOY_URL}}` 仍是占位，必须由所有者给出真实链接后，才运行 `scripts/finalize_links.py --owner <真实 owner> --repo <真实 repo>`；不要填写假链接。当前 `pendingToyApproval` 仍为 true。

## 4. 创建 Release（所有者确认后）

- 标题：`澄明 v3.0.1 · 封板修复`
- tag：`v3.0.1`（不要选 v3.0.0）
- 说明：复制 `docs/release/RELEASE_NOTES_v3.0.1.md` 的摘要，保留「非诊断」、A / B / C 三档、失败也建议求助、隐私确认等边界。
- 资产：只上传 `dist/澄明注意力评估模拟系统_v3.0.1.zip` 与 `dist/澄明_Toy_v3.0.1.zip`（如平台允许再附 `demo-report.pdf`）；核对 manifest 的字节数 / SHA-256。
- 不要把 v3.0.0 的 zip 当成本轮资产；旧 zip 可留作历史，不要覆盖。

## 5. Toy 与 Pages（待权限 / 所有者操作）

- Toy 包用 `dist/澄明_Toy_v3.0.1.zip`；实际提交说明另见 `TOY_SUBMISSION_v3.0.1.md`。本助手没有提交或上线任何 Toy。
- GitHub Pages 的 `site/` 由 `scripts/build_static.py` 生成（默认不含 AI 后端，报告中只提示 AI 需本地运行 `python server.py`）。部署前不要手改生成产物而不重跑测试。
- 未验证的外部步骤与 v3.0.0 清单相同：账号 / 登录 / 权限审批 / 平台真实预览；这些不是已交付事实。

## 6. 发布后 24 小时检查

- `v3.0.1` GitHub Release 是否指向新提交，附件字节数 / SHA-256 与 `RELEASE_MANIFEST.json` 一致。
- 在线版首页是否加载新版本（`Data.VERSION = 3.0.1`），示例报告第一页是否可见《要不要去看医生？》与「先看这一页」；离线导出是否弹隐私确认。
- Toy 入口是否可打开且不包含 AI / 外链 / tel:；如审批未完成，按原发布计划回退 GitHub Pages 入口，不虚称已上线。
- 若发现文档、隐私或边界错误，先发修正版（v3.0.2）而不是默默改写 v3.0.1 资产。
