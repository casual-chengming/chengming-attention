# 澄明 v3.0.0 · 开源首发验收记录（2026-12-25 初版，2026-12-26 第二轮返工更新）

> 版本仍为 v3.0.0；协议 `v3-validity-1`、规则 `local-rules-3.0.0`、schemaVersion `3.0.0` 均未改变。
> 测量内核（任务 / 试次 / 阈值 / 计分 / 分母 / 有效性 / 输出 JSON Schema）未改；本次只整理公开表达、支持页、安全守卫、静态发布准备与测试。

## 1. 最终测试结果

| 套件 | 结果 | 证据 |
|---|---:|---|
| 单元测试（原基线 + 支持页 + 五档状态） | **19 / 19 通过**（原 17 + 新增《先对你说几句》 + 五档文字 / 内部映射） | `tests/v3-unit-result.json` · `tests/v3-unit-last.log` |
| Schema / server policy check | **16 项 check 通过，0 errors** | `docs/v3/v3-schema-result.json` |
| 浏览器 E2E（原快速流程 + 新增标准版随机顺序 / 硬刷新 / 工作记忆 / 旧 localStorage 映射） | 本地含 `legacy/` 归档：**345 / 345 通过**；干净公开树无归档：**343 / 343 通过**（两项归档访问检查打印 `SKIP`） | `docs/v3/v3-e2e-result.json` · `tests/v3-e2e-last.log`；干净 clone 结果见 2.9 |
| 发布安全 / 隐私 / AI 守卫 check | **145 通过** | `docs/release/v3-release-check-result.json` |
| Toy / 静态站 / 手机触摸 / iframe check | **96 通过** | `docs/release/v3-toy-check-result.json` |
| 静态构建 | `site/` 13 文件 / 697,517 B；`build/toy/` 12 文件 / 682,144 B（2026-12-26 第二轮返工后） | `docs/release/static-manifest.json` |

> 所有旧断言保留；新测试是在原基线上追加。数字以当前 JSON 结果为准。

## 2. P0 验收对照

### 2.1 隐私表述真实

- [x] 全站（首页 / 表单 / 页脚 / 历史 / 报告 / 设置）与 README 中旧的“数据不上传 / 不会上传 / 纯本地运行 / 本地优先”等绝对说法已移除；统一为 **默认本地、默认不上传；仅当你明确同意启用 AI 时，才会发送白名单脱敏摘要**。
- [x] AI 同意文案新增“脱敏摘要仍可能包含健康相关信息，请只选择你信任的模型服务商。”
- [x] 新增 `PRIVACY.md`：本地存储键、导出物含什么、AI 发送 / 不发送字段、模型服务商风险、清除站点数据 / 换设备 / 更换浏览器后的后果、平台访问日志说明。
- [x] 关闭 AI 时无外部请求：E2E 在启用前检查所有已加载资源同源；Toy 构建全流程 all resources 同源；Pages 静态版无 AI 后端与 Key 表单。
- [x] 开启 AI 必须明确勾选同意并点击按钮；默认未勾选；E2E 检查。
- 测试：`v3_release_check.py` 的公共文件隐私词审计；`v3_e2e` 的同源资源 / 同意文案 / 默认关闭断言；`v3_toy_check` 的全流程资源同源断言。

### 2.2 首页先给立场

- [x] 保留 H1「注意力，值得被认真看见。」；眉题改为「不贴标签的注意力自我观察」。
- [x] 主 CTA「开始探索」、次 CTA「先看示例报告」（修复上次运行的文案与操作）。
- [x] Hero 副文案采用“不卖东西，也不替你下结论”的版本。
- [x] 在 hero 之后、效度横幅之前：**三个约定**（不诊断不贴标签 / 不卖焦虑不卖答案 / 把选择权还给你）。
- [x] 效度横幅标题改为「先别急着给自己下结论。」；保留有效 / 部分有效 / 无效、不再输出七维、非临床诊断、睡眠<5、疲劳≥7 等全部。
- [x] 降临床化：微行为遥测 → 任务内操作记录；开始评估 → 开始探索；建立档案，进入评估 → 保存状态，开始探索；评估室 → 观察室。
- [x] 首页明显处：「不诊断 · 不卖课卖药 · 无广告 · 免费开源」。
- [x] 时长口径：短版含准备 / 练习 **8–12 分钟**；标准版 **25–40 分钟**（建议桌面端）。UI、README、Playbook 一致，不再用 6–8 分钟当卖点。
- [x] 首页源码不含 ADHD 测试 / 自测；README 只在否定边界句使用，不当作卖点。
- 测试：`v3_release_check.py` 文案检查；`v3_e2e` 新首页断言（DOM 顺序、CTA、三卡、隐私词缺失、时长）；截图 `docs/v3/screenshots/01-home.png` / `01-home-full.png`。

### 2.3 报告新增《先对你说几句》

- [x] 位置在封面之后、编号 01 前；不编号；九节编号不变（9 个 `.report-section__no`）。
- [x] 本地规则渲染，不依赖 AI；打印 / PDF / 离线 HTML 均包含（`renderArticle` 共用；E2E 检查 HTML，重新生成 demo HTML / PDF）。
- [x] 标题「你不是一道需要被评分的题。」；有效描述今天 / 环境 / 设备；部分有效 / 无效 / 仅自评分别有对应限制语句。
- [x] 三张卡：数字不定义你；困难不妨碍你有力量（优势不是安慰分，不用来抵消困难）；求助不是认输。
- [x] “把这份记录变成下一步”、具体求助时机、“你不需要先拿到一个诊断，才配得到帮助；也不需要等到‘足够严重’才去求助。”逐字保留。
- [x] 安全信息：120 / 110 / 最近急诊；12356（不能替代危机干预）；普通文本，无 `tel:`。
- [x] 睡眠 / 疲劳差 → “先照顾今天的身体，比从这份数据里多得出一个结论更重要”；允许合上页面、暂停、只带自评求助；完整收尾句。
- 测试：unit 新测试覆盖 valid / partial / invalid / self-only / tired（验证不同类型语句与高疲劳提示）；E2E 检查屏幕文本与 DOM 位置；demo HTML / PDF 重新生成。
- 新截图：`docs/v3/screenshots/11-report-support.png`；`docs/release/screenshots/toy-report-support-mobile.png`；首页新截图为 `01-home.png`。

### 2.4 AI 提示词与策略守卫

- [x] 系统提示词新增长文：不诊断 / 不排除 / 不暗示；去污名去浪漫化；语气结构；证据不一致与 confidence；优势与小实验；安全与 180–450 字 / 3–5 句；12–17 岁陪同。
- [x] 守卫保留原诊断 / 用药检查，并新增排除诊断、暗示诊断、浪漫化、人人都有、懒惰归因、空泛正能量、保证疗效、结论性措辞等。
- [x] 正反例：拒绝“你就是 ADHD。/ 你没有 ADHD。/ 你更像 ADHD。/ ADHD 是你的天赋。/ 每个人都会有点 ADHD。/ 你只是懒，不够自律。/ 建议服用哌甲酯 18mg。”等；放行“这份材料不能判断是否 ADHD。/ ADHD 不是天赋。/ 若困扰持续影响生活，建议咨询精神科或临床心理科。” —— 见 `tests/v3_release_check.py` 与 `v3-release-check-result.json`。
- [x] 前端 `Data.DEID_CONSTRAINTS` 与服务端 `sanitize_payload` 的 constraints 逐项一致；8 条，含新安全内容。
- [x] AI 默认关闭、输出 schema 未改（7 字段不变）；`summary` 180–450 字 / 3–5 句；实验 1–3 个、医生问题 2–5 个、模式 1–2 个（运行时校验）。
- [x] E2E：默认关闭、明确勾选后成功、坏 JSON 报错且保留本地报告 / 不覆盖原成功结果；上游收到 v3 schemaVersion 3.0.0 且无 dimensions。

### 2.5 Toy 专用静态包

- [x] `build/toy/` 顶层仅 `index.html` + `assets/`（12 文件，682,144 B；入口文件约 2KB，远低于 Toy 1MB 入口 / 50MB 整包）。
- [x] 全相对路径，部署在 `/build/toy/` 子路径已验证（真实 Edge；同源资源）。
- [x] Toy 版 AI 控制台 / 同意框 / 密钥输入 / `/api/ai/*` 调用 / `api.openai.com` 占位域名已物理移除；可见文案不含 AI；无 GitHub 链接、无 tel:、无外部链接。静态扫描 + 浏览器 DOM + 资源性能条目共同验证。
- [x] Toy 默认短版，标准版提示“建议桌面端”。
- [x] 手机视口 390×844：用 pointerType=touch 的 PointerEvent 完成快速版 4 任务、localStorage、6 部分自评、报告显示、JSON / CSV 导出、PDF 打印、返回首页。见 `v3_toy_check.py` / `v3-toy-check-result.json`。
- [x] 同源 iframe + sandbox（不授下载 / 弹窗）：报告隐藏 JSON / CSV / HTML / 打印按钮并提示「完整导出请使用桌面完整版」；不留坏按钮。
- [x] 不接 Toy 排行榜、云存档、登录 SDK；无分数对比。
- [x] 本地没有官方 `toy_doctor.py` 可用：按用户给定 1MB / 50MB 限制、内容自检表与自建 `tests/v3_toy_check.py` 验证；**未做**官方平台后台上传 / 审核 / 真实预览（权限未批，用户授权动作）。

### 2.6 GitHub 开源与 Pages 准备

- [x] `LICENSE`（AGPL-3.0-only 完整文本）、`PRIVACY.md`、`CONTRIBUTING.md`；README 首屏按要求重写。
- [x] 本地 git repo、`main`、commit、`v3.0.0` tag：见 `docs/release/GIT_STATE.md`。
- [x] Pages workflow `.github/workflows/pages.yml` 存在；`site/` 静态构建仅 index.html + assets（13 文件，697,517 B，不含 server.py / tests / legacy）；无 AI 后端提示与无 Key 表单已验证（Toy check 的 Pages 段）。
- [x] 未 push、未创建 GitHub 仓库 / Pages / Release / Toy 提交——见 `docs/release/GITHUB_RELEASE_v3.0.0.md` 与最终回报中的用户待办。
- [x] `.gitignore` 排除了 `.env`、`legacy/`、`dist/`、`build/`、`site/`、旧 v2 docs 等；commit 内容见 GIT_STATE。

### 2.7 1 月 1 日发布物料

- [x] `docs/LAUNCH_PLAYBOOK.md`：账号定位、90 秒横屏主片（分时口播）、2 条 30–45 秒切片、小红书图文、抖音文案、3 个标题、封面文字、置顶评论模板、发布顺序、复盘指标、禁用话术。
- [x] 发布顺序：1/1 B站主片 + Toy（若获批）/ 同日小红书；1/2 抖音 / 视频号切片；其他平台只宣传 GitHub / Pages。
- [x] 不报名 S2，不使用 S2 标题 / 话题（文中明确禁止）。
- [x] 置顶评论包含非诊断、免费开源、无广告等 及 120 / 110 / 12356 与不诊断评论者。

### 2.8 2026-12-26 第一轮发布收尾（历史；当时数值为 18 unit / 185 E2E 等，最新见 2.9）

- [x] `tests/v3_e2e.py` 的旧版 v1 / v2 归档访问检查现在仅在 `legacy/` 存在时执行；干净公开树会打印两条 `SKIP  legacy/ 不存在…`。本地含归档 **185 / 185**，干净 clone 不含归档 **183 / 183**，其余断言相同且全部通过。
- [x] README / CONTRIBUTING 的测试命令把 `python -X utf8 scripts/build_static.py` 放到 `v3_toy_check.py` 之前，并写明干净 clone 必须先构建 `build/toy/` 与 `site/`（二者不在 Git 中）。
- [x] `scripts/finalize_links.py` 的 Toy 未获批分支：不传 `--toy-url` 时，README 的 B站 Toy 行成为**纯文本** `待审批后补`（`| **B 站 Toy 互动版** | 待审批后补 |`），不会变成坏的 Markdown 链接；`--check` 退出 0 并明确输出「Toy 仍待补」。Toy 获批后传 `--toy-url` 可把纯文本恢复为正常 Markdown 链接（已在临时 clone 验证）。
- [x] 发布流程写进 `docs/release/GITHUB_RELEASE_v3.0.0.md`：`finalize_links → package_release（重新生成两个 zip 与 manifest、确认 README 无占位符）→ commit → retag v3.0.0 → push → 开 Pages → 创建 Release`；填链接后必须 retag 到新 HEAD，不推旧 tag。`scripts/package_release.py` 现在会先自动运行 `scripts/build_static.py`，所以干净 clone 也能直接按这个顺序执行。
- [x] `server.py` 出站 User-Agent 改为 `Chengming v3 Attention Self-Observation/3.0.0 (local)`（HTTP 头保持 ASCII，用 romanized 澄明 v3 名称）；Toy 的 `.v3-toy-source` 提示在 `assets/v2.css` 中加了 `padding: 10px 20px 0` 与 `text-align:center`，并已重建静态产物。
- [x] 收尾后本地重跑：unit **18 / 18**、schema **16**、release **145**、toy **84**、E2E（含 legacy）**185 / 185** 全部通过。
- [x] **干净公开树验证（临时目录仅含 Git 跟踪文件）**：`git clone` 后确认没有 `legacy/`、`dist/`、`build/`、`site/`；依次运行 unit 18、schema 16、release 145、`build_static.py`、toy 84、E2E **183**（两条 SKIP）全部通过，无失败。
- [x] **发布流程演练（临时 clone，OWNER=demo-owner，Toy 未获批不传 `--toy-url`）**：初始 `--check` 退出 2 并列出占位符 → `finalize_links.py --owner demo-owner` 把 GitHub / Pages / Releases 填好、README Toy 行变为纯文本 `待审批后补` → `--check` 退出 0 并提示「Toy 仍待补」 → `package_release.py` 在无 `build/` 的 clone 中自动重建静态并重新生成两个 zip / manifest，`unresolvedLinkTokens` 为空，zip 内 README 无占位符且 Toy 行是纯文本 → `git commit` + `git tag -f -a v3.0.0`，新的 `HEAD` 与 `rev-list -n1 v3.0.0` 相同、旧 tag commit 已被移动 → 未 push / 未开 Pages / 未创建 Release。
- [x] 另在临时 clone 验证了 Toy 获批后的 `--toy-url` 补链接分支：README Toy 行恢复为正常 Markdown 链接，`--check` 退出 0 并输出「Toy 链接已填」。演练链接仅写入临时目录，没有写回本仓库。
- 当前本地 Git 最终 tag `v3.0.0` 仍在本次收尾提交上；真实 GitHub / Pages / Releases / Toy 链接仍未填，需要由用户确认 owner 后按 `GITHUB_RELEASE_v3.0.0.md` 2.1–2.6 执行（填链接后重新 package_release、commit 并 retag 再 push）。

### 2.9 2026-12-26 第二轮返工（用户实测 2 个 P0；测量内核 / 分母 / 有效性 / JSON schema 未改）

- [x] **标准版工作记忆崩溃（P0）**：根因是 `assets/js/tasks.js` 顶部缺少 `isNum`，`WorkingMemoryTask._nextAdaptiveSpan()` 在正式试次结束时（`runTrial`）抛出 `ReferenceError: isNum is not defined`。已按指定定义 `function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }`（与 `round` / `max` 一起在顶部）；`_nextAdaptiveSpan()` 的算法与范围未改。用 Acorn 做了作用域遍历静态扫描：修复后 `tasks.js` 未解析标识符 **0**；临时删掉 helper 能复现 **1 个 `isNum` @ 566**，证明扫描不是空跑。
- [x] **标准版浏览器 E2E**（`tests/v3_e2e.py` 的 `[6]` 段）：从 UI 以标准版 + 随机顺序建立会话（校验 `taskOrderSeed` 可复算、9 个任务含可选延迟等待）；完成前置任务后在概览用 `Page.reload {ignoreCache:true}` 硬刷新，恢复同一随机顺序并确认下一项为工作记忆；再继续到全部任务、完整自评和报告。最近一次实际随机顺序：`flanker → task_switching → go_nogo → delay_wait → visual_search → time_estimation → working_memory（硬刷新后）→ sart → simple_rt → 报告`（顺序随 seed 随机，每次不同）。
- [x] **工作记忆断言**：练习门槛通过 → 理解检查通过 → 正式 **18** 个试次 → 中段注意力确认（`afterTrial=9`、`passed=true`）→ 短休息 → `status=done`；全程 `window.__V3_TASK_ERROR__` 不存在。同一次标准版流程还完成了此前未跑的 `simple_rt` 40、`go_nogo` 100、`task_switching` 52、`delay_wait` 4 等 9 个任务；每个任务都检查 `status=done`、试次数、短休息、无 `TASK_ERROR`。这补上了“E2E 只覆盖短版 4 任务”的漏检。
- [x] **主观状态五档文字卡片**：测试前疲劳 / 压力 / 分心与测试后努力 / 动机 / 分心，全部改为 `input[type=radio]` + 五张文字卡片（不显示数字、不是 0–10 下拉）。标签与选项照单实现：疲劳「现在有多累？」精神充足 / 有点累 / 明显疲劳 / 很疲惫 / 几乎撑不住；压力「最近一周压力有多大？」很轻松 / 有一点压力 / 压力不小 / 压力很大 / 快扛不住了；分心「开始前此刻有多容易分心？」很容易专注 / 偶尔走神 / 有些分心 / 经常分心 / 几乎没法专注；努力 / 动机 / 测试后分心按指定五档。每组都显示「凭第一感觉选最接近的，不用精确打分」。
- [x] **固定内部映射与阈值**：`Data.STATE_SCALE_VALUES = [0, 2, 5, 8, 10]`，字段名、`schemaVersion 3.0.0` / JSON Schema、阈值均未改。第 3 档（值 5）不触发；第 4 档（值 8）起按原规则触发：fatigue≥7、stress≥8、pre distraction≥8、post distraction≥7、post effort≤3。E2E 验证 `fatigue=5` 直接创建探索短版不弹闸门；`sleep=4, fatigue=8` 弹闸门并显示文字档位；unit 验证值 5 不触发、值 8 触发。
- [x] **所有展示位置去数字**：首页效度横幅 / 准备说明 / 概览摘要 chips、状态闸门弹窗、报告状态面板、重测趋势状态列、状态提示、替代解释、基线原因都使用 `Data.stateScaleLabel()` 输出文字；弹窗文字中的「疲劳≥7」改为「选择了『很疲惫』或『几乎撑不住』」。界面可见文字已验证搜不到「0–10」「/10」「0–100」「疲劳≥7」；旧的「七维 0–100」可见文案一并改为不带数字的表述（测量内核与阈值未动）。
- [x] **旧 localStorage**：任意 0–10 数值按最接近档位显示（tie 取较高档；如疲劳 4→明显疲劳、压力 4→压力不小、分心 3→偶尔走神、9→几乎撑不住、测试后努力 7→比较投入），不改写原始字段；读取旧报告时若检测到旧数字量表述，会在内存里用同一原始记录重建展示报告（保留 `generatedAt` / 旧 AI 结果），不写回 localStorage。E2E 注入含 4/4/3 与 effort 7 / motivation 7 / distraction 4 的旧样本文本，验证显示「明显疲劳 / 压力不小 / 偶尔走神 / 比较投入 / 比较有动力 / 有些分心」、无旧数字，且 localStorage 原值 / 原文未改。
- [x] **AI 提示词**：SYSTEM_PROMPT 新增“不要复述内部 0–10 编码；提到疲劳、压力、分心、努力、动机时使用文字档位”及五组映射；`Data.DEID_CONSTRAINTS` 与服务端 `sanitize_payload` 的 8 条约束逐项同步加入同一规则。输出 JSON schema / 守卫入口 / 长度要求未改。
- [x] **同步产物**：`assets/js/demo.js` 示例值改为新的五档值（前状态 5 / 5 / 2，后状态 8 / 8 / 5）；demo HTML / PDF / JSON / CSV、E2E 截图（含新 `01-home-mobile.png`、`12-standard-before-reload.png`、`14-standard-report.png`、`15-legacy-scale-report.png`）、Toy / Pages、两个 zip、`RELEASE_MANIFEST.json` / `static-manifest.json` 全部刷新。README、CONTRIBUTING、GITHUB_RELEASE、TOY_SUBMISSION、验收记录同步更新。
- [x] **最终测试**：unit **19 / 19**、schema **16**、E2E（本地含归档）**345 / 345**、release **145**、Toy **96** 全部通过。干净公开树（临时 clone 仅 Git 跟踪文件，无 `legacy/` / `dist/` / `build/` / `site/`）：unit 19、schema 16、release 145、`build_static.py` 后 Toy 96、E2E **343 / 343**（两条 legacy 检查 SKIP）全部通过，无失败。

## 3. 未验证 / 需要用户授权的步骤（不是已交付事实）

- **未 push** 到 GitHub；**未创建** GitHub 仓库、**未开启** Pages、**未创建** Release、**未上传** 完整 zip。
- **未在 B 站 Toy 后台提交 / 审核 / 发布**；Toy 权限审批结果未确认；不要当成已上线。
- **未回填真实链接**：README / Playbook 中 `{{...}}` 占位需在账号确定后运行 `python scripts/finalize_links.py --owner ... [--toy-url ...]`；`finalize_links.py --check` 现在会报告未填。
- 未接真实模型服务商调用；AI 由本地 mock 上游验证服务器校验与浏览器流程。未验证非英文语言 / 其他浏览器（仅 Edge）。
- 官方 Toy 审核未做；官方 `toy_doctor.py` 本机没有；只有本地自建检查（记录如上）。
- 全部阈值、描述带、有效性规则仍为演示性，未经临床常模、信效度或诊断准确性验证。
