# 澄明 v3.0.1 发布清单

源码可以独立发布。运行工具不需要配置公开站点、AI 或 B 站 Toy。未开通的入口在 README 中显示为纯文字。

## 1. 确认待发布的代码

`v3.0.1` 是应用和数据结构版本。现有本地标签 `v3.0.1` 对应较早的 `77c87c0`，不含本轮修改。请保留原标签，先核对最新提交。旧版 v3.0.0 的历史可查看，不自动迁移，不进入当前趋势。

```powershell
git status --short --branch
git diff --check
git diff --stat
git remote -v
```

请逐项核对待上传的文件。`.env.example` 是空配置示例。不要加入个人配置、浏览器数据、交接文件、实验脚本、旧归档、`site/`、`build/` 或 `dist/`。在 GitHub 上传源码时，保留 `.github/`、`.gitattributes`、`.gitignore`、`.env.example` 和 `LICENSE`。

## 2. 重新生成示例并验收

在仓库根目录运行。测试使用独立的临时浏览器环境，会更新结果和截图。演示与端到端测试使用模拟数据。

```powershell
python -m pip install -r tests/requirements.txt
node tests/v3_unit.cjs
python -X utf8 tests/v3_schema_check.py
node tests/v3_make_demo.cjs
python -X utf8 scripts/make_demo_pdf.py
python -X utf8 scripts/make_promo_screenshots.py
python -X utf8 tests/v3_e2e.py
python -X utf8 scripts/build_static.py
python -X utf8 tests/v3_toy_check.py
python -X utf8 tests/v3_release_check.py
```

[验收记录](ACCEPTANCE_v3.0.1.md)列出了本轮结果。公开树不带 `legacy/`，两项旧版访问检查会显示跳过。宣传图使用 `docs/v3/screenshots/demo-report-first-page-*.png`。其他浏览器截图可能含测试标记，只用于验收。

## 3. 确认仓库和线上入口

在仓库创建后，把下面命令的 `OWNER` 和 `REPO` 换成真实名称。脚本只修改本地文件。单独执行 `--check` 可检查发布手册的模板字段，在没有仓库名时报告待填写项并返回 2。这不影响 README 中的本机运行和示例链接。

```powershell
python scripts/finalize_links.py --owner OWNER --repo REPO
python scripts/finalize_links.py --check
```

向 `main` 推送或提交拉取请求时，工作流运行单元测试、数据结构与发布检查，并构建静态站点。拉取请求只做检查。仓库尚未启用 Pages 时，推送会跳过部署。

需要网站时，先在仓库的 Pages 设置中选择 GitHub Actions，再手动运行 **Check source and deploy GitHub Pages**。站点启用后，推送到 `main` 会在检查通过后部署。工作流从源码构建 `site/`，不需要提交生成目录。检查公开页面可打开、示例内容正确，且不出现密钥输入框。

只有明确传入 `--pages-url`、`--releases-url` 或 `--toy-url` 时，脚本才会为 README 对应行添加链接。请使用已核实的实际地址。B 站 Toy 未获批时保留待审批提示。在使用宣传文案前，复核发布手册中的计划网址和日期。

## 4. 打包与提交

```powershell
python -X utf8 scripts/package_release.py
git diff --check
git status --short
```

打包脚本重新构建静态站，生成 `dist/澄明注意力评估模拟系统_v3.0.1.zip` 和 `dist/澄明_Toy_v3.0.1.zip`。`docs/release/RELEASE_MANIFEST.json` 记录本地构建的测试计数、文件大小与 SHA-256。修改任何收录文件后都要重新打包。清单本身不放进它所描述的压缩包。

检查差异后，提交审核过的文件，再将当前分支上传到你创建的仓库。请勿推送所有本地历史标签。需要 Release 时，选定一个指向本次提交的新标签，核对 `git tag --points-at HEAD` 后再上传对应附件。发布说明见[版本记录](RELEASE_NOTES_v3.0.1.md)。

## 5. 发布后核对

- 从公开仓库重新获取源码，按 README 在本机打开示例，核对仅自评报告和导出确认。
- 从 Releases 下载附件，比对清单中的文件大小与 SHA-256。
- 若已启用 Pages，分别用手机和桌面打开站点。Toy 另按[提交说明](TOY_SUBMISSION_v3.0.1.md)在平台内验证。
