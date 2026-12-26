# 本地 Git 状态（2026-12-26 发布收尾）

- 仓库：当前工作目录 `D:\ADHD测试`，本地 `.git` 已初始化；分支 `main`。
- 已完成本地提交（初始候选、发布物料、发布收尾），并打了 annotated `v3.0.0` tag；当前 tag 指向本地最终收尾提交。**填真实链接后必须按 `GITHUB_RELEASE_v3.0.0.md` 的 2.1–2.3 重新打包、提交并 retag，再 push；不要推旧 tag。**
- `remote`：未设置；**未 push、未创建 GitHub 仓库**。`git push` 属于用户确认后的外部动作。
- 没有使用或提交任何真实 GitHub 凭据 / Token；`.env`、`.env.*`（`.env.example` 除外）、`legacy/`、`dist/`、`build/`、`site/`、旧 v2 docs 与临时文件均在 `.gitignore` 中。
- 提交内容：源码（index + assets 中 v3 实际使用文件）、server.py、启动测评.bat、README、LICENSE（AGPL-3.0-only）、PRIVACY.md、CONTRIBUTING.md、docs/v3、docs/release、docs/UPGRADE_PLAN_v3.md、docs/schema_v3.json、docs/LAUNCH_PLAYBOOK.md、scripts/、tests/、.github/workflows/pages.yml。
- 未提交：旧版 v1 / v2 归档、旧 zip、旧 v2 样本与截图、未使用的 `assets/js/core.js`、`build/toy` 与 `site` 构建产物、`dist/` 发布资产（zips 由 GitHub Release 附件提供）、未使用依赖、缓存。

```
分支：main
标签：v3.0.0（annotated；指向本地最终收尾提交）
远端：未配置（请按 docs/release/GITHUB_RELEASE_v3.0.0.md 第 2 步由你添加并 push）
远端验证：未做 / 未登录 / 未推送
```

**Git 工具说明：** 本机 PATH 中没有 `git`；本仓库使用了随 HyperConnect 附带的 MinGit（2.47.1）完成本地提交：
`C:\Program Files\MI\HyperConnect\2.0.4.577\resources\mingit\cmd\git.exe`。
GitHub 网络访问在当前环境被重置，因此未做远端操作。你自己的 GitHub 登录凭据 / SSH key 是外部授权步骤，不要写进仓库或任何截图中。

**如何确认：**

```powershell
& 'C:\Program Files\MI\HyperConnect\2.0.4.577\resources\mingit\cmd\git.exe' status --short
& 'C:\Program Files\MI\HyperConnect\2.0.4.577\resources\mingit\cmd\git.exe' log --oneline -3
& 'C:\Program Files\MI\HyperConnect\2.0.4.577\resources\mingit\cmd\git.exe' tag --list v3.0.0
```

发布后不要重写历史；不要 force-push。任何 `git push`、Pages 开启、Release 创建、Toy 提交都应由你确认再做，未验证前不称已上线。
