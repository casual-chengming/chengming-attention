# 澄明 v3.0.1 · 发布前验收记录（2027-01-01）

> 本轮在 `77c87c0` 之后修订，保留应用版本、任务参数、统计规则、测量协议和数据结构。已有 `v3.0.1` 标签不包含本轮改动。尚未发布到外部平台。

## 1. 最终测试结果

| 检查 | 结果 | 证据 |
|---|---|---|
| v3 单元（Node / Electron as Node） | **22 passed, 0 failed** | `tests/v3-unit-result.json`、`tests/v3-unit-last.log` |
| schema / server / AI 策略 | **16 checks, 0 errors** | `docs/v3/v3-schema-result.json` |
| 真实 Edge headless + CDP E2E | **569 checks passed**（425.9 秒，含本机两项旧版归档检查） | `docs/v3/v3-e2e-result.json`、`tests/v3-e2e-last.log` |
| 发布安全检查 | **158 release checks passed** | `docs/release/v3-release-check-result.json` |
| Toy / GitHub Pages 静态构建 | **120 toy/static checks passed** | `docs/release/v3-toy-check-result.json` |
| demo 重建 | `demo-report.html` / `demo-report.pdf` / `demo-data-export.json` / `demo-trials.csv` | `docs/v3/`；PDF 20 页，第一页摘要独占 A4 第 2 页，第 3 页起为 01 总览 |

在只含公开源码的副本中，Edge 流程通过 567 项（424.9 秒），Toy 与 Pages 通过 120 项。公开副本不带 `legacy/`，因此跳过两项本机旧版访问检查。上述手机尺寸与触摸操作由浏览器模拟。

本地复测使用以下命令。

```powershell
python -m pip install -r tests/requirements.txt
node tests/v3_unit.cjs
python -X utf8 tests/v3_schema_check.py
python -X utf8 tests/v3_e2e.py
python -X utf8 tests/v3_release_check.py
python -X utf8 scripts/build_static.py
python -X utf8 tests/v3_toy_check.py
```

E2E 环境为真实 Edge headless + CDP；AI 为本地 mock OpenAI-compatible 上游；自动指针 / 键盘事件是测试机器人，不代表真实用户或真实模型。

## 2. P0 / P1 验收对照

| 要求 | 实现 / 验收事实 | 测试证据 |
|---|---|---|
| P0-1 最终第一页《要不要去看医生？》 | `report.js` `supportAdvice()` 的 A / B / C 判定与 `selfReport.selfConcern` 复用逻辑不变。眉题只留「先看这一页」；开头一句「我的建议：…」+ 1–2 句理由 + 一条小字「这是求助建议，不是诊断；主要依据你的自评和生活影响，不由任务分数决定。」；下面仅三段：这次记录（有效性 + 一句解释 + 睡眠 / 疲劳 / 压力 / 分心四项）、能说 / 不能说、接下来可以做什么。三张支持卡、三件小事编号与重复安全声明已删除；结尾只留「你不是一道需要被评分的题。」。安全信息为两段：120 / 110 / 最近急诊、12356 不替代危机干预；12–17 岁陪同仅在未成年记录显示。01–09 只留 02、08 两句不同句式引导。 | unit A/B/C 与新三档文案、每档仅一条免责声明、A/B/C 中文字数 450–486、未成年陪同 / 成年不显示、no cards；E2E 390×844 首屏看到标题 / 建议 / 一句依据、整页 ≤ 约两屏、正文 Han 数、doc/copy 的旧文案负断言；demo / PDF 第一页独占 A4 页 2。 |
| P0-2 生态日志五档文字 | `data.js` `ECOLOGY_SCALES` 与 `ecologyScaleIndex` / `ecologyLabel`；8 项用 `question` + 估算 `hint`；`app.js renderSREcology()` 输出文字单选卡片，不再显示数字框；保存内部数字：lateNights/exerciseDays `0/1/3/5/7`，次数类 `0/1/4/7/10`，sleepVariabilityHours `0.5/1.5/2.5/3.5/5`。报告 04 显示文字档位；旧值按区间标签显示（例如 lateNights=4 →「3–4 天」）。 | unit 五档 values / labels、旧值映射、HTML 无裸数字；E2E 每项 5 个 radio、≥44px 可点、文字问题 / 总提示 / 保存数字。 |
| P0-3 计时并集与超时 | `telemetry.js TaskBase` 增加单调前台 `activeMs`、隐藏 / 失焦 `awayMs` 并集（重叠只算一次，旧 `+=` 重复修复）、`spanMs`、`pausedMs`；`getDraft` 写入 `context`；`metrics.js taskTimingOf()`、`buildTimingSummary()`、`evaluateTaskValidity()`、`buildReport()` 接入；非法计时 → `timing_inconsistent` / invalid，展示值保证 away ≤ span；任务 active >15 分钟 / 会话 active >120 分钟 → 周期检查中止，`earlyStop` `task_time_limit` / `session_time_limit`，invalid；报告改用有效作答时长并显示三项，长跨度注明可能含暂停 / 隔夜；旧记录无字段时按旧版显示。 | unit 计时自洽、非法 → invalid、away≤span、limits 常量；E2E hidden+blur 重叠约 1002 ms 只计一次、离开期间 active 不增加、隔夜续做 span 约 24h 而 active 不膨胀、任务 active 限制 1.2s 触发 `task_time_limit` / invalid。 |
| P0-4 SART 防呆 | `tasks.js SartTask`：J 键 + 专用「点」按钮，空格仅提示且不构成反应、舞台点击不响应；Go / No-Go 原样；两个 intro 都有并排规则对照卡；SART 理解检查改成 3 与其他数字的具体操作。练习至少 8/10 正确、2 个 No-Go 至少正确停住 1 次、连续 4 次正确且其中含正确停住；最多重练 3 次（共 4 次尝试），否则只能结束（`practice_gate_failed` / invalid，正式 0 次）。正式连续 3 次 No-Go 机会误点、前 20 试次 No-Go 误点 ≥4 且 Go 正确率 ≥70%、连续 10 次无正确反应或乱点、任务超时 → 保留已跑试次并尽早停止，`nogo_rule_misunderstanding` / invalid，写明可能是规则记反或未按规则，不是持续注意差的结论。 | E2E：空格探测（反馈出现、无反应写入）；J / 按钮均有效且练习和正式都用到两种；正式误点机器人 12 试次即早停并 invalid / 带 flag；4 次练习都失败后正式 0 次，不能进入正式。unit 校验 TASK_QUIZ 新题；release / schema 同步。 |
| P0-5 描述方向 | `metrics.js errorBand()` 增加 0–1 率守卫；`makeBands` 的错误率方向「越低越好」、正确率「越高越好」、RT 只描述；`No-Go 7/24 = 0.292 → 偏高（先核实规则理解）`；报告 overview 与任务表旁可见「描述带均为演示性规则，非常模、非临床切点」；RT 中位数只作本次描述。 | unit 精确断言 No-Go 7/24 的 band / value；错误率 29.2（误传百分数）被 `errorBand` 拒绝（null）；unit / E2E 可见声明。 |
| P0-6 默认化名 / 去个人化 / 导出隐私 | 称呼字段标签「化名（请不要填真实姓名）」，默认 `探索者`，可改；overview / report cover / history 不再显示档案编号或内部 ID（历史仍存 id 用于打开记录）；报告 / HTML / PDF / JSON / CSV 不写可读档案号；导出文件名用日期 + 随机短码；JSON `exportableRecord` 删除 `id` / `profileKey` / 趋势 attempts id；CSV 删 `sessionId` 列。四个导出 / 打印入口都必须先弹 `exportConfirm` 隐私确认：复选框默认未勾选、确认按钮默认 disabled；弹窗说明化名、年龄、自评、自由文本、原始试次 / 操作轨迹、设备信息并要求检查真实姓名或不想分享的细节；取消不产生下载 / 打印。 | unit 检查默认字段与支持页；E2E 对 JSON / CSV / 离线 HTML / 打印逐个确认隐私弹窗、未勾选禁用、确认前无新下载、取消不打印、确认后打印；JSON / CSV / HTML 不含 `CM3-` /「档案编号」/ 本机路径；文件名不带化名；CSV 无 sessionId；旧的 localStorage 记录仍可查看。 |
| P1 小样本与边界解释 | `summarizeTask` 为 time_estimation / delay_wait 设 `sampleCaution = 样本小，仅作描述，不用于稳定趋势`，fatigue 斜率 / accuracyChange 强制 null；micro decline 排除这两个任务；`task_switching` 负代价 / 小样本 null + 不稳定 / 噪声、报告补「切换 vs 重复条件正确率只描述本次，不能推断稳定能力差异」；Flanker 后段变化补练习效应、策略变化（速度—准确率权衡）或疲劳的混合解释。 | unit 断言小样本提示 / 无斜率 / 无「前后段波动」标签 / 切换边界句 / Flanker 混合解释；E2E 与 demo 保持有效任务。 |
| 版本和旧记录 | `VERSION 3.0.1`、`PROTOCOL_VERSION v3-validity-3.0.1`、`RULES_VERSION local-rules-3.0.1` 同步到 data / metrics / server / schema / 报告 / 导出。旧 v3.0.0 历史原样显示并标「旧记录 · 不进入 v3.0.1 趋势」，不自动迁移；v3.0.1 趋势只含同 schemaVersion。 | unit 版本与 schema const；E2E 旧 localStorage 数值映射测试保留；release check 158；demo `demo-data-export.json` 去 id / profileKey / 趋势 id 后仍过 schema。 |

## 3. 构建、证据与生成物

- 静态构建：`site/` 13 文件、`build/toy/` 12 文件；字节数与 SHA-256 以 `RELEASE_MANIFEST.json` 的最终 record 为准。
- v3.0.1 新生成物：`docs/v3/demo-report.html`（第一页 `data-advice-tier`）、`demo-report.pdf`（20 页；第一页摘要恰好一页）、`demo-data-export.json`（无内部 ID）、`demo-trials.csv`（去 sessionId，381 数据行）；`docs/v3/screenshots/11-report-support.png` 与 `06-report*`、`15-legacy-scale-report.png` 等由 E2E 实际 Edge 流程重建。
- 本地 zip / SHA / 测试计数 / 版本绑定：`docs/release/RELEASE_MANIFEST.json` 为**最终证据源**（由 `scripts/package_release.py` 生成，需最后重新运行，确认 zip 中不包含旧 manifest / `.env` / legacy / dist / build / site）。
- 报告第一页宣传截图：`docs/v3/screenshots/demo-report-first-page-desktop.png` / `demo-report-first-page-mobile.png`（demo / 非真实用户标注）；PDF 示例：`docs/v3/demo-report.pdf`；离线 HTML：`docs/v3/demo-report.html`。E2E 截图 `11-report-support.png` 仅作测试证据。

## 4. 界面与报告

- 仅自评的 A、C 两条路径均明确说明没有行为任务。部分有效且有任务时保留原解释。仅自评记录不作为行为基线。
- **报告第一页**：约 486 个汉字（A 档 demo，unit 另测 B/C 450–486）；首屏三要素；A4 独占一页；去三张卡与编号。`docs/v3/demo-report.pdf` 实测 20 页，页 2 为完整第一页，页 3 从 01 总览开始。
- **封面**：主标题「注意力与执行功能自我观察报告」；「记录日期」；品牌副题「注意力与执行功能 · 自我观察」；删除英文大写眉题、参数自介与 SIMULATION 水印 / 印章；一句小字免责声明。
- **首页**：hero 副文案改为产品 + 边界；「为什么做这个」替换三张同构「三个约定」卡；CTA 下方一行边界条；去重不卖课卖药 / 无广告 / 免费开源；移除 hero 右侧浮签、印章与版本号并把版本号留在页脚；首页与全站英文大写 eyebrow 清理（01–09 引导只留 02、08）。
- **宣传截图**：`docs/v3/screenshots/demo-report-first-page-desktop.png`（1440×1000）与 `demo-report-first-page-mobile.png`（390×844）由内置 demo 报告（`docs/v3/demo-report.html`）重拍，画面带「示例报告 · 内置演示数据，非真实用户」标注；LAUNCH_PLAYBOOK 引用已换新截图与《要不要去看医生？》第一页分镜。E2E 的 `11-report-support.png` 等测试截图仍保留，但不作宣传图。
- **测试竞态**：`Page.reload` 全部经 `reload_document()` 等待新文档 `__V3_E2E_DOC_ID__` 变化 + complete + `__V3_E2E__` 就绪；不放旧上下文的 `view === 'overview'` 过关。
- 手机自评优先显示问题和选项，390 × 844 的摘要首屏能读到标题、建议和依据。本轮短版验收样本的摘要高度为 1038 px。
- 示例 PDF 共 20 页 A4。第 2 页为建议，第 3 页开始总览，第 14 页的操作统计标题与数值同页，第 18 页为医生摘要，第 19 页另起技术附录。不同记录的实际页数会变化。
- 弹窗测试包括 360 × 540 下的边界、Tab / Shift+Tab 循环、Esc 取消与焦点归还。自评长按数字键不会重复填写下一题。
- 隔离浏览器中模拟保存配额耗尽、历史清除失败和异常记录。写入失败时保留已有历史并提示导出。仅最近 12 份记录进入正常持久化快照。
- 通过模拟延迟响应验证切换报告不会沿用之前的 AI 同意、临时输入或请求结果。真实模型与平台服务未参与验收。
- 跑测试不依赖个人软件路径。Node.js 通过 PATH 查找，亦可用 `NODE` 指定。发布检查覆盖 README 入口、示例文件和打包排除项。

## 5. 本地验收范围之外

- 未执行 `git push`、未创建 GitHub 仓库 / Release、未启用 Pages、未进行 B 站 Toy 提交或上线。
- 还没有仓库地址。README 仅链接到已有文件和本机入口，发布手册保留可由脚本替换的模板。
- 未运行官方 B 站 Toy 审核 / `toy_doctor.py`（仓库不存在该脚本）；仅做本地真实 Edge Toy / Pages 手机与 iframe 近似检查。
- 真实临床咨询 / 就医流程不是本工具的验证对象；报告建议是非诊断的自我观察与沟通材料。
