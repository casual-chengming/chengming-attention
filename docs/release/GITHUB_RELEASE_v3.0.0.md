# v3.0.0 开源发布 / GitHub Pages / Release 操作清单

> **当前状态：本地可推送状态已准备；尚未执行 `git push`、未创建 GitHub 仓库、未开启 GitHub Pages、未创建 Release、未提交 Toy。**
> 这些是外部动作，必须由你登录 GitHub / B 站并确认后完成。任何「已上线」都要等实际打开验证之后再写。
>
> 已定决策：只走 **B站 Toy 普通发布**，**不报名** B站 AI 创造公开赛 S2，禁止添加任何 S2 标题后缀 / 话题。若你以后改主意要参加 S2，请先暂停公开与推送、重新确认独家条款。
>
> 仓库建议名：`chengming-attention`。

## 0. 上线前先确认（约 5 分钟）

- 跑完最终测试并保留日志：`v3_unit`（19）、`v3_schema_check`（16）、`v3_e2e`（本地含归档 345 / 干净公开树 343）、`v3_release_check`（145）、`v3_toy_check`（96）。干净 clone 要先 `python -X utf8 scripts/build_static.py` 再 `v3_toy_check.py`；本地数字以 `docs/release/`、`tests/v3-e2e-last.log` 中最后结果为准。
- 确认 `python -X utf8 scripts/finalize_links.py --check`：填链接前会报告占位符存在；填完 GitHub / Pages / Releases 后退出 0，并按 Toy 是否获批显示“Toy 仍待补”或“Toy 链接已填”。
- 确认 `git status` 只包含应公开的文件：不得有 `.env`、真实 Key、`legacy/` 旧版、浏览器数据、临时日志。`.gitignore` 已排除 `legacy/`、`dist/`、`build/`、`site/` 与旧 v2 docs。
- 检查 Linux 上不依赖 Windows 路径：页面为纯静态文件，Pages workflow 在 Ubuntu 上运行 `python scripts/build_static.py`（只依赖 Python 标准库）。
- 如果你还没有准备好，**不要** push；先看 `docs/release/RELEASE_MANIFEST.json` 的待办清单。

## 1. 创建 GitHub 仓库并登录

在已登录的浏览器打开 <https://github.com/new>，建立公开仓库：

- Owner：你的 GitHub 账号或组织（下文的 `OWNER`）
- Repository name：`chengming-attention`
- 不勾选 Add a README / .gitignore / license（本仓库已有，避免冲突）
- 创建后不要立刻上传网页文件；先按下方设置 About。

**About 建议：**

> 不贴标签、不卖焦虑的注意力与执行功能自我观察工具。开源、默认本地、非诊断；不是 ADHD 自测，不卖课卖药。

**Topics 建议：** `attention`, `executive-function`, `adhd`, `self-observation`, `privacy-first`, `open-source`, `mental-health`

## 2. 最终发布顺序（由你在本地先做完，再到 GitHub 操作）

本机环境没有 `git` 在 PATH 中；已用 `C:\Program Files\MI\HyperConnect\2.0.4.577\resources\mingit\cmd\git.exe` 初始化 `main` 分支、提交并打 `v3.0.0` tag（见 `docs/release/GIT_STATE.md`）。**下面 1–5 步必须在 push 前完成；填链接、重新打包后必须把 tag 移到新 HEAD——不要推旧 tag。**

### 2.1 finalize_links：填 GitHub / Pages / Releases（Toy 未获批时留纯文本）

在仓库根目录，把 `OWNER` 换成你的 GitHub 账号：

```powershell
# Toy 尚未获批（默认，也是当前状态）：不要传 --toy-url
python -X utf8 scripts/finalize_links.py --owner OWNER --repo chengming-attention
python -X utf8 scripts/finalize_links.py --check
```

- 未传 `--toy-url` 时，README 的 B站 Toy 行会成为**纯文本「待审批后补」**，不会变成坏的 Markdown 链接；`--check` 应退出 0，并明确打印「Toy 仍待补……未获批不阻塞 GitHub Pages 首发」。
- 如果弹出“尚有未填链接占位”，说明 GitHub / Pages / Releases 三个链接没有填成功（或你还在占位阶段）；先处理，不要 push。
- Toy 以后获批：在同一个本地仓库再运行（带真实 URL）：
  `python -X utf8 scripts/finalize_links.py --owner OWNER --repo chengming-attention --toy-url "https://…真实 Toy 链接…"`。它会把 README 的「待审批后补」纯文本恢复为正常 Markdown 链接，并把其他待补文字替换为 Toy URL。然后必须从 2.2 起重做打包、retag 和 push。

### 2.2 package_release：重新生成两个 zip 与 manifest，确认 README 无占位符

```powershell
python -X utf8 scripts/package_release.py
python -X utf8 scripts/finalize_links.py --check
```

- 必须在**填完链接之后**再运行 `package_release.py`：它会重新生成 `dist/澄明注意力评估模拟系统_v3.0.0.zip`、`dist/澄明_Toy_v3.0.0.zip`，并用新的 hash / 字节数更新 `docs/release/RELEASE_MANIFEST.json`；这样 zip 里的 README 才不是占位符版本。
- `package_release.py` 会先自动运行 `scripts/build_static.py` 重新生成 `site/`、`build/toy/` 与静态清单；因此干净 clone 没有 `build/`、`site/` 时也可以直接按本流程执行，无需手动补构建。
- 确认 `--check` 输出已无占位符（Toy 未获批时只有“仍待补”提示，不是占位错误）；确认 `docs/release/RELEASE_MANIFEST.json` 里的两个 SHA-256 与 `dist/` 文件一致；README 中不再出现任何 `{{` / `}}` 占位符。
- 若你先填了链接却忘记重新打包：旧 zip 里的 README 仍是占位版；必须重跑本步。

### 2.3 提交并把 v3.0.0 tag 移到新 HEAD（retag）

填链接和重新打包会改动 README / docs / manifest（`dist/` 本身被 gitignore，不入库）。先提交，再移动 tag：

```powershell
git add -A
git status --short                       # 只应有 README / docs / scripts 等预期变更，无 .env / legacy / dist
git commit -m "release: fill v3.0.0 public links and refresh package manifest"
git tag -f -a v3.0.0 -m "Chengming v3.0.0 open-source release (2027-01-01)"
git rev-parse HEAD
git rev-list -n 1 v3.0.0                 # 这两行必须打印同一个 commit
```

- **当前 tag 指向本次收尾前的最终提交；填链接后必须 retag**（`git tag -f …` 把本地 `v3.0.0` 移到新 HEAD）。如果之前已经把旧 tag 推到远端，先确认远端没有使用者依赖旧 tag，再按你有权限的方式更新远端 tag；**绝对不要先推旧 tag**，也不要在没有确认时对远端 force。
- 然后才添加 remote 并 push：

```powershell
# 尚未配置 remote 时：
git remote add origin https://github.com/OWNER/chengming-attention.git
# 由你确认后执行（需要已登录 / 有凭据）：
git push -u origin main
git push origin v3.0.0
```

- 如果 `git` 不在 PATH，可用完整路径调用，例如：
  `& 'C:\Program Files\MI\HyperConnect\2.0.4.577\resources\mingit\cmd\git.exe' status --short`
- 若你没有凭据或浏览器登录：**停在本地状态**，按 GitHub 网页的 “Add file / Upload files” 手动上传被提交的源码也可以（不要上传 `legacy/`、`dist/`、`.env`、真实 Key）。不要输入 Token 到任何非 GitHub 页面。
- 不要 force-push 到已有分支；如果远端已有同名项目，先确认你是否真的是维护者。若没有凭据，不要假称已 push。

### 2.4 开启 GitHub Pages（站外即时体验）

仓库 → **Settings → Pages → Build and deployment → Source = GitHub Actions**。
仓库已包含 `.github/workflows/pages.yml`（push main 或手动 workflow_dispatch 时自动运行 `python scripts/build_static.py` 并部署 `site/`）。不需要 `server.py`，也不需要把 `tests/`、`legacy/` 部署上 Pages。

- 等待 Actions 中的 `Deploy static GitHub Pages` 变绿；Pages URL 会显示在 Settings→Pages 或 Actions 部署步骤（一般为 `https://OWNER.github.io/chengming-attention/`）。
- 由你实际打开该 URL 验证首页、手机视口与示例报告后，才能称为“已上线”。**未验证前只能说“Pages 已配置 / 待验证”。**
- Pages 静态版没有 AI 后端：报告页会明确写「AI 需本地运行 python server.py」，不显示 API Key / 模型输入框，不调用 AI。若有人想用可选 AI，请下载本地完整版并按 `README.md` / `.env.example` 运行；不要在 Pages 页面填写 Key。
- 若 Actions 不可用，可手工用任何静态托管上传 `site/`（只含 index + assets），但不要把它说成 GitHub Pages 已开启。

### 2.5 创建 GitHub Release v3.0.0

由你在 GitHub 仓库 → Releases → Draft a new release 完成（或用你自己的 `gh` CLI）：

- Tag：选择**刚 retag 并已推送**的 `v3.0.0`（不要新建 v4；版本仍 `3.0.0`）。不要选旧 tag / 旧 commit。
- Title：`v3.0.0 · 2027-01-01 开源首发`
- Description：复制 `docs/release/RELEASE_NOTES_v3.0.0.md` 的内容（去掉仅内部使用的小注）。
- 勾选 “Set as the latest release”；正式公开时间按你的日程到 2027-01-01（当前先准备草稿也可）。
- 上传附件（从本机 `dist/`）：
  - `澄明注意力评估模拟系统_v3.0.0.zip` — 离线完整包（**仅 Release 下载**，不是普通观众主入口）
  - `澄明_Toy_v3.0.0.zip` — Toy 精简单包（仅给提交 / 维护者）
  - 可选：`docs/v3/demo-report.pdf`（示例报告，非 Release 必需）
- 不要把 `.env`、真实 API Key、旧版本 zip、`legacy/` 塞进附件或仓库。旧 v2 zip 只留在你本地归档，不对外发行。
- 发布后核对附件 SHA-256 与 `docs/release/RELEASE_MANIFEST.json` 一致；写清楚下载完整包的用户需要 Python 3.10+ 或直接用在线体验（首选）。

**Release 正文中请保留：** 非诊断、免费开源、不卖课卖药、无广告；在线体验是首选，zip 只是离线包；AI 可选且需本机 `python server.py`；紧急信息 120 / 110 / 最近急诊，中国大陆非紧急支持 12356。不要把 AI 当主角。

### 2.6 发布顺序的硬提醒

`finalize_links → package_release（确认 README 无占位符）→ 提交 → retag v3.0.0 → push → 开 Pages → 创建 Release`。

**任何一步改了 README / docs / manifest，都需要重新执行 2.2–2.3（重新打包、重新提交、重新把 tag 移到新 HEAD）再 push。** 当前本地 tag 指向本次收尾后的最终提交；填真实链接后不 retag，就等于要推旧 tag——绝对不要。Toy 获批后补链接也一样重跑这些步骤。若旧 tag 已经推过远端，先与远端确认并只更新正确的新 tag，不要盲目 force。

## 3. B站 Toy 提交（权限获批后，由你确认）

- 目前状态：**已申请发布权限，审批结果未确认；尚未提交、未发布、未上线。不要等审批来安排首发**。如果 1 月 1 日仍未获批，先用 GitHub Pages 链接发 B站主片 / 小红书；Toy 之后获批再补提交，不因审批延迟首发。
- 提交包：`dist/澄明_Toy_v3.0.0.zip`（解压后仅 `index.html` + `assets/`）。提交前运行 `python -X utf8 scripts/build_static.py`（干净 clone 先构建），再运行 `python -X utf8 tests/v3_toy_check.py` 并确认全部通过（手机触摸快速版、localStorage、报告、导出 JSON / CSV、PDF、返回首页、iframe 限制提示、无外链 / 外部请求 / AI 面板）。
- 上传步骤以 B站 Toy 后台实际页面为准；不上传 `docs/`、`tests/`、`legacy/`、`server.py`、README、.env；不选排行榜 / 云存档 / 登录 SDK；不报名 S2；标题 / 描述不加任何 S2 后缀或话题。
- 建议入口文案：“不贴标签的注意力自我观察 · 互动体验”；页面内已有“开源项目，源码见视频简介”文本，无 GitHub 链接。GitHub 地址、Toy 链接只放视频简介 / 置顶评论。准确提交链接与是否上线，需你实际提交并通过审核后再记录 `docs/release/RELEASE_MANIFEST.json`。
- 若后台限制 1MB 入口 / 50MB 整包：当前 Toy 打包结果约 0.67MB，入口文件约 2KB，远低限制；如果审核拒绝某段文本，可去掉“源码见视频简介”那一句再提交（这是唯一可选的非链接提示）。
- 若审核要求移除 `overflow` 或调整跳转，请只做兼容性修复，不改任务逻辑 / 计分。

## 4. 发布后 24 小时内检查

- 打开 Pages URL 的桌面 / 手机：开始 → 示例报告 → 先对你说几句 → 导出 JSON / CSV。AI 区域应只显示「AI 需本地运行 python server.py」，没有 Key 输入框。
- 确认 GitHub Release 的完整 zip 下载可解压、启动 `启动测评.bat` / `python server.py`；hash 与 manifest 一致。
- 如果 Toy 已上线：实际打开 Toy 手机入口验证能完成短版、导出 / 打印在 iframe 中的提示与桌面完整版一致；页面无外链。
- 把真实发布链接、日期、实际结果（非计划）写入 `docs/release/RELEASE_MANIFEST.json` 的 `actualRelease` 字段；未验证前不要写“已上线”。
- 不改测量内核；不在发布当天 debug 新功能，只做回滚或文档修正。

## 5. 不要做的事

- ❌ 不报名 / 不使用 B站 AI 创造公开赛 S2 的标题后缀、话题、赛制；若改主意先暂停公开与推送并重新确认独家条款。
- ❌ 不把全量 zip 当普通观众主 CTA；不要求下载 zip 或先装 Python 才能体验。
- ❌ 不在营销文案用「ADHD 测试 / 自测 / 确诊 / 治愈 / 疗效 / 患者 / 正常人 / 异常」等结论性话术，不诊断评论者。
- ❌ 不虚构用户评价、临床验证或疗效，不收集私信里的真实报告，不展示未授权真人数据。
- ❌ 不添加排行榜、分数对比、登录、追踪、广告、付费、AI 聊天；不把 Toy 变成 GitHub 导流页（页面无外链；GitHub 只在视频简介 / 置顶评论）。
- ❌ 不用“已上线 / 已过审 / 已发布”描述尚未验证的状态。

## 6. 本地发布流程演练（2026-12-26）

按 2.1–2.3 在**临时干净 clone**（只含 Git 跟踪文件；`OWNER=demo-owner`，Toy 未获批不传 `--toy-url`）执行过一次完整验证：填三条链接 → `--check` 报“Toy 仍待补”且退出 0 → `package_release.py` 重新生成 zip 与 manifest → README 无占位符 / Toy 行为纯文本“待审批后补” → 提交后 `git tag -f -a v3.0.0` 指向新 HEAD → `rev-parse HEAD == rev-list -n1 v3.0.0`；未 push、未开启 Pages、未创建 Release。演练只发生在临时目录，没有把 demo 链接写回本仓库。详细结果见 `docs/release/ACCEPTANCE_v3.0.0.md` 的“2026-12-26 发布收尾”节。
