# 澄明 · 不贴标签的注意力与执行功能自我观察

<!--
  维护者发布前（不会显示在 GitHub 页面上）：
  python scripts/finalize_links.py --owner <你的 GitHub 用户名> --repo chengming-attention [--toy-url <已获批的真实 Toy 链接>]
  确认不再有 {{...}} 占位；部署步骤见 docs/release/GITHUB_RELEASE_v3.0.0.md。
  Toy 页面内不放 GitHub 外链；GitHub 地址放在视频简介与置顶评论。只做 B站 Toy 普通发布，不报名 / 不使用任何 S2 公开赛标题、后缀或话题。
-->

> **免费开源 · 无广告 · 无付费 · 不卖课卖药 · 非诊断**
>
> 一个免费开源的注意力与执行功能自我观察工具。不是 ADHD 自测，也不是诊断工具；不替你下结论，只帮你看看自己更容易在什么条件下投入、又需要怎样的支持。

![澄明新首页：注意力，值得被认真看见](docs/v3/screenshots/01-home.png)

## 在线体验 / 示例报告 / GitHub Pages

| 入口 | 链接 | 说明 |
|---|---|---|
| **在线体验（GitHub Pages）** | [打开在线版]({{PAGES_URL}}) | 静态站，打开即用；无需注册、无需安装 Python；在线版不提供 AI 后端 |
| **示例报告** | [HTML 示例](docs/v3/demo-report.html) · [PDF 示例](docs/v3/demo-report.pdf) | 标准版内置演示数据；先看报告长什么样 |
| **B 站 Toy 互动版** | [在 B 站 Toy 打开]({{TOY_URL}}) | 仅当 Toy 发布权限获批并由维护者提交后可用；当前状态以仓库 Release 说明为准 |
| **GitHub 源码主页** | [{{GITHUB_URL}}]({{GITHUB_URL}}) | 源码、issue、贡献说明与更新记录 |
| **离线完整包** | [GitHub Releases]({{RELEASES_URL}}) | 仅在需要完全离线时下载（约 14MB；不含旧版归档）；**普通读者请直接点上面的在线体验，不需要先下载 zip，也不需要先装 Python** |

## 它是什么 / 不是什么

**它是什么：** 一个以“自我观察”为主线的小工具：约 8–12 分钟的探索性短版（4 个任务）或约 25–40 分钟的标准版（9 个任务，建议桌面端），用行为任务、任务内指针 / 触摸操作记录、结构化自评、测试前后状态和过去 7 天的生态日志，给出带唯一分子 / 分母的原始指标、有效 / 部分有效 / 无效三档有效性、描述带与重测趋势。报告还会先对你说几句：数字不定义你，困难不妨碍你有力量，求助不是认输。

**它不是什么：** 不是 ADHD 测试 / 自测，不是诊断工具，不是临床心理测验，不是治疗或康复方案，也不是“人格 / 能力评分”。所有阈值、描述带、有效性规则都是演示性内部规则，未经临床常模、信度或效度验证。它不能判断你是否 ADHD，不能替代精神科 / 临床心理科的面诊、发育史采集与鉴别诊断，不能用于决定用药、入学、就业、保险或法律事务。

v3.0.0 保留完整的测量内核：任务试次与规则、分母、有效性判定、输出 JSON Schema 和版本号（`3.0.0`）均未在本次开源整理中改动。**没有新增任务、维度、合成分、概率、排行榜、AI 聊天、付费、广告或追踪。**

## 状态自评：五档文字，不显示数字（测试前后）

- **测试前自由选择三组文字卡片**（提示：凭第一感觉选最接近的，不用精确打分）：
  - 现在有多累？ → 精神充足 / 有点累 / 明显疲劳 / 很疲惫 / 几乎撑不住
  - 最近一周压力有多大？ → 很轻松 / 有一点压力 / 压力不小 / 压力很大 / 快扛不住了
  - 开始前此刻有多容易分心？ → 很容易专注 / 偶尔走神 / 有些分心 / 经常分心 / 几乎没法专注
- **测试后状态**：努力程度 → 几乎没有投入 / 投入较少 / 一般 / 比较投入 / 非常投入；动机 → 完全没动力 / 动力较少 / 一般 / 比较有动力 / 非常有动力；分心 → 同测试前五档文字。
- 界面不显示数字、也不使用 0–10 下拉；五个文字档位的内部值固定为 **0 / 2 / 5 / 8 / 10**，原有字段、JSON Schema 与阈值不变。旧 localStorage 的任意 0–10 数值会按最接近的文字档位显示，不修改历史数据。

## 三个约定

1. **不诊断，不贴标签：** 不说你“是”或“不是”ADHD，只描述这一次、这个环境下的表现。
2. **不卖焦虑，不卖答案：** 没有广告、付费解锁、课程、药品或保健品推荐；ADHD 不是潮流单品，更不该成为一门生意。
3. **把选择权还给你：** 告诉你数据能支持什么、不能支持什么、何时值得求助；要不要继续、要不要就医由你决定。

## 隐私与 AI

- **默认本地、默认不上传；仅当你明确同意启用 AI 时，才会发送白名单脱敏摘要。** 不要求注册或账户，没有云端同步、广告、付费、追踪脚本、在线字体或第三方统计 SDK。当前进度与近期记录只保存在你当前浏览器的 `localStorage` 中。
- **只有你明确勾选同意并点击按钮时才会发生 AI 转发。** 本机完整版可通过 `python server.py` 使用可选的 AI 深度解读；AI **默认关闭**。启用后也只发送白名单脱敏汇总 JSON，不发送姓名 / 化名、精确年龄、档案编号、日期、自由文本备注 / 例子 / 旁证、逐试次原始数据、轨迹采样、seed / plan 或 API Key。
- **脱敏摘要仍可能包含健康相关信息**（注意力、情绪、睡眠、服药自述、功能困扰等），请只选择你信任的模型服务商。模型服务商按其自身政策处理请求；详细信息与发送字段清单见 [PRIVACY.md](PRIVACY.md)。
- GitHub Pages 在线版没有 AI 后端，会明确提示“AI 需本地运行 python server.py”，不显示 API Key 输入框，也不会发起 AI 请求。B站 Toy 版已物理移除 AI 面板与相关代码，没有外链、`tel:` 或外部 API 域名。
- 导出的 JSON / CSV / 离线 HTML / PDF 由浏览器保存到你自己的设备。清除浏览器站点数据、更换设备或浏览器会丢失本地记录；**请先导出再清理**。退出 / 删除不会回收到我们手中——因为没有可回收的云端账户或服务器数据。

## 快速开始

### 普通读者

点上面的 **在线体验（GitHub Pages）** 或（若已通过审批上线的）**B站 Toy** 即可。无需 zip、无需 Python。手机可以做探索性短版；标准版约 25–40 分钟，建议桌面端和鼠标 / 键盘（触屏也可作答）。

### 想在本机运行完整版（含可选 AI 代理）

需要 Windows 10/11 + 现代 Edge / Chrome，Python 3.10+（已用 3.12 验证）；无第三方 Python 依赖（标准库）。解压 `/` 克隆本仓库后：

```powershell
双击 启动测评.bat
# 或
python server.py
# 不自动打开浏览器 / 指定端口
python server.py --no-browser --port 8765
```

访问 <http://127.0.0.1:8765/>。服务只监听 `127.0.0.1`。想用 AI 解读时，需要你自己配置模型服务商（环境变量或 .env；格式见 `.env.example`）并在报告页明确勾选同意；不配置 AI 也能完整使用本地任务、报告和导出。不要提交 `.env` 或真实 Key。

也可以直接打开 `index.html` 使用本地任务（推荐用本地服务器，导出离线 HTML 与可选 AI 需要它）。离线完整包只在 [GitHub Releases]({{RELEASES_URL}}) 提供；`build/toy/` 为 Toy 专用静态包，`site/` 为 GitHub Pages 静态构建。

### 目录与回退

- 当前 v3.0.0：`index.html`、`assets/`、`server.py`、`docs/`、`tests/`、`scripts/`。
- `site/`：GitHub Pages 静态站（部署时由 workflow 用 `scripts/build_static.py` 生成，不包含 server.py、tests 或 legacy）。
- `build/toy/`：Toy 专用静态包（只含 `index.html` + `assets/`；无 AI / 外链 / 外部请求；不含 docs、tests、legacy、server.py、README、.env）。
- 旧版归档（v1、v2.0.0）只保留在本地 `legacy/` 与原 `dist/` zip 中，**不在本次公开仓库 / 公开静态站中**；它们的旧隐私表述、旧测量口径不适用于 v3。v2 旧 localStorage 键不会被 v3 读取或迁移。

## 测试

最终回归（2026-12-26 第二轮返工后）已运行：v3 单元、schema / AI 策略、真实 Edge headless 端到端（含标准版随机顺序 / 硬刷新 / 工作记忆 / 旧 localStorage 映射）、发布安全与 Toy 检查。**本地含 `legacy/` 归档时**结果：**19 unit · 16 schema · 345 E2E · 145 release · 96 Toy** 全部通过；**干净公开树不含 `legacy/` 时 E2E 为 343 项**（两项 v1/v2 归档访问检查打印 `SKIP`，其余检查相同并全部通过）。完整日志与 JSON 在 `tests/` 与 `docs/release/`，逐项对照见 [`docs/release/ACCEPTANCE_v3.0.0.md`](docs/release/ACCEPTANCE_v3.0.0.md)。

```powershell
$env:ELECTRON_RUN_AS_NODE='1'
& 'D:\APPlication\ds\DeepSeek Harness.exe' tests/v3_unit.cjs
python -X utf8 tests/v3_schema_check.py
python -X utf8 tests/v3_e2e.py
python -X utf8 tests/v3_release_check.py
python scripts/build_static.py
python -X utf8 tests/v3_toy_check.py
```

- **干净 clone 先构建静态产物**：`build/toy/` 与 `site/` 被 `.gitignore` 排除、不会随 Git 下载，必须先运行 `python scripts/build_static.py`（内部会生成 Toy 与 Pages 两个静态目录），再运行 `v3_toy_check.py`；否则 `v3_toy_check.py` 找不到静态包会失败。`v3_toy_check.py` 同时验证 Pages 静态站。
- 原基线仍须全部通过：**17 unit / 16 schema / 142 E2E**；新增测试覆盖隐私 / 首页 / 报告《先对你说几句》 / AI 正反例 / 静态构建与 Toy 无外链限制，不删除旧断言。
- **2026-12-26 第二轮**新增：标准版工作记忆练习 → 理解检查 → 18 正式试次（中段注意力确认）→ 短休息；标准版随机顺序在硬刷新后从工作记忆继续到报告；并补跑 `go_nogo`、`task_switching`、`delay_wait`、`simple_rt` 等标准版浏览器 smoke；另测旧 localStorage 任意数值按近似文字档位显示、不改历史数据。以上均在 Edge 真实浏览器中执行。
- E2E 使用真实 Edge headless + 本地 mock OpenAI-compatible 上游；浏览流程覆盖探索性短版（4 任务）。标准版 9 任务（含自适应工作记忆、任务切换、延迟等待）由确定性 demo 与单元 / schema 校验覆盖，未做标准版浏览器整流程点击。E2E 的自动指针事件与 mock AI 不代表真实用户或真实模型。
- 测试产物：`tests/v3-unit-result.json`、`docs/v3/v3-e2e-result.json`、`docs/v3/v3-schema-result.json`、`docs/release/` 下发布检查结果、`docs/v3/screenshots/`。演示数据由 `tests/v3_make_demo.cjs` 生成；完整测试依赖见 `tests/requirements.txt`。

## 边界与求助

- **非诊断 / 非治疗**：本工具和可选 AI 文本只用于自我观察与就医沟通，不是医疗器械，不是临床心理测验；不能作为诊断、用药、停药、换药、剂量调整或购买药物 / 保健品的依据。所有 AI 输出都可能在格式守卫后被拒绝并回退到本地报告。
- 如果困扰持续数月并明显影响工作 / 学习 / 关系 / 生活管理，或长期焦虑、低落、耗竭，欢迎联系精神科或临床心理科；**你不需要先拿到一个诊断，才配得到帮助，也不需要等到“足够严重”才去求助。**
- 如果你有自伤、伤人想法或处于紧急危险，请立即拨打 **120 / 110** 或前往最近的急诊。中国大陆非紧急心理支持可拨打 **12356**（不能替代危机干预）。12–17 岁请让监护人或可信任的成年人陪同。
- 若报告让你更难受：你可以合上页面、先暂停，或只带自评去求助。睡眠或疲劳很差时，先照顾今天的身体，比从这份数据里多得出一个结论更重要。

## 许可与参与

- 许可证：**[AGPL-3.0-only](LICENSE)**。可自由使用、研究、修改与分发；若你分发修改版或通过网络提供修改版，需遵守 AGPL-3.0-only 的源码提供等要求，且不提供任何担保。商业使用请自行核对 AGPL 义务；本项目不提供医疗建议或诊断服务。
- 参与贡献前请读 [CONTRIBUTING.md](CONTRIBUTING.md)：欢迎错误报告、可访问性 / 文档修复与测试；**不接受改变测量逻辑、虚构疗效、诊断承诺、暗黑模式、追踪或医疗建议**。隐私细节见 [PRIVACY.md](PRIVACY.md)。
- 首发日期：2027-01-01。账号定位：“做开源心理工具和 AI 游戏的独立开发者；不是医生，不提供诊断或治疗建议。” 1 月 1 日只做 B站 Toy 普通发布（不参加任何 S2 公开赛，也不加 S2 后缀 / 话题），同日小红书；1 月 2 日抖音 / 视频号切片。详见 [`docs/LAUNCH_PLAYBOOK.md`](docs/LAUNCH_PLAYBOOK.md)。

---

### 技术细节（往下放）

- **版本 / 规则**：v3.0.0 · `local-rules-3.0.0` · 协议 `v3-validity-1` · schemaVersion `3.0.0`。v3 is frozen for this release: measurement core, denominators, validity rules and output JSON Schema are unchanged.
- **设计文档**：[`docs/UPGRADE_PLAN_v3.md`](docs/UPGRADE_PLAN_v3.md) · [`docs/schema_v3.json`](docs/schema_v3.json) · [`docs/v3/验收对照_v3.md`](docs/v3/验收对照_v3.md)。
- **v3 要点**：扩样（SART 60/80、Go-NoGo 100 且 No-Go 24%、Flanker 40/48、任务切换 52 含 4 warmup、WM 自适应 span 3–10）；唯一分母（总误报率 / No-Go 虚报率 / Go 漏答率分子相同但分母不同）；三档有效性；流程练习门槛 → 理解检查 → 正式 → 中段规则确认 → 短休息；任务顺序锁定、暂停续做；每试次 timing / 微行为 / CSV 原始导出；AI 默认关闭、白名单脱敏、策略守卫与失败回退。没有七维 0–100 合成分或雷达图。
- **新报告的支持页**：封面后、编号 01 前有本地规则渲染的《先对你说几句》（不编号，不改变九节）；含安全电话与求助句；打印 / PDF / 离线 HTML 都保留。
- **旧版**：`legacy/v2.0.0/` 的旧测试、旧报告、旧隐私文案仅作历史归档保留本地；不要把它们与当前 v3 陈述混用。`legacy/` 与旧 zip 不在公开发行包中。

> **重要：** 本项目不是医疗器械，也不构成诊断、治疗或用药建议。所有演示性阈值、描述带、有效性规则与 AI 假设均未经临床常模、信度或效度验证。
