# 澄明 v3.0.0 · 测量效度与流程可靠性优先升级方案

> **SIMULATION · 非临床诊断 · 演示阈值、未经临床常模验证。**
> 本版不新增“花哨维度”，而是修 v2.0.0 的口径与样本量问题、加强标准流程、状态污染控制、可复现元数据和原始数据导出。先出方案与 schema，再按阶段实现；v2.0.0 完整源码归档在 `legacy/v2.0.0/`，旧 zip 保留。
>
> **2026-12-25 发布准备注：** 测量内核仍为 v3.0.0（协议 / schema 不变）。开源首发的首页叙事、`先对你说几句` 支持页、隐私与 AI 文案、Toy / GitHub Pages 准备与发布物料见 [`docs/release/ACCEPTANCE_v3.0.0.md`](release/ACCEPTANCE_v3.0.0.md) 与 [`docs/LAUNCH_PLAYBOOK.md`](LAUNCH_PLAYBOOK.md)。

## 0. 边界与总原则

1. **非临床**：本系统不是医疗器械、不做诊断、不排除诊断、不提供药物 / 剂量 / 治疗建议。所有“描述带”与关注提示仅为内部演示性表述，不是常模、百分位或临床切点。
2. **有效性先于解释**：数据不足即降级。三档：**有效 / 部分有效 / 无效**；无效任务保留原始记录、不进入任何综合解释。
3. **每个指标有唯一分母**：所有比例同时给出分子 / 分母、文字定义与可追溯的试次集合。SART / Go-No-Go 不再用含混的“误报率”；统一拆为：
   - 总误报率（全部试次）= No-Go 误点次数 ÷ 全部正式试次
   - No-Go 虚报率（仅 No-Go）= No-Go 误点次数 ÷ No-Go 试次
   - Go 漏答率（仅 Go）= Go 漏答次数 ÷ Go 试次
4. **去掉七维 0–100 合成指数**：v3 不再生成、不显示、不向 AI 发送“七维表现/冲动控制分”。所有 0–100 合成分数一律退场；改为**原始指标 + 分母 + 描述带 + 95% Wilson 区间（探索性）+ 重测趋势**。避免“冲动控制 87”与“No-Go 虚报 40%”并存这类矛盾。
5. **本地优先、可选 AI**：本地规则引擎先出完整报告；AI 读不到原始试次、自由文本、姓名；默认关闭、失败自动降级。

## 1. 版本、存储与回退

- 版本 **3.0.0**，规则版本 `local-rules-3.0.0`，schemaVersion `3.0.0`；Schema 见 [`docs/schema_v3.json`](schema_v3.json)。
- localStorage 键：`adhd.v3.active`、`adhd.v3.history`、`adhd.v3.settings`。**不读取、不迁移、不比较 v2 数据**（试次数、计分口径、结构改变，不可比）；v2 旧档案仍在浏览器原键中，未被修改。
- **回退**：`legacy/v2.0.0/` 保留 v2 完整源码 / docs / tests；`dist/…v2.0.0.zip` 保留；v1 归档和 v1 zip 继续保留。出现问题时直接用旧目录 / 旧 zip。
- E2E 只测试本机回环与 mock 上游；不接触真实用户数据。

## 2. 任务配置 v3（最少样本与平衡）

v3 按“宁可多花 5 分钟，也别用 10 个试次下结论”的原则扩样。`快速版` 改称 **探索性短版**（仍不能作为正式基线）；`标准版` 约 25–40 分钟（建议桌面端），包含自适应 WM 与更多试次；延迟等待仍可选。

| 任务 | 快速版 练习/正式（其它） | 标准版 练习/正式（其它） | 最少样本规则（不满足 → 至少部分有效 / 无效） |
|---|---|---|---|
| 简单反应时 | — | 5 / **40** | 正式 ≥30；正确 RT ≥20 |
| Go / No-Go | — | 12（3 No-Go）/ **100**，**No-Go 24（24%）** | 正式 ≥80，No-Go ≥20，Go ≥60 |
| SART | 10（2 No-Go）/ **60**，**No-Go 15（25%）** | 10（2 No-Go）/ **80**，**No-Go 20（25%）** | 正式 ≥60（标准≥80 推荐），No-Go ≥15，Go ≥40；否则统计不稳定 |
| Flanker | 6 / **40**（20 一致 / 20 不一致） | 8 / **48**（24 / 24） | 每种条件正确 RT 各 ≥8；正式 ≥40 |
| 视觉搜索 | 2 / **16**（12 有目标 / 4 无目标；8/16 集合平衡） | 2 / **24**（18 / 6） | 正式 ≥16，有/无目标各 ≥4 |
| 时间估计 | 2 / **12**（3s / 6s / 10s 各 4 次） | 2 / **15**（3s / 6s / 10s 各 5 次） | 正式 ≥12，每个区间 ≥2；±25% 容差仅本模拟 |
| 工作记忆 | — | 2 / **18 自适应**（起始 span 3，范围 3–10） | 正式 ≥12；记录实际 span/正确；不设固定上限 |
| 任务切换 | — | 8 / **52 = 4 适应 + 48 计分（24 切换 / 24 重复）** | 计分 ≥40，切换/重复各 ≥16；前 4 适应试次不计分但保留原始 |
| 延迟等待（可选） | — | 1 / **4**（3s/5s/7s/8.5s + jitter） | 正式 ≥3；可选跳过 |
| 各任务练习门槛 | 练习完成且达到任务特定最低正确率（`practiceGate`） | 同 | 不满足 → 只能再练习，不能进入正式 |

- `TASK_CONFIG` 是唯一来源；试次计划 `makePlan` 使用固定 seed，确定性可复现。快速版缺的维度 / 任务就“未测”，不补、不外推。
- **WM 自适应规则**：从 span 3 开始；连续 2 个完全正确 → span +1（上限 8）；任一错误 / 漏答 → span −1（下限 3），连续正确计数清零。数字序列由 seed + 试次 + span 确定性生成（`Data.wmDigitsFor`）。练习固定 span 2/3 并给出答案反馈。报告显示：自适应正确率、最终/最高 span、近似阈值（最后 6 个试次平均 span，仅描述）、每 span 的正确率与 n；样本内准确率目标作为方法说明，不承诺每个人都能到 70–80%。demo 特意不同天花板。
- **Flanker**：一致/不一致打乱平衡；错误 / 漏答试次 **不计入正确 RT**，单独报告错误数。冲突代价 = 不一致正确 RT 均值 − 一致正确 RT 均值；仅当两种条件正确 RT 各 ≥8、代价 ≥0 时展示为“估计值”，否则标“不稳定，不解释方向”。
- **任务切换**：前 4 个正式试次为适应试次（`extra.warmup=true`，不计分但保存）；随后 48 个计分试次严格 24 切换 / 24 重复。`summarizeTask` 只对计分试次做统计，`total` 为计分 n，`rawTotal` / `warmupExcluded` 另存。负切换代价、正确 RT 样本不足 → `switchCostStable=false`，只显示“不稳定”，不硬算。
- **时间估计**：正式计划 3s / 6s / 10s 多区间平衡；报告按区间给出 n、命中、平均相对误差；不把 2–3 次结果当稳定时间知觉。
- **SART**：长版约 60–80 试次、25% No-Go；数字 3 为 No-Go，其余 Go。No-Go 虚报异常高（≥70%）时首先标 `nogo_rule_misunderstanding`：“可能未遵循规则 / 乱点 / 未理解任务”，该任务无效，不进入持续注意解释。

## 3. 标准任务流程与注意力 / 理解确认

每个任务固定：**规则页 →（可选的练习门槛）→ 练习试次（不计分）→ 理解检查（1–2 题，必须全对）→ 正式试次 → 中段注意力确认（长任务 1 次）→ 短休息 → 返回流程概览**。

- **规则页**：规则 / 反馈 / 练习与正式视觉区分；正式开始前明确说明练习不计分。
- **练习**：TaskBase 记录 `practiceAttempts`、`practiceAccuracy`、`practiceGatePassed`。低于 `practiceGate` → 只能再练一遍；如果通过 → 自动进入理解检查（`Data.TASK_QUIZ`，每题有选项与解释）。答错 → 显示正确答案与规则解释，必须重新作答；记录 `ruleCheck{passed,attempts,failures,questionCount}`。未通过不能开始正式。
- **中段注意力确认**：正式试次≥16 的任务在约 50% 处插入 1 次“简单规则确认”（如“数字 3 要不要点击？”）。必须答对才继续；记录 `attentionChecks[{afterTrial, attempts, failures, passed}]`。答错后允许重答并记录一次失败，若正式数据仍需解释则任务降为部分有效。试次数与题目量受控（每任务 1 次进入正式、中段 1 次确认），避免变成注意负荷。
- **短休息**：每次任务完成后进入休息页，默认 15 秒倒计时（E2E 快进），倒计时结束才能“继续”；可点“跳过休息”，但记入 `protocolDeviations` 并使基线资格失效。休息结束返回概览，不自动开始下一任务。
- **任务顺序**：设置页可选“固定标准顺序 / 随机顺序（记录 seed）”；`taskOrder`、`taskOrderMode`、`taskOrderSeed`、`actualTaskOrder` 存入 session 并在报告技术附录显示。v3 **按 `taskOrder` 顺序开始**：不是下一个未完成任务时，开始按钮禁用（防止因任意顺序引入练习 / 疲劳混淆）。自评可提前填。
- **v3 不提供任务级重做**（避免“做了一遍又重做”改变任务顺序 / 熟悉度）；需要重来时清空当前会籍或新建，旧历史不动。v2→v3 无迁移。

## 4. 测试前 / 中 / 后状态

### 4.1 入口强制字段（全部必填）

- 睡眠时长（小时，0–14）
- 主观疲劳（0–10）
- 咖啡因 / 能量饮料（0 / 1 / 2 / ≥3）
- 最近压力（0–10）
- 环境安静度（quiet / some / distracting）＋此刻分心（0–10）
- **是否服药**：未服药 / 按医嘱服用兴奋剂类 / 其他药物 / 不愿回答（仅四选一，不填药名、不要求停药）
- **主要输入方式**：鼠标 / 触控板 / 触摸屏 / 键盘 / 其他；设备自动记录视口、是否触屏、UA、屏幕、刷新率
- 任务顺序选择：固定 / 随机

### 4.2 状态污染自动拦截

睡眠 **<5 小时** 或 疲劳 **≥7/10** → 点击开始测评后弹出状态闸门：“本次仅作探索性记录，不建议作为基线”，三个选择：

1. **只做自评**：建立自评-only 档案（`selfReportOnly=true`，无行为任务，不进入行为趋势 / 基线）；报告只解释自评与状态，明确“未测行为任务”。
2. **改做探索性短版**：切到 quick（并标记 `exploratoryOnly=true`、选择记录 `stateGateChoice='short'`）。
3. **仍按原计划继续**：按所选模式继续，但 `stateNonBaseline=true`、`stateGateChoice='continue'`；报告顶部与基线资格显示不可作基线。可“返回修改状态”取消。

其他高状态（压力≥8、分心≥8、环境 distracting）单列提醒，不强制阻断但影响基线资格 / 写入替代解释。状态字段进入报告“本次状态解释”，不作为能力证据。

### 4.3 测试后状态（第 6 个自评部分，任务完成后才能填）

- 努力程度 0–10、动机 0–10、分心 0–10、是否猜题（从未 / 偶尔 / 常常 / 不确定）。
- 完成此部分才能生成报告；`postState` 写入报告并在解释中列入“努力与参与度”的影响。若自评-only，不锁。
- 记录 `postState.completedAt`。

## 5. 计时、设备与复现

- RT 使用 `performance.now()` 从实际刺激 onset 到响应时间计算；setTimeout 仅作触发，不当计时依据。
- 每个试次 `trials[i].timing` 记录：前一个 ISI 的 planned / actual、刺激实际呈现时长（`stimulusDurationMs`）、响应窗、试次总时长、onset/response 时间戳（页面相对）；任务自报额外 timing。预计与实际的偏差显示在技术附录。
- 记录随机 ISI 的实际值（`isiActualMs`）及抖动；不固定节奏。分窗：正式试次 <60 用**前半 / 后半**（至少每段 8–20 次）；≥60 才用**前 / 中 / 后三段**（每段至少 20 次）。`bins` 以每 **20 试次**为窗；小任务不切碎。
- 记录 `environment`：UA、语言、时区、屏幕宽高 / DPR、输入方式、约 60Hz 用 `requestAnimationFrame` 间隔估计的刷新率（`refreshHz`，E2E/无头有样本数）。这些进入 session / 技术附录 / JSON / CSV。
- **复现**：session/seed、trial plan（进行中档案）、rulesVersion、协议版本、导出时间戳与原始试次完整保留；同一份 session 在同一版本规则下可由 `Metrics.buildReport` 重新计算得到相同报告（报告不含随机内容）。`report.protocol`/技术区显示版本、任务顺序、状态与参数。v3 的原始 JSON / CSV 包含可复核所需参数。
- 不将 RT 的毫秒小数当临床精度；浏览器 / 设备计时误差在技术附录声明。

## 6. 微行为遥测 v3

- Pointer / touch 轨迹在移动事件上按约 **55Hz（≥16–18ms 间隔）** 采样并记录 `pointerSamples` / `samplingIntervalMs`；down/up 关键事件不丢。沿用路径长度、直线距离、路径比、平均 / 峰值速度、急停次数、目标区进入/离开、悬停与犹豫、按压保持时长。
- **提前点击**：`extra.earlyClicks` 保留总次数；可记录的点击另存 `earlyClickGapMs`（相对目标 onset，负值为提前；0–300ms 的提前点击单列为 `earlyClicksWithin300ms`）并保留 `earlyClicks` 计数。连点 / 双击由微行为 extraTaps / doubleClicks 统计；任务中的提前点击不结束试次。
- **切屏 / 失焦**：`context.tabSwitches / windowBlurs / awayMs`，`afterSwitchTrials` 前 3 个正式试次；报告显示切回后 / 其他试次准确率与 RT。≥1 次失焦可能 partial；≥5 次或离开 >30 秒 / 任务 → invalid（`excessive_interruption`，具体阈值见技术附录，演示性）。
- **错误后行为**：`errors` 增加最大连续错误数、错误后下一试次 RT 相对正确 RT 中位的差值、错误后下一试次点击前停顿 / 基础停顿差、即时 / 3 试次内恢复率。
- **按输入方式分开**：微行为汇总含 mouse / touch / pen / keyboard 各组 n、错误率、误答率、额外连点率、按压/点击前停顿均值、路径比；**不把鼠标和触摸混成一个均值**。触摸组“误触 / 多击率”定义为有额外连点（额外 taps>0）的触摸试次 ÷ 触摸应答试次（描述性，不等于真实误触诊断）。样本不足标 n。
- 原始微行为随完整 trials 存于 JSON；CSV 导出逐试次（含 micro 字段、timing、earlyClicks、warmup 等）；轨迹采样仍在 JSON 的 `tasks[*].trajectories`（最多 4 个正式样例，每例≤80 点）。不采集摄像头 / 麦克风 / 键盘内容。

## 7. 有效性分层与判读（v3 核心）

### 7.1 任务级 status

- **valid（有效）**：无 invalid / partial 标记；样本、条件平衡、练习通过、理解检查通过、无高影响过程问题。
- **partial（部分有效）**：数据可用但有限制（如小样本警告、某条件正确 RT 不足、切换代价不稳定、一次失焦、理解/注意力检查曾错后重答通过、负代价不硬算）。该任务仍可在“有限制”下展示原始指标，但不给强描述带。
- **invalid（无效）**：不进入任何综合/描述带/趋势比较，只保留原始记录。无效标记（可叠加，全部写入 flags）：
  - `practice_incomplete` / `rule_check_not_passed`：无完成练习或理解检查通过记录却有正式数据；练习次数不足（`practiceAttempts=0`）。
  - `nogo_rule_misunderstanding`（Go/No-Go、SART）：No-Go 虚报率≥70%（No-Go 足够时）→ 先怀疑未遵循规则 / 乱点 / 未理解任务，**不解释为持续注意 / 抑制差**。另 `random_clicking` 针对选择任务低正确率＋过快、搜索/等待误报率>60%、WM 几乎全错且回忆极短等。
  - `ultra_fast`：RT 低于任务下限（简单 120ms、Go/NoGo 150、SART 150、Flanker 180、搜索 200、切换 180、等待 120、WM 400ms）且占已作答 RT >30%（≥6 个作答 RT）。
  - `consecutive_omissions`：最长连续漏答 ≥5 或总漏答率>40%。>20% 或连续 3–4 → partial `omission_warning`。
  - `low_engagement`：可判定试次（有 RT 或正确拒绝 / 放弃记录）< max(4, 40%×n)。
  - `excessive_interruption`：切屏+失焦≥5 次或累计离开≥30 秒（任务级）；≥1 → partial `interrupted`。
  - 子条件样本不足：Go/NoGo（Go<60/NoGo<20）、SART（Go<40/NoGo<15）、Flanker / 切换每条件正确 RT<8 等 → partial `small_condition_sample`；总 n 低于最少 50% → invalid `insufficient_trials`，低于最少但≥50% → partial `small_sample`。
  - `attention_check_failed`：中段注意力确认经过重答仍答错 / 最终未通过→ partial 或 invalid（未能通过 → invalid `attention_check_not_passed`；曾失败后通过 → partial `attention_check_retried`）。
  - `unstable_cost`：负切换 / 冲突代价或样本不足 → partial，不计算方向性代价。

### 7.2 会话级三档

- 由**所有必做任务**的有效性汇总：
  - **invalid（无效）**：无任何可用任务（全部无效），或没有行为数据且非自评-only，或流程完整性不可接受（如缺少理解 / 练习记录覆盖多数任务）。
  - **partial（部分有效）**：至少 1 个任务有效，但存在任一 invalid / partial 任务、protocol deviation（跳过休息 / 重做等）、仅自评、或关键过程限制。自评-only 报告 = partial（仅自评，无行为数据）。
  - **valid（有效）**：所有必做任务均 valid、未触发任何需降级的任务或会话标记、全部必做任务与自评完成后评估。
- 会话 Flags 汇总任务 Flags + 会话级状态（state gate / 跳过休息 / 注意检查等）——不拿状态污染替代数据有效性，但单列“基线资格”。
- 报告总览顶部必须显示：**有效性等级**、**状态污染 / 基线资格提醒**、**非诊断声明**。没有数据的任务 / 维度写“未测”，不填补。
- **基线资格（非临床）** `report.baseline`：仅当 standard、模式完整、有效性 valid、非状态闸门继续、无 protocol deviation、已填 postState、无 attentionCheck 失败 / 重做时为 `eligible=true`；否则不 eligible 并逐条列 reasons。quick 永远 exploratory 非基线。`eligible` 只是“可供个人同模式重测比较”，不等于临床基线。

## 8. 报告、趋势、导出

- **九节仍保留**：封面、总览、任务表现、微行为与操作风格、自评与生态、保护因素与优势、替代解释与不确定性、与医生沟通的一页摘要、技术附录；可选 AI 仍是附加节。
- **总览**：有效性三档 hero；能说 / 不能说；状态与后状态；**关键原始指标速览**（每任务主指标的 x/y、描述带、n/稳定性）；基线资格；重测趋势；**没有七维雷达、没有 0–100 行为分**。
- **任务表现**：每任务显示 validity badge 与 flags；**分母表**（Label | 分子/分母 | 比率 + Wilson 95% 区间 | 描述带 | 定义）；n、准确率、漏答、各错误率（各自分母）、RT 正确试次 n / 均值 / 中位 / SD / CV / 慢反应尾、分窗趋势（2 半或 3 段，带每段 n 门槛）、每 20 试次 bins（≥2 bin 才画）、错误后行为、任务特定指标；练习 accuracy、理解检查、注意力确认、时机 / ISI 元数据；无效任务只显示原始记录说明与 flags，不显示描述带。
- **描述带**：只在任务有效（valid）时给“演示性描述带”（如“较低 / 中等 / 较高（仅本模拟内部阈值，非常模）”）；partial 时标“不稳定/仅原始值”，invalid 时“不解释”。阈值集中写技术附录。禁止把描述带说成正常/异常、诊断或临床分数。
- **重测趋势**：同一档案 + **同模式** + 优先同时段（按开始小时分组显示，不改变主比较）；仅比较同版本 v3、可用的原始指标（SART Go 漏答率 / No-Go 虚报率、Flanker 正确率、无 Go/NoGo、等等 v3 同口径指标），并显示状态变化（睡眠、疲劳、咖啡因、服药、输入方式、有效性、基线资格、poststate努力）。不同模式 / 不同版本不比；v2 旧档案不进入 v3 趋势。无历史时明确“首次记录”。
- **导出**：HTML / PDF + JSON（完整原始试次、微行为、timing、协议、环境、报告）+ **CSV 原始数据**（逐正式试次字段 + micro + timing + denominators-related flags；每行带 appVersion、rulesVersion、exportedAt、sessionId、browser/device、inputMethod、refreshHz、timestamp）。JSON/CSV 均无 API Key。
- **可选 AI**：仍只发脱敏汇总（schemaVersion、mode、ageBand、validity status/flags、任务 validity + denominators/bands/raw summaries、microSummary by pointer type、selfReport numeric、ecology、strength labels、preState bands、constraints）。**不发 trials / 轨迹采样 / 自由文本 / 姓名 / 档案号 / 日期 / 准确性阈值结论以外的推断**。提示词要求替代解释与不确定性、禁止诊断 / 用药；后端严格 schema + 策略拦截；失败本地回退。保留 `constraints` 与 API config 安全。

## 9. Schema v3 变化摘要（详见 `docs/schema_v3.json`）

- `schemaVersion:3.0.0`，id `CM3-…`，新增 `protocol`、`taskOrder*`、`setupFlags`、`protocolDeviations`、`environment`、`postState`。
- `preState` 新增强制字段 `medication`、`inputMethod`；`postState` 四字段。
- `trial.timing`、`micro.pointerSamples / samplingIntervalMs`；`taskRecord` 新增 `practiceAttempts / practiceAccuracy / practiceGatePassed / ruleCheck / attentionChecks / taskState` 等；`plan` 继续用于进行中断点恢复。
- `validity.status` 改三档 `valid | partial | invalid`；flag severity `invalid | partial | info`；新增 `counts / usableTaskKeys / excludedTaskKeys / sessionFlags`。
- **移除 `dimensions` 和 AI payload 中的 dimension 相关字段**；`report` 必须包含 `validity / overall / baseline / tasks / micro / selfReport / postState / strengths / alternativeExplanations / clinicianQuestions / technical / trends`。
- `taskSummary` 必有 `denominators.rows`、`bands`；`denominatorRow` 含 numerator、denominator、definition、ci95、band；有 `rt.n`（仅正确 RT）与 `windows`、`bins`、`errors`、`fatigue`、`micro`、`taskSpecific`。
- `deidentifiedPayload` schemaVersion 3.0.0，无七维字段。

## 10. 分阶段实现与验证

| 阶段 | 内容 | 运行 / 回退 | 完成标志 |
|---|---|---|---|
| P0 | v2.0.0 源码归档；本方案；schema_v3 起草 | v2 zip 仍可运行；schema 校验通过 | 本文件 + schema v3 校验通过 |
| P1 | data.js 配置 / 试次计划 / quiz / modes / state 选项；指标库：分母、bands、Wilson CI、三档 validity、自适应 WM 指标、无维度报告 | 旧 legacy 未动 | 单元：试次数量、分母、样本标志、自适应、三档 validity |
| P2 | TaskBase：理解检查、练习门槛、注意力确认、短休息、顺序、计时 / ISI / 环境元数据；task 改动 | v2 归档可回退 | 单元 + 浏览器：协议记录、trials/timing、rest / quiz |
| P3 | app：强制状态表单、状态闸门、只做自评 / 短版 / 非基线、后状态、顺序与 rest、CSV 导出、state 污染 UI | 可在 overview/report 查看 | E2E：gate、三档、CSV、无七维、baseline |
| P4 | report.js 九节重构：三档有效性、分母表、描述带、原始指标、tiers、趋势、AI v3；文档 / server version / AI schema | AI 仍可降级 | E2E 报告断言 + PDF/HTML/JSON/CSV |
| P5 | unit / schema / E2E v3 全量，截图、示例 PDF/JSON、README、发布 zip；旧版归档 | v2 / v1 回退路径 | 全部通过并交付 |

### 验收对照（用户清单）

1. 各任务试次 / 分母清晰 → 配置表 + `denominatorRow.definition` + 报告分母表 + unit / E2E 断言。
2. SART / GoNoGo 不因少量 No-Go 给矛盾结论 → 60–100 试次、20–25% No-Go、三个率分开、≥70% No-Go FA 先怀疑规则未遵循并 invalid。
3. WM 自适应不天花板 → span 3–10 阶梯、18 试次、demo 不设 100 分、结果以 accuracy / span / threshold 呈现。
4. 睡眠 / 疲劳污染前置拦截与标记 → 必填状态、`sleep<5 || fatigue≥7` 闸门三选一、`baseline.eligible=false`、报告顶部警告；后状态必填。
5. 七维方向一致 / 矛盾分数消除 → **v3 完全移除七维合成**；原始指标 + 描述带 + 趋势，无 0–100 “冲动控制分”。
6. 原始试次可导出 → JSON + CSV（带版本 / 参数 / 浏览器 / 设备 / 时间戳 / micro / timing）；轨迹仍在 JSON。
7. 报告明确有效 / 部分有效 / 无效 → validity 三档、首页 / 总览 / 封面 / 历史徽章、任务 flags。
8. 最高原则（非临床、有效优先、唯一分母、本地优先） → LEGAL / 报告 / AI JSON / 技术附录与测试贯穿；可选 AI 失败 / 未启用均不影响本地报告。

### 计划中的明确非目标

- 不建立临床常模、不做诊断 / 筛查结论、不给药物建议；不声称内部阈值能代表“正常 / 异常”。
- 不做云账户、服务器存储、遥测回传、行为广告、社交；不要求停药。
- 不为“跑满全流程”而牺牲有效性：状态闸门可让用户改做短版或只做自评；宁可数据 partial / invalid 也不给强结论。

（实现若有细微差异，将以根 `README.md` 与 `docs/v3/README.md` 最终验收记录为准。）
