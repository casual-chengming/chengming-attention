#!/usr/bin/env node
/* 澄明 v3 单元测试：数据/计划、分母、有效性三档、自适应 WM、趋势、脱敏、报告结构。运行：
 *   $env:ELECTRON_RUN_AS_NODE='1'; & 'D:\APPlication\ds\DeepSeek Harness.exe' tests/v3_unit.cjs
 */
'use strict';
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
for (const f of ['data', 'metrics', 'report', 'demo']) require(path.join(ROOT, 'assets/js', f + '.js'));
const D = globalThis.ADHDV2.Data, M = globalThis.ADHDV2.Metrics, R = globalThis.ADHDV2.Report;
const demo = globalThis.ADHDV2.makeDemoSession();
const clone = function (x) { return JSON.parse(JSON.stringify(x)); };
let pass = 0; const fails = [], lines = [];
function test(name, fn) { try { fn(); pass += 1; lines.push('PASS ' + name); console.log('  PASS  ' + name); } catch (e) { fails.push({ name: name, error: String(e && e.stack || e) }); lines.push('FAIL ' + name + ' :: ' + (e && e.message || e)); console.log('  FAIL  ' + name + ' :: ' + (e && e.message || e)); } }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg || ('expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a))); }
function ok(v, msg) { assert.ok(v, msg || 'assertion failed'); }
function approx(a, b, eps) { ok(Math.abs(a - b) <= (eps || 1e-9), a + ' !~ ' + b); }
function rowsOf(rep, k) { return Object.fromEntries(rep.tasks[k].denominators.rows.map(function (r) { return [r.key, r]; })); }

test('版本与存储：3.0.0，v3 键独立，旧 v2 键保留不混用', function () {
  eq(D.VERSION, '3.0.0'); eq(M.VERSION, '3.0.0'); eq(D.PROTOCOL_VERSION, 'v3-validity-1');
  eq(D.STORAGE.active, 'adhd.v3.active'); eq(D.STORAGE.history, 'adhd.v3.history'); eq(D.V2_STORAGE.active, 'adhd.v2.active');
  ok(D.STORAGE.history !== D.V2_STORAGE.history);
});
test('七维合成 API 已移除：没有 computeDimensions、radarSvg、DIMENSION_META；报告没有雷达节点', function () {
  ok(!('computeDimensions' in M)); ok(!('DIMENSION_META' in D)); ok(!('radarSvg' in R)); ok(!('windowChart' in M));
  const html = R.renderArticle(demo); ok(!/rpt-radar|radarSvg|七维雷达/.test(html)); ok(html.indexOf('rpt-hero3') >= 0);
});
test('任务配置：扩样与比例满足 v3 规则', function () {
  const c = D.TASK_CONFIG;
  eq(c.simple_rt.standard.main, 40); ok(c.simple_rt.standard.main >= 30);
  eq(c.go_nogo.standard.main, 100); eq(c.go_nogo.standard.nogo, 24); ok(c.go_nogo.standard.main >= 80 && c.go_nogo.standard.nogo / c.go_nogo.standard.main >= 0.2 && c.go_nogo.standard.nogo / c.go_nogo.standard.main <= 0.25);
  eq(c.sart.standard.main, 80); eq(c.sart.standard.nogo, 20); eq(c.sart.quick.main, 60); eq(c.sart.quick.nogo, 15);
  eq(c.flanker.standard.main, 48); ok(c.flanker.standard.main >= 40); eq(c.visual_search.standard.main, 24); eq(c.visual_search.standard.present, 18); eq(c.visual_search.standard.absent, 6);
  eq(c.time_estimation.standard.targets.filter(function (x) { return x === 3000; }).length, 5); eq(c.time_estimation.standard.targets.filter(function (x) { return x === 6000; }).length, 5); eq(c.time_estimation.standard.targets.filter(function (x) { return x === 10000; }).length, 5);
  eq(c.working_memory.standard.main, 18); eq(c.working_memory.standard.adaptive.start, 3); eq(c.working_memory.standard.adaptive.stepUpAfter, 2); ok(c.working_memory.standard.adaptive.max >= 8);
  eq(c.task_switching.standard.main, 52); eq(c.task_switching.standard.warmup, 4); eq(c.task_switching.standard.scored, 48);
  for (const k of Object.keys(D.TASK_QUIZ)) { eq(D.TASK_QUIZ[k].length, 2, 'quiz ' + k); for (const q of D.TASK_QUIZ[k]) ok(q.answer >= 0 && q.answer < q.options.length); }
  eq(D.SELF_REPORT_SECTIONS.length, 6); eq(D.SELF_REPORT_SECTIONS[D.SELF_REPORT_SECTIONS.length - 1].key, 'poststate');
  eq(D.POST_STATE_FIELDS.length, 3); ok(D.GUESSING_OPTIONS.length >= 3);
});
test('计划计数与平衡：SART/GoNogo/Flanker/搜索/时间/切换', function () {
  for (const mode of ['quick', 'standard']) {
    const sart = D.makePlan('sart', mode, 123); eq(sart.length, D.TASK_CONFIG.sart[mode].main); eq(sart.filter(function (x) { return x.condition === 'nogo'; }).length, D.TASK_CONFIG.sart[mode].nogo);
  }
  const gng = D.makePlan('go_nogo', 'standard', 7); eq(gng.length, 100); eq(gng.filter(function (x) { return x.condition === 'nogo'; }).length, 24);
  const fl = D.makePlan('flanker', 'standard', 8); eq(fl.length, 48); eq(fl.filter(function (x) { return x.congruency === 'congruent'; }).length, 24); eq(fl.filter(function (x) { return x.congruency === 'incongruent'; }).length, 24);
  for (const p of fl) ok(p.direction === 'left' || p.direction === 'right');
  const vs = D.makePlan('visual_search', 'standard', 9); eq(vs.length, 24); eq(vs.filter(function (x) { return x.present; }).length, 18); eq(vs.filter(function (x) { return !x.present; }).length, 6); eq(vs.filter(function (x) { return x.setSize === 8; }).length, 12); eq(vs.filter(function (x) { return x.setSize === 16; }).length, 12);
  for (const p of vs) ok(p.present ? (p.targetCell !== null && p.layout[p.targetCell] === 'target') : !p.layout.includes('target'));
  const te = D.makePlan('time_estimation', 'standard', 10); eq(te.length, 15); for (const t of [3000, 6000, 10000]) eq(te.filter(function (x) { return x.targetMs === t; }).length, 5);
  const wm = D.makePlan('working_memory', 'standard', 11); eq(wm.length, 18); ok(wm.every(function (x) { return x.condition === 'adaptive' && !('span' in x); }));
  const ts = D.makePlan('task_switching', 'standard', 12); eq(ts.length, 52); eq(ts.filter(function (x) { return x.warmup; }).length, 4); const scored = ts.filter(function (x) { return !x.warmup; }); eq(scored.length, 48); eq(scored.filter(function (x) { return x.switch; }).length, 24); eq(scored.filter(function (x) { return !x.switch; }).length, 24);
  eq(D.makePlan('simple_rt', 'standard', 13).length, 40); eq(D.makePlan('delay_wait', 'standard', 14).length, 4);
});
test('分母：SART / GoNogo 的总误报率、NoGo 虚报率、Go 漏答率分母彼此不同', function () {
  const s = rowsOf(demo.report, 'sart'), g = rowsOf(demo.report, 'go_nogo');
  eq(s.accuracy.numerator + '/' + s.accuracy.denominator, '78/80'); eq(s.goOmissionRate.numerator + '/' + s.goOmissionRate.denominator, '1/60'); eq(s.nogoFalseAlarmRate.numerator + '/' + s.nogoFalseAlarmRate.denominator, '1/20'); eq(s.totalFalseAlarmRate.numerator + '/' + s.totalFalseAlarmRate.denominator, '1/80');
  eq(s.totalFalseAlarmRate.numerator, s.nogoFalseAlarmRate.numerator); ok(s.totalFalseAlarmRate.denominator === 80 && s.nogoFalseAlarmRate.denominator === 20 && s.goOmissionRate.denominator === 60);
  eq(g.goOmissionRate.numerator + '/' + g.goOmissionRate.denominator, '2/76'); eq(g.nogoFalseAlarmRate.numerator + '/' + g.nogoFalseAlarmRate.denominator, '1/24'); eq(g.totalFalseAlarmRate.numerator + '/' + g.totalFalseAlarmRate.denominator, '1/100');
  for (const r of demo.report.tasks.sart.denominators.rows.concat(demo.report.tasks.go_nogo.denominators.rows)) { ok(typeof r.definition === 'string' && r.definition.length > 0); ok(Array.isArray(r.ci95) && r.ci95.length === 2); }
});
test('三档有效性：demo 全有效、有描述带；部分有效无描述带；无效不进入解释', function () {
  eq(demo.report.validity.status, 'valid'); eq(demo.report.validity.counts.valid, 9); eq(demo.report.validity.counts.invalid, 0); eq(demo.report.overall.status, 'valid');
  ok(demo.report.tasks.sart.bands.length >= 2); ok(demo.report.tasks.flanker.bands.some(function (x) { return x.key === 'conflictCostMs'; }));
  const partialRec = clone(demo.tasks.sart); partialRec.ruleCheck.failures = 1; const p = M.summarizeTask('sart', partialRec, 'standard');
  eq(p.validity.status, 'partial'); ok(p.validity.flags.some(function (f) { return f.code === 'rule_check_retried'; })); eq(p.bands.length, 0);
  const bad = clone(demo.tasks.sart); bad.trials.forEach(function (t) { if (t.condition === 'nogo') { t.responded = true; t.correct = false; t.outcome = 'commission'; t.commissions = 1; t.rt = 450; t.omission = false; } });
  const inv = M.summarizeTask('sart', bad, 'standard'); eq(inv.validity.status, 'invalid'); const nf = inv.validity.flags.find(function (f) { return f.code === 'nogo_rule_misunderstanding'; }); ok(!!nf); ok(/未遵循规则|乱点|未理解/.test(nf.detail)); ok(!/持续注意差/.test(nf.detail.replace('不能直接解释为持续注意或抑制能力差', ''))); eq(inv.bands.length, 0);
  const fast = clone(demo.tasks.sart); let n = 0; fast.trials.forEach(function (t) { if (t.correct === true && t.responded === true && n < 22) { t.rt = 55; n += 1; } }); const fi = M.summarizeTask('sart', fast, 'standard'); ok(fi.validity.status === 'invalid' && fi.validity.flags.some(function (f) { return f.code === 'ultra_fast'; })); eq(fi.bands.length, 0);
  const tiny = clone(demo.tasks.sart); tiny.trials = tiny.trials.slice(0, 10); const ti = M.summarizeTask('sart', tiny, 'standard'); ok(ti.validity.status === 'invalid' && ti.validity.flags.some(function (f) { return f.code === 'insufficient_trials' || f.code === 'small_sample'; }));
});
test('流程有效性：练习门槛、理解检查、注意力确认、切屏都进入三档标志', function () {
  const a = clone(demo.tasks.go_nogo); a.practiceGatePassed = false; eq(M.summarizeTask('go_nogo', a, 'standard').validity.status, 'invalid');
  ok(M.summarizeTask('go_nogo', a, 'standard').validity.flags.some(function (f) { return f.code === 'training_incomplete'; }));
  const b = clone(demo.tasks.go_nogo); b.attentionChecks[0].passed = false; ok(M.summarizeTask('go_nogo', b, 'standard').validity.flags.some(function (f) { return f.code === 'attention_check_not_passed'; }));
  const c = clone(demo.tasks.go_nogo); c.context.tabSwitches = 5; ok(M.summarizeTask('go_nogo', c, 'standard').validity.flags.some(function (f) { return f.code === 'excessive_interruption'; }));
  const d = clone(demo.tasks.go_nogo); d.ruleCheck = { passed: true, attempts: 2, failures: 2, questionCount: 2 }; eq(M.summarizeTask('go_nogo', d, 'standard').validity.status, 'partial');
  eq(M.summarizeTask('go_nogo', clone(demo.tasks.go_nogo), 'standard').validity.status, 'valid');
});
test('自适应工作记忆：3 起、连续 2 对 +1、错/漏 −1；demo 非满分且非天花板', function () {
  const rec = demo.tasks.working_memory; const a = D.TASK_CONFIG.working_memory.standard.adaptive; let span = a.start, streak = 0; const seq = [];
  for (const t of rec.trials) {
    const s = t.extra.span; seq.push(s); eq(s, span, 'span 与阶梯规则不一致 @ trial ' + t.index);
    if (t.correct === true) { streak += 1; if (streak >= a.stepUpAfter) { span = Math.min(a.max, s + 1); streak = 0; } } else { span = Math.max(a.min, s - 1); streak = 0; }
  }
  ok(seq.indexOf(3) >= 0); ok(Math.max.apply(null, seq) >= 5 && Math.max.apply(null, seq) <= a.max); ok(Math.max.apply(null, seq) < a.max, 'demo 不应顶到上限');
  const sp = demo.report.tasks.working_memory.taskSpecific; ok(sp.thresholdSpanEstimate !== null && sp.thresholdSpanEstimate >= 3); ok(sp.bySpan.length >= 2); ok(demo.report.tasks.working_memory.accuracy < 1);
  eq(demo.report.tasks.working_memory.total, 18);
});
test('任务切换：4 个 warmup 原样保留但不计分；计分 48 = 24 切换 + 24 重复；候选数/不硬算代价', function () {
  const rec = demo.tasks.task_switching; eq(rec.trials.length, 52); const s = M.summarizeTask('task_switching', rec, 'standard'); eq(s.total, 48); eq(s.rawTotal, 52); eq(s.warmupExcluded, 4); eq(s.taskSpecific.switchCostStable, true); ok(s.taskSpecific.switchCount === 24 && s.taskSpecific.repeatCount === 24);
  // 把其中一个条件正确 RT 减到不足 8 个：代价应变为不稳定 null 并标记 partial
  const thin = clone(rec); let removed = 0; thin.trials.forEach(function (t) { if (!(t.extra && t.extra.warmup) && t.extra && t.extra.switchFlag && t.correct && removed < 17) { t.rt = null; t.correct = false; t.outcome = 'incorrect'; removed += 1; } }); const th = M.summarizeTask('task_switching', thin, 'standard'); const sp = th.taskSpecific; ok(sp.switchCostStable === false && sp.switchCostMs === null); ok(/不足|样本|负/.test(sp.switchCostReason || ''));
});
test('状态闸门/状态提示与基线资格：状态会降级为非基线', function () {
  const flags = M.stateFlagList({ sleepHours: 4, fatigue: 8, stress: 3, distraction: 2, caffeine: 1, environment: 'quiet', medication: 'stimulant', inputMethod: 'mouse' }, { effort: 2, motivation: 2, distraction: 8, guessing: 'often' });
  for (const code of ['state_sleep_fatigue', 'medication_reported', 'post_effort_or_distraction', 'post_guessing']) ok(flags.some(function (f) { return f.code === code; }), code);
  eq(demo.report.baseline.eligible, true);
  const gate = clone(demo); gate.setupFlags.exploratoryOnly = true; gate.report = null; const r1 = M.buildReport(gate, []); eq(r1.baseline.eligible, false); ok(r1.baseline.reasons.some(function (x) { return x.indexOf('探索') >= 0 || x.indexOf('短版') >= 0; }));
  const rest = clone(demo); rest.protocolDeviations = [{ code: 'skipped_rest', at: new Date().toISOString(), task: 'sart' }]; rest.report = null; const r2 = M.buildReport(rest, []); eq(r2.baseline.eligible, false); eq(r2.validity.status, 'partial'); ok(r2.validity.flags.some(function (f) { return f.code === 'skipped_rest'; }));
  eq(M.postStateValid({ effort: 7, motivation: 7, distraction: 4, guessing: 'none' }), true); eq(M.postStateValid({ effort: 7 }), false);
});
test('仅自评档案：部分有效，无任务卡，不伪造行为数据', function () {
  const s = clone(demo); s.setupFlags.selfReportOnly = true; s.setupFlags.stateGateTriggered = true; s.setupFlags.stateGateChoice = 'selfonly'; s.setupFlags.stateGateReason = '睡眠约 4 小时（<5 小时）'; s.taskOrder = []; s.actualTaskOrder = []; s.tasks = {}; s.report = null;
  const rep = M.buildReport(s, []); eq(rep.tasks && Object.keys(rep.tasks).length, 0); eq(rep.validity.status, 'partial'); eq(rep.overall.status, 'partial'); eq(rep.baseline.eligible, false); ok(rep.validity.flags.some(function (f) { return f.code === 'self_report_only'; })); ok(rep.validity.note.indexOf('仅自评') >= 0); const html = R.renderArticle(s); ok(html.indexOf('仅自评') >= 0); ok(html.indexOf('rpt-task-card') === -1);
});
test('无效任务从可用键、总体解释和趋势中排除（只保留原始记录）', function () {
  const s = clone(demo); s.id = 'CM3-UNIT-INVALID'; s.report = null; const bad = clone(demo.tasks.sart); bad.trials.forEach(function (t) { if (t.condition === 'nogo') { t.responded = true; t.correct = false; t.outcome = 'commission'; t.commissions = 1; t.rt = 450; t.omission = false; } }); s.tasks.sart = bad; const rep = M.buildReport(s, []);
  eq(rep.tasks.sart.validity.status, 'invalid'); ok(rep.validity.excludedTaskKeys.indexOf('sart') >= 0); ok(rep.validity.usableTaskKeys.indexOf('sart') === -1); eq(rep.validity.status, 'partial'); eq(rep.tasks.sart.bands.length, 0); ok(rep.overall.cannotSay.some(function (x) { return x.indexOf('无效') >= 0; })); ok(typeof rep.trends.attempts.find(function (a) { return a.isCurrent; }).metrics.sartNogoFalseAlarmRate !== 'number');
});
test('重测趋势：只用同档案 + 同模式；当前行指标不再为空；v2 / 不同模式不进入', function () {
  eq(demo.report.trends.attempts.length, 1); ok(demo.report.trends.attempts[0].metrics.simpleRtMedian > 0);
  const cur = clone(demo); cur.id = 'CM3-UNIT-TREND2'; cur.createdAt = demo.createdAt; cur.completedAt = demo.completedAt; cur.report = null;
  const other = clone(demo); other.id = 'CM3-UNIT-OTHER-MODE'; other.mode = 'quick'; other.report = clone(demo.report);
  const rep = M.buildReport(cur, [demo, other]); const tr = rep.trends;
  eq(tr.attempts.length, 2); ok(tr.attempts.some(function (a) { return a.id === 'CM3-UNIT-TREND2' && a.isCurrent; })); ok(tr.attempts.some(function (a) { return a.id === demo.id; })); ok(!tr.attempts.some(function (a) { return a.id === 'CM3-UNIT-OTHER-MODE'; }));
  ok(tr.attempts.filter(function (a) { return a.isCurrent; })[0].metrics.simpleRtMedian > 0); ok(tr.attempts.filter(function (a) { return a.id === demo.id; })[0].metrics.simpleRtMedian > 0);
  eq(tr.previousCount, 1); eq(tr.comparableModes, 1); ok(tr.currentTimeBand && tr.attempts.every(function (a) { return a.timeBand; }));
});
test('脱敏载荷：没有七维、姓名、自由文本、逐试次、seed；只给汇总指标且约束存在', function () {
  const p = M.buildDeidentifiedPayload(demo, demo.report); ok(p.schemaVersion === '3.0.0'); ok(!('dimensions' in p)); eq(p.mode, 'standard'); ok(p.tasks && p.tasks.sart && !p.tasks.sart.trials); ok('denominators' in p.tasks.sart); ok(p.tasks.sart.denominators.rows.every(function (r) { return r.definition && typeof r.rate === 'number' || r.rate === null; }));
  const j = JSON.stringify(p); for (const bad of ['"name"', '"profile"', '"trials"', '"samples"', '"seed"', 'E2E隐私', '林知夏', '例子']) ok(j.indexOf(bad) === -1, bad);
  ok(Array.isArray(p.constraints) && p.constraints.length >= 4); ok('postState' in p.selfReport); ok(p.microSummary.aggregate && p.microSummary.byPointerType); ok(!('dimensionScores' in p));
});
test('报告：01–09 九个编号节 + 可选 AI；无雷达 / dimensions；生成 HTML 无 undefined', function () {
  const html = R.renderArticle(demo); eq((html.match(/report-section__no/g) || []).length === undefined ? 0 : 0, 0);
  eq((html.match(/class="report-section__no"/g) || []).length, 9); for (const s of ['01', '02', '03', '04', '05', '06', '07', '08', '09']) ok(html.indexOf('>' + s + '<') >= 0);
  for (const needle of ['Go 漏答率', 'No-Go 虚报率', '总误报率（全部试次）', '唯一口径表', '测试前状态、努力与测试后状态', '按输入方式分开', '重测趋势', '与医生沟通的一页摘要', '技术附录', 'SIMULATION']) ok(html.indexOf(needle) >= 0, needle);
  ok(html.indexOf('undefined') === -1); ok(html.indexOf('[object Object]') === -1); ok(html.indexOf('rpt-radar') === -1);
});
test('报告自动解释随有效性/状态：无效任务不产生方向带；有效 demo 有可说的和不能说的', function () {
  eq(demo.report.overall.canSay.length >= 1, true); ok(demo.report.overall.cannotSay.some(function (x) { return x.indexOf('不能') >= 0; }));
  const alt = demo.report.alternativeExplanations; ok(alt.length >= 5); ok(alt.some(function (a) { return /睡眠|疲劳/.test(a.label); })); ok(alt.some(function (a) { return /输入|设备/.test(a.label); })); ok(alt.some(function (a) { return /努力|分心|猜题/.test(a.label); }));
  ok(demo.report.technical && Array.isArray(demo.report.technical.taskCriteria) && demo.report.technical.taskCriteria.length > 0); ok(!('dimensionRules' in (demo.report.technical || {})));
});
test('核心演示与返回 JSON 可重复构建（无随机时间依赖造成失败）', function () {
  const a = globalThis.ADHDV2.makeDemoSession(); const b = globalThis.ADHDV2.makeDemoSession(); eq(a.tasks.sart.trials.length, b.tasks.sart.trials.length); eq(a.report.validity.status, 'valid'); eq(a.report.tasks.working_memory.taskSpecific.thresholdSpanEstimate, b.report.tasks.working_memory.taskSpecific.thresholdSpanEstimate); eq(a.tasks.working_memory.trials.map(function (t) { return t.extra.span; }).join(','), b.tasks.working_memory.trials.map(function (t) { return t.extra.span; }).join(','));
});
test('报告《先对你说几句》：本地规则渲染、位置在不编号页、四种路径与高疲劳提示', function () {
  function rendered(session) { session.report = null; const rep = M.buildReport(session, []); const html = R.renderArticle(session); return { rep: rep, html: html, support: (html.match(/<section class="report-section rpt-support"[\s\S]*?<\/section>/) || [''])[0] }; }
  const valid = rendered(clone(demo));
  eq(valid.rep.validity.status, 'valid'); ok(valid.html.indexOf('rpt-support') > valid.html.indexOf('class="rpt-cover"') && valid.html.indexOf('rpt-support') < valid.html.indexOf('report-section rpt-overview')); eq((valid.html.match(/class="report-section__no"/g) || []).length, 9);
  for (const needle of ['先对你说几句', '你不是一道需要被评分的题。', '数字不定义你', '困难不妨碍你有力量', '求助不是认输', '优势不是安慰分，不用来抵消困难', '把这份记录变成下一步', '什么时候值得找专业帮助', '你不需要先拿到一个诊断，才配得到帮助；也不需要等到“足够严重”才去求助。', '120 / 110', '12356', '不能替代危机干预', '合上页面', '只带自评去求助', '自信不是来自一个标签，而是来自你越来越清楚：什么条件让你更容易投入，什么时候该休息，什么时候该开口求助。']) ok(valid.html.indexOf(needle) >= 0, 'valid support missing: ' + needle);
  ok(valid.support.indexOf('这个环境、这台设备') >= 0 && valid.support.indexOf('不是全部的你') >= 0 && valid.support.indexOf('这次流程有限制') === -1); ok(valid.html.indexOf('tel:') === -1);
  const p = clone(demo); p.tasks.flanker.ruleCheck.failures = 1; const partial = rendered(p); eq(partial.rep.validity.status, 'partial'); ok(partial.support.indexOf('部分有效') >= 0 && partial.support.indexOf('这次流程有限制，不能作为关于你的定论') >= 0);
  const iv = clone(demo); Object.keys(iv.tasks).forEach(function (k) { iv.tasks[k].practiceGatePassed = false; }); const invalid = rendered(iv); eq(invalid.rep.validity.status, 'invalid'); ok(invalid.support.indexOf('「无效」') >= 0 && invalid.support.indexOf('这次流程有限制，不能作为关于你的定论') >= 0);
  const so = clone(demo); so.setupFlags.selfReportOnly = true; so.taskOrder = []; so.actualTaskOrder = []; so.tasks = {}; const selfOnly = rendered(so); eq(selfOnly.rep.validity.status, 'partial'); ok(selfOnly.support.indexOf('只有自评') >= 0 && selfOnly.support.indexOf('没有行为任务数据') >= 0 && selfOnly.html.indexOf('rpt-task-card') === -1);
  const tired = clone(demo); tired.preState.sleepHours = 4; tired.preState.fatigue = 8; const tr = rendered(tired); ok(tr.support.indexOf('先照顾今天的身体，比从这份数据里多得出一个结论更重要') >= 0);
  ok(valid.support.indexOf('先照顾今天的身体') === -1);
});
test('主观状态：五档文字 / 0-2-5-8-10 内部映射 / 旧数值近似档位 / 高状态阈值不变', function () {
  eq(D.STATE_SCALE_VALUES, [0, 2, 5, 8, 10]);
  eq(D.PRE_STATE_SCALES.fatigue.options, ['精神充足', '有点累', '明显疲劳', '很疲惫', '几乎撑不住']);
  eq(D.PRE_STATE_SCALES.stress.options, ['很轻松', '有一点压力', '压力不小', '压力很大', '快扛不住了']);
  eq(D.PRE_STATE_SCALES.distraction.options, ['很容易专注', '偶尔走神', '有些分心', '经常分心', '几乎没法专注']);
  eq(D.PRE_STATE_SCALES.fatigue.label, '现在有多累？'); eq(D.PRE_STATE_SCALES.stress.label, '最近一周压力有多大？'); eq(D.PRE_STATE_SCALES.distraction.label, '开始前此刻有多容易分心？');
  ok(D.PRE_STATE_SCALES.fatigue.hint.indexOf('凭第一感觉选最接近的，不用精确打分') >= 0);
  eq(D.POST_STATE_SCALES.effort.options, ['几乎没有投入', '投入较少', '一般', '比较投入', '非常投入']);
  eq(D.POST_STATE_SCALES.motivation.options, ['完全没动力', '动力较少', '一般', '比较有动力', '非常有动力']);
  eq(D.POST_STATE_SCALES.distraction.options, ['很容易专注', '偶尔走神', '有些分心', '经常分心', '几乎没法专注']);
  const idx = [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4];
  for (let v = 0; v <= 10; v++) eq(D.stateScaleIndex(v), idx[v], 'index ' + v);
  eq(D.stateScaleLabel('pre', 'fatigue', 4), '明显疲劳'); eq(D.stateScaleLabel('pre', 'fatigue', 7), '很疲惫'); eq(D.stateScaleLabel('pre', 'fatigue', 9), '几乎撑不住');
  eq(D.stateScaleLabel('pre', 'stress', 4), '压力不小'); eq(D.stateScaleLabel('pre', 'distraction', 3), '偶尔走神');
  eq(D.stateScaleLabel('post', 'effort', 7), '比较投入'); eq(D.stateScaleLabel('post', 'motivation', 7), '比较有动力'); eq(D.stateScaleLabel('post', 'distraction', 4), '有些分心');
  eq(D.stateScaleLabel('pre', 'fatigue', ''), '—');
  const pre = { sleepHours: 7, fatigue: 5, stress: 5, distraction: 5, environment: 'quiet', medication: 'none', inputMethod: 'mouse' };
  const post = { effort: 5, motivation: 5, distraction: 5, guessing: 'none' };
  for (const code of ['state_sleep_fatigue', 'state_high_stress_or_distraction', 'post_effort_or_distraction']) ok(!M.stateFlagList(pre, post).some(function (f) { return f.code === code; }), '第 3 档值 5 不应触发 ' + code);
  ok(M.stateFlagList(Object.assign({}, pre, { fatigue: 8 }), post).some(function (f) { return f.code === 'state_sleep_fatigue'; }), '第 4 档值 8 触发疲劳提示');
  ok(M.stateFlagList(Object.assign({}, pre, { stress: 8 }), post).some(function (f) { return f.code === 'state_high_stress_or_distraction'; }), '第 4 档值 8 触发压力提示');
  ok(M.stateFlagList(Object.assign({}, pre, { distraction: 8 }), post).some(function (f) { return f.code === 'state_high_stress_or_distraction'; }), '第 4 档值 8 触发分心提示');
  ok(M.stateFlagList(pre, Object.assign({}, post, { distraction: 8 })).some(function (f) { return f.code === 'post_effort_or_distraction'; }), '测试后第 4 档值 8 触发分心提示');
  ok(M.stateFlagList(pre, Object.assign({}, post, { effort: 2 })).some(function (f) { return f.code === 'post_effort_or_distraction'; }), '测试后低努力（值 2）触发提示');
  const highText = M.stateFlagList(Object.assign({}, pre, { fatigue: 8, stress: 8, distraction: 8 }), { effort: 2, motivation: 2, distraction: 8, guessing: 'none' }).map(function (f) { return f.detail; }).join(' ');
  for (const label of ['很疲惫', '压力很大', '经常分心', '投入较少']) ok(highText.indexOf(label) >= 0, '状态提示使用文字档位：' + label);
  for (const bad of ['/10', '0–10', '0–100']) ok(highText.indexOf(bad) === -1, '状态提示不含 ' + bad);
  const html = R.renderArticle(demo); const visible = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const bad of ['/10', '0–10', '0–100', '疲劳≥7']) ok(visible.indexOf(bad) === -1, 'demo 报告可见文字不含 ' + bad);
  for (const label of ['明显疲劳', '压力不小', '偶尔走神', '比较投入', '比较有动力', '有些分心']) ok(visible.indexOf(label) >= 0, 'demo 报告状态面板使用文字档位：' + label);
});

const summary = { version: D.VERSION, checks: pass, failed: fails.length, failures: fails };
fs.writeFileSync(path.join(ROOT, 'tests', 'v3-unit-last.log'), lines.join('\n') + '\n\n' + JSON.stringify(summary, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(ROOT, 'tests', 'v3-unit-result.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log('\nRESULT: ' + pass + ' passed, ' + fails.length + ' failed');
if (fails.length) { console.error(JSON.stringify(fails, null, 2)); process.exit(1); }
