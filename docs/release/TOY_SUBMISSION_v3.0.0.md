# B站 Toy v3.0.0 提交说明（待权限获批 / 由用户提交）

> 状态：**已申请发布权限，审批结果未确认；尚未提交、未上线。** 不要等审批才做 1/1 首发；如未获批，1/1 用 GitHub Pages 入口，Toy 通过后再补。
> 只做 Toy 普通发布；不报名 B站 AI 创造公开赛 S2，不加 S2 标题后缀 / 话题。不选排行榜 / 云存档 / 登录 SDK。

## 1. 提交包

- 路径：`build/toy/`（构建目录）→ 打包为 `dist/澄明_Toy_v3.0.0.zip`（提交 / 上传用）
- 大小：`build/toy` **682,144 字节（约 0.68MB）**；`index.html` **1,741 字节**，远低于 Toy 1MB 入口 / 50MB 整包限制（以官方当时实际门槛为准）。
- 顶层**只有**：`index.html` 与 `assets/`（12 个文件）；不含 `docs/`、`tests/`、`legacy/`、`server.py`、`README`、`.env`、`.github`。
- 文件与 SHA-256：见 `docs/release/static-manifest.json` 的 `toy.files`；构建后不要手改包内文件。
- 源码和构建脚本：`assets/` + `scripts/build_static.py`；Toy 的 `app.js` 由构建脚本确定性移除 AI 代码 / 面板，`report.js` 移除 AI 章节，`data.js` 移除 AI 法律句；如构建断片失配会直接报错。

## 2. 本地验证已做

`python tests/v3_toy_check.py` → **96 项通过**（`docs/release/v3-toy-check-result.json`）：

- 子路径 `/build/toy/` 加载，所有资源为相对路径；
- Edge 手机视口 390×844，`pointerType=touch` 的 PointerEvent 完成探索性短版 4 个任务（60/40/16/12）与 6 部分自评；
- Toy 手机视口首页同样渲染五档文字单选卡片（15 张，触控高度 ≥44px，无横向溢出），可见文字不含「0–10」「/10」「疲劳≥7」；Toy 手机快速流程通过新的文字卡片填写并保存内部值；
- localStorage 写入 / 返回首页后 active 清理 / history 保留；
- 报告含《先对你说几句》、安全信息（普通文本，无 tel:）、九节完整；
- 导出 JSON / CSV 成功（JSON 保留原始试次；CSV 为 1 行表头 + 128 个快速版正式试次，schema 3.0.0）；
- Edge `Page.printToPDF` 成功；无横向溢出；无脚本错误；
- Toy 页面 / 报告不含任何 AI 面板 / 同意框 / 生成按钮 / `data-action=run-ai` / `api.openai.com` / `/api/ai`；可见文案不含 AI（源码注释除外）；
- 全流程资源同源，无外部请求，无外链 / tel: 链接；
- 同源 iframe + sandbox（无下载 / 弹窗权限）：隐藏全部导出 / 打印按钮，显示「完整导出请使用桌面完整版」；
- `site/`（GitHub Pages）：报告只显示「AI 需本地运行 python server.py」，无 Key 表单 / AI 按钮，无外部请求。

## 3. 未验证 / 待用户完成

- 官方 `toy_doctor.py` 在本机 / 仓库中不存在，未运行官方脚本；按用户给定 1MB / 50MB 与内容自检表 + 自建脚本做了本地检查。**未进行官方后台上传、审核或审核后真实预览。**
- B站 Toy 真实页面环境（除同源 iframe 近似外）未验证；平台若有特殊域名、sandbox、CSP、白名单限制，由你在获批后做真实预览。若平台不接受“开源项目，源码见视频简介”这句话，可去掉该脚注后再提交；无法改动计数 / schema。
- Toy 链接 `{{TOY_URL}}` 待你提交并确认后回填；未获批时不要写“已上线”。

## 4. 建议提交字段（以平台实际为准）

- 名称：**澄明 · 不贴标签的注意力自我观察**
- 一句话：用一组短任务，看看自己在什么条件下更容易专注、又需要怎样的支持；不是 ADHD 自测，不是诊断工具，不卖课卖药，免费开源。
- 入口页：`index.html`；入口参数：无需参数。
- 平台若要求填写简介 / 标签：优先「注意力」「自我观察」「非诊断」「开源」。不要报名 S2；不要添加 S2 标题 / 话题。
- 上传前再运行：`python scripts/build_static.py` 然后 `python tests/v3_toy_check.py`；若构建后改过任何源文件，重新打包 `dist/澄明_Toy_v3.0.0.zip` 并核对 static-manifest 中 SHA。

## 5. Toy 页面内的外链规则

- 页面内**没有** GitHub 外链、没有 tel:、没有外部 API 域名；GitHub 地址放在视频简介 / 置顶评论（模板见 `docs/LAUNCH_PLAYBOOK.md` 第 6 节）。
- 不放排行榜 / 分数对比 / 登录 SDK / 云存档 / 追踪。
- 页面允许保留的一句非链接文案：“开源项目，源码见视频简介 · 本页无外部链接”。
