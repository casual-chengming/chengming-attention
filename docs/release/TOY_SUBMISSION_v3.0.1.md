# B站 Toy v3.0.1 提交说明（待权限获批 / 由用户提交）

> 状态：**未提交、未上线；审批结果未确认。** 不要写“已上线”。只做 Toy 普通发布；不报名 B 站 AI 创造公开赛 S2，不加 S2 标题 / 话题；不选排行榜、云存档、登录 SDK。

## 1. 提交包

- 路径：`build/toy/`，打包为 `dist/澄明_Toy_v3.0.1.zip`。
- 顶层只有 `index.html` 与 `assets/`（12 个文件）；不含 docs、tests、legacy、server.py、README、.env、.github。
- 最终字节数与 SHA-256 以 `docs/release/RELEASE_MANIFEST.json` 的 `assets.toyZip` / `toyBuild` 为准；先运行 `python scripts/build_static.py`，不要手改构建产物。
- Toy 构建由 `scripts/build_static.py` 生成：从 `app.js` 物理移除 AI 面板 / API 调用，从 `report.js` 移除 AI 章节，`data.js` 去掉 AI 法律句；如 cut 失配直接报错。

## 2. 本地已验证（v3.0.1）

`python tests/v3_toy_check.py` → **120 项通过**（`docs/release/v3-toy-check-result.json`）：

- 子路径 `/build/toy/` 加载，资源全部相对路径；手机 390×844、pointerType=touch 的 PointerEvent 完成短版 4 任务（60/40/16/12）与 6 部分自评。
- 首页 15 张五档文字卡片（触控高度 ≥44px）；生态日志五档文字卡片；无「0–10」「/10」「疲劳≥7」等旧数字。
- 报告第一页含《要不要去看医生？》与「先看这一页」、三档之一、安全信息（文本，无 tel:）、九节；`v3.0.1` 的 `sart` 只认 J 或专用「点」按钮，Toy 自动点击测试覆盖；
- JSON / CSV 导出前均弹未默认勾选的隐私确认；JSON `schemaVersion=3.0.1` 且无 `record.id` / `profileKey` / `CM3-` 可读档案号；CSV 去 sessionId；文件名为日期 + 随机短码。
- Toy 页面 / 报告无 AI 面板 / 同意框 / run-ai / `api.openai.com` / `/api/ai`，报告可见文字不含 AI；资源全同源；iframe sandbox 隐藏所有导出 / 打印按钮并提示桌面完整版。
- `site/`（GitHub Pages 静态预览）：无 AI 表单 / 外部请求，报告提示「AI 需本地运行 python server.py」。

## 3. 未验证 / 待用户完成

- 官方 Toy 后台上传、审核、审核后真实预览未执行；仓库不存在 `toy_doctor.py`。
- B 站 Toy 真实域名 / sandbox / CSP / 白名单环境未验证（本地仅同源 iframe 近似）。
- Toy 地址模板为 `待审批后补`。请在平台审批后核对真实入口，再用于宣传。
- 提交前再运行 `python scripts/build_static.py` 与 `python tests/v3_toy_check.py`；若改了源文件，重新运行 `scripts/package_release.py` 并核对 manifest。

## 4. 建议提交字段

- 名称：**澄明 · 不贴标签的注意力自我观察**
- 一句话：用一组短任务，看看自己在什么条件下更容易专注、又需要怎样的支持；不是 ADHD 自测，不是诊断工具，不卖课卖药，免费开源。
- 入口页：`index.html`；无需参数。标签优先：注意力、自我观察、非诊断、开源。
- 页面内不放 GitHub 外链、tel: 链接或外部 API 域名；GitHub 地址放在视频简介 / 置顶评论。可保留非链接脚注「开源项目，源码见视频简介 · 本页无外部链接」。
