#!/usr/bin/env node
'use strict';
/* 生成 docs/v3 的演示文档产物：离线报告 HTML、原始试次 CSV、JSON 数据快照。 */
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); const DOCS = path.join(ROOT, 'docs', 'v3'); fs.mkdirSync(DOCS, { recursive: true });
for (const f of ['data', 'metrics', 'report', 'demo']) require(path.join(ROOT, 'assets/js', f + '.js'));
const D = globalThis.ADHDV2.Data, M = globalThis.ADHDV2.Metrics, R = globalThis.ADHDV2.Report;
const demo = globalThis.ADHDV2.makeDemoSession();
const reportHtml = R.renderArticle(demo);
const css = fs.readFileSync(path.join(ROOT, 'assets/styles.css'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'assets/v2.css'), 'utf8');
const html = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>澄明 v3.0.1 示例报告 · 演示数据</title><style>' + css + '\nbody{background:#f3f0e8;margin:0;padding:26px 0 44px}.offline-report{display:block}.offline-report .report-paper{max-width:1180px;margin:0 auto}@media print{body{background:#fff!important;padding:0!important}.offline-report .report-paper{max-width:none!important;margin:0!important}}</style></head><body class="offline-report"><div class="report-page"><div class="container">' + reportHtml + '</div></div></body></html>';
fs.writeFileSync(path.join(DOCS, 'demo-report.html'), html, 'utf8');
function esc(v) { if (v === null || v === undefined) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
const header = ['appVersion','rulesVersion','protocolVersion','exportedAt','mode','profileName','profileAge','userAgent','language','timezone','inputMethod','refreshHz','screenWidth','screenHeight','dpr','preSleepHours','preFatigue','preCaffeine','preStress','preDistraction','preEnvironment','preMedication','postEffort','postMotivation','postDistraction','postGuessing','taskKey','taskLabel','taskValidity','trialIndex','condition','correct','outcome','responded','rt','omission','commissions','afterSwitch','warmup','earlyClicks','earlyClicksWithin300ms','pointerType','pathLength','straightDistance','pathRatio','meanSpeed','maxSpeed','stops','targetEntries','targetExits','hoverMs','preClickPauseMs','pressMs','taps','extraTaps','doubleClicks','keyboardResponded','pointerSamples','samplingIntervalMs','isiPlannedMs','isiActualMs','stimulusDurationMs','responseWindowMs','trialDurationMs','trialStartedAtPerfMs','extraJson','timingJson'];
const env = demo.environment, pre = demo.preState, post = demo.postState; const rows = [header.join(',')]; const exportedAt = new Date().toISOString();
for (const key of demo.taskOrder) { const tr = demo.tasks[key]; const summary = demo.report.tasks[key];
  for (const t of tr.trials) { const m = t.micro || {}, tm = t.timing || {}, e = t.extra || {};
    const meta = [demo.schemaVersion, demo.report.rulesVersion, demo.report.protocolVersion, exportedAt, demo.mode, demo.profile.name, demo.profile.age, env.userAgent, env.language, env.timezone, pre.inputMethod || '', env.refreshHz, env.screen.width, env.screen.height, env.screen.dpr, pre.sleepHours, pre.fatigue, pre.caffeine, pre.stress, pre.distraction, pre.environment, pre.medication, post.effort, post.motivation, post.distraction, post.guessing];
    rows.push(meta.concat([key, summary.label, summary.validity.status, t.index, t.condition, t.correct === true, t.outcome, t.responded === true, t.rt === null ? '' : t.rt, t.omission === true, t.commissions, t.afterSwitch === true, !!(e.warmup === true), e.earlyClicks || 0, e.earlyClicksWithin300ms || 0, m.pointerType || '', m.pathLength, m.straightDistance, m.pathRatio, m.meanSpeed, m.maxSpeed, m.stops, m.targetEntries, m.targetExits, m.hoverMs, m.preClickPauseMs, m.pressMs, m.taps, m.extraTaps, m.doubleClicks, m.keyboardResponded === true, m.pointerSamples, m.samplingIntervalMs, tm.isiPlannedMs, tm.isiActualMs, tm.stimulusDurationMs, tm.responseWindowMs, tm.trialDurationMs, tm.trialStartedAtPerfMs, JSON.stringify(e), JSON.stringify(tm)]).map(esc).join(','));
  } }
fs.writeFileSync(path.join(DOCS, 'demo-trials.csv'), '\ufeff' + rows.join('\r\n'), 'utf8');
const exp = JSON.parse(JSON.stringify(demo)); delete exp.id; delete exp.profileKey; if (exp.report && exp.report.trends && Array.isArray(exp.report.trends.attempts)) exp.report.trends.attempts.forEach(function (a) { delete a.id; });
fs.writeFileSync(path.join(DOCS, 'demo-data-export.json'), JSON.stringify({ app: '澄明注意力与执行功能自我观察工具', schemaVersion: D.VERSION, appVersion: D.VERSION, exportedAt: exportedAt, record: exp }, null, 2), 'utf8');
fs.writeFileSync(path.join(DOCS, 'demo-report.html'), html, 'utf8');
console.log('wrote demo-report.html (%d chars), demo-trials.csv (%d rows), demo-data-export.json', html.length, rows.length - 1);
