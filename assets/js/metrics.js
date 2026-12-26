/* 澄明注意力与执行功能模拟评估系统 v3 · 测量效度、分母口径、三档有效性与可复现报告
 * 纯函数模块；挂载 window.ADHDV2.Metrics，也可在 Node/Electron 内 require 做单元测试。
 * SIMULATION / 非临床诊断。v3 明确移除七维合成指数；只提供：
 *   原始指标 + 唯一分母（分子/分母/定义/Wilson 95% 区间）+ 演示性描述带 + 重测趋势。
 * 描述带与阈值不是常模、不是临床切点；所有判断都是演示性本地规则。
 */
(function (root, factory) {
  'use strict';
  const Data = root.ADHDV2 && root.ADHDV2.Data ? root.ADHDV2.Data : (typeof require === 'function' ? require('./data.js') && root.ADHDV2.Data : null);
  const api = factory(Data, root);
  root.ADHDV2 = root.ADHDV2 || {};
  root.ADHDV2.Metrics = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data, root) {
  'use strict';
const VERSION = '3.0.1';
const RULES_VERSION = 'local-rules-3.0.1';
  const EPS = 1e-9;
  const VALIDITY_META = {
    valid: { label: '有效', note: '任务级演示性有效规则通过；仅以原始指标、分母与描述带做有限解释。' },
    partial: { label: '部分有效', note: '任务有可用数据，但存在样本或流程限制；仅显示原始指标，描述带不作方向性解释。' },
    invalid: { label: '无效', note: '任务数据未通过演示性有效规则；不进入任何综合/描述带/趋势解释，只保留原始记录。' }
  };
  const DENOM_BASIS = '演示性描述带：仅据本模拟内部预设阈值与本次样本，不是常模、百分位或临床切点。';

  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function round(v, digits) {
    if (!isNum(v)) return null;
    const f = Math.pow(10, digits === undefined ? 2 : digits);
    return Math.round((v + EPS) * f) / f;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function clamp01(v) { return clamp(v, 0, 1); }
  function sum(arr) { return arr.reduce(function (a, b) { return a + b; }, 0); }
  function mean(arr) { return arr && arr.length ? sum(arr) / arr.length : null; }
  function median(arr) {
    if (!arr || !arr.length) return null;
    const x = arr.slice().sort(function (a, b) { return a - b; });
    const m = Math.floor(x.length / 2);
    return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2;
  }
  function sd(arr) {
    if (!arr || arr.length < 2) return null;
    const m = mean(arr); if (!isNum(m)) return null;
    return Math.sqrt(sum(arr.map(function (v) { return (v - m) * (v - m); })) / (arr.length - 1));
  }
  function pct(v, digits) { return isNum(v) ? (v * 100).toFixed(digits === undefined ? 0 : digits) + '%' : '—'; }
  function fmtMs(v) { return isNum(v) ? Math.round(v) + ' ms' : '—'; }
  function fmtDuration(ms) {
    if (!isNum(ms) || ms < 0) return '—';
    if (ms < 1000) return Math.round(ms) + ' ms';
    if (ms < 60000) return Math.round(ms / 100) / 10 + ' 秒';
    return Math.floor(ms / 60000) + ' 分 ' + Math.round((ms % 60000) / 1000) + ' 秒';
  }
  function safeArray(v) { return Array.isArray(v) ? v : []; }
  function safeObj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function pctFrac(k, n) { return n > 0 ? round(k / n, 4) : null; }

  /* ------------------------------- 基础统计 -------------------------------- */
  function validRts(trials) {
    return safeArray(trials).filter(function (t) { return t && t.correct === true && isNum(t.rt); }).map(function (t) { return t.rt; });
  }
  function rtStatsOf(trials) {
    const rts = validRts(trials);
    const m = mean(rts); const s = sd(rts);
    return {
      n: rts.length, mean: round(m, 1), median: round(median(rts), 1), sd: round(s, 1),
      cv: isNum(s) && isNum(m) && m > 0 ? round(s / m, 4) : null,
      min: rts.length ? round(Math.min.apply(null, rts), 1) : null,
      max: rts.length ? round(Math.max.apply(null, rts), 1) : null
    };
  }
  function groupStats(trials) {
    const arr = safeArray(trials); const n = arr.length;
    const correct = arr.filter(function (t) { return t && t.correct === true; }).length;
    const omissions = arr.filter(function (t) { return t && t.omission === true; }).length;
    const commissions = sum(arr.map(function (t) { return t && isNum(t.commissions) ? t.commissions : 0; }));
    return {
      total: n, correct: correct, accuracy: pctFrac(correct, n),
      omissionCount: omissions, omissionRate: pctFrac(omissions, n),
      commissionCount: commissions, commissionRate: pctFrac(commissions, n),
      rt: rtStatsOf(arr)
    };
  }
  function summarizeWindowSlice(trials) {
    const g = groupStats(trials);
    return { total: g.total, accuracy: g.accuracy, omissionRate: g.omissionRate, commissionRate: g.commissionRate, rtN: g.rt.n, rtMean: g.rt.mean, rtMedian: g.rt.median, rtCv: g.rt.cv };
  }
  /** v3：正式试次 <60 只用前半/后半；≥60 才用前/中/后三段（每段≥20）。 */
  function windowsOf(trials) {
    const arr = safeArray(trials); const n = arr.length;
    if (!n) return [];
    const three = n >= 60;
    const cuts = three ? [0, Math.floor(n / 3), Math.floor(2 * n / 3), n] : [0, Math.floor(n / 2), n];
    const names = three
      ? [{ key: 'early', label: '前段' }, { key: 'middle', label: '中段' }, { key: 'late', label: '后段' }]
      : [{ key: 'early', label: '前半' }, { key: 'late', label: '后半' }];
    const out = [];
    for (let i = 0; i < names.length; i++) {
      const g = arr.slice(cuts[i], cuts[i + 1]); if (!g.length) continue;
      const s = summarizeWindowSlice(g);
      out.push(Object.assign({ key: names[i].key, label: names[i].label, from: cuts[i] + 1, to: cuts[i + 1] }, s));
    }
    return out;
  }
  /** 疲劳 / 稳定性分箱固定每 20 试次；少于 2 箱不绘制 bin 曲线。 */
  function binsOf(trials, binSize) {
    const arr = safeArray(trials); const size = Math.max(1, binSize || 20); const out = [];
    for (let start = 0; start < arr.length; start += size) {
      const g = arr.slice(start, Math.min(arr.length, start + size)); const s = summarizeWindowSlice(g);
      out.push({ from: start + 1, to: start + g.length, total: g.length, accuracy: s.accuracy, omissionRate: s.omissionRate, commissionRate: s.commissionRate, rtMean: s.rtMean, rtMedian: s.rtMedian, rtCv: s.rtCv });
    }
    return out;
  }
  function slowTailOf(trials) {
    const rts = validRts(trials);
    if (rts.length < 2) return { threshold: null, count: 0, validN: rts.length, ratio: null };
    const m = mean(rts); const s = sd(rts); const threshold = m + 2 * s;
    const count = rts.filter(function (v) { return v > threshold; }).length;
    return { threshold: round(threshold, 1), count: count, validN: rts.length, ratio: round(count / rts.length, 4) };
  }
  function errorsOf(trials) {
    const arr = safeArray(trials); const n = arr.length;
    const correctRts = validRts(arr); const base = median(correctRts);
    let withNext = 0, immediate = 0, recSum = 0, recN = 0, maxConsecutiveErrors = 0, run = 0;
    const nextRts = []; const nextPauses = [];
    for (let i = 0; i < n; i++) {
      if (arr[i].correct === true) { run = 0; continue; }
      run += 1; maxConsecutiveErrors = Math.max(maxConsecutiveErrors, run);
      if (i >= n - 1) continue;
      withNext += 1;
      let rec = null;
      for (let d = 1; d <= 3 && i + d < n; d++) if (arr[i + d].correct === true) { rec = d; break; }
      rec = rec === null ? 4 : rec; recSum += rec; recN += 1;
      if (rec === 1) immediate += 1;
      if (isNum(arr[i + 1].rt)) nextRts.push(arr[i + 1].rt);
      if (arr[i + 1].micro && isNum(arr[i + 1].micro.preClickPauseMs)) nextPauses.push(arr[i + 1].micro.preClickPauseMs);
    }
    const nextMean = mean(nextRts); const nextPauseMean = mean(nextPauses);
    const basePauses = arr.map(function (t) { return t && t.micro && isNum(t.micro.preClickPauseMs) ? t.micro.preClickPauseMs : null; }).filter(isNum);
    const basePause = median(basePauses);
    return {
      count: arr.filter(function (t) { return t.correct !== true; }).length, evaluated: withNext,
      meanRecoveryTrials: recN ? round(recSum / recN, 2) : null,
      immediateRecoveryRate: withNext ? round(immediate / withNext, 4) : null,
      nextRtMean: round(nextMean, 1), baselineRtMedian: round(base, 1),
      slowingMs: isNum(nextMean) && isNum(base) ? round(nextMean - base, 1) : null,
      nextRtDeltaMs: isNum(nextMean) && isNum(base) ? round(nextMean - base, 1) : null,
      maxConsecutiveErrors: maxConsecutiveErrors,
      nextPreClickPauseMs: round(nextPauseMean, 1), baselinePreClickPauseMs: round(basePause, 1),
      preClickPauseDeltaMs: isNum(nextPauseMean) && isNum(basePause) ? round(nextPauseMean - basePause, 1) : null
    };
  }
  function fatigueOf(trials, windows) {
    const arr = safeArray(trials); const pts = [];
    arr.forEach(function (t, i) { if (t && t.correct === true && isNum(t.rt)) pts.push({ x: i, y: t.rt }); });
    let slope = null;
    if (pts.length >= 8) {
      const mx = mean(pts.map(function (p) { return p.x; })); const my = mean(pts.map(function (p) { return p.y; }));
      let cov = 0, varx = 0;
      pts.forEach(function (p) { cov += (p.x - mx) * (p.y - my); varx += (p.x - mx) * (p.x - mx); });
      slope = varx > 0 ? cov / varx : null;
    }
    const first = windows && windows[0] ? windows[0] : null;
    const last = windows && windows.length ? windows[windows.length - 1] : null;
    const accChange = first && last && isNum(first.accuracy) && isNum(last.accuracy) ? round(last.accuracy - first.accuracy, 4) : null;
    return {
      rtSlopeMsPerTrial: round(slope, 2), accuracyChange: accChange,
      firstRtMean: first ? first.rtMean : null, lastRtMean: last ? last.rtMean : null,
      firstAccuracy: first ? first.accuracy : null, lastAccuracy: last ? last.accuracy : null,
      windowCount: windows ? windows.length : 0, slopeN: pts.length
    };
  }
  function aggregateMicro(trials) {
    const arr = safeArray(trials); const microlist = arr.map(function (t) { return t && t.micro; }).filter(Boolean);
    const counts = {};
    microlist.forEach(function (m) { if (m.pointerType) counts[m.pointerType] = (counts[m.pointerType] || 0) + 1; });
    function avg(key) { const vals = microlist.map(function (m) { return m[key]; }).filter(isNum); return vals.length ? round(mean(vals), 2) : null; }
    function total(key) { return round(sum(microlist.map(function (m) { return isNum(m[key]) ? m[key] : 0; })), 2); }
    const pathRatios = microlist.map(function (m) { return m.pathRatio; }).filter(isNum);
    const hovers = microlist.map(function (m) { return m.hoverMs; }).filter(isNum);
    const pauses = microlist.map(function (m) { return m.preClickPauseMs; }).filter(isNum);
    const press = microlist.map(function (m) { return m.pressMs; }).filter(isNum);
    const speeds = microlist.map(function (m) { return m.meanSpeed; }).filter(isNum);
    const maxSpeeds = microlist.map(function (m) { return m.maxSpeed; }).filter(isNum);
    const entries = microlist.map(function (m) { return m.targetEntries; }).filter(isNum);
    const samples = microlist.map(function (m) { return m.pointerSamples; }).filter(isNum);
    const intervals = microlist.map(function (m) { return m.samplingIntervalMs; }).filter(isNum);
    return {
      trialsWithMicro: microlist.length, pointerTypeCounts: counts,
      pathRatioMean: pathRatios.length ? round(mean(pathRatios), 2) : null,
      meanSpeedMean: speeds.length ? round(mean(speeds), 3) : null,
      maxSpeedMax: maxSpeeds.length ? round(Math.max.apply(null, maxSpeeds), 3) : null,
      stopsTotal: total('stops'), stopsPerTrial: microlist.length ? round(total('stops') / microlist.length, 2) : null,
      hoverMsMean: hovers.length ? round(mean(hovers), 1) : null,
      preClickPauseMsMean: pauses.length ? round(mean(pauses), 1) : null,
      pressMsMean: press.length ? round(mean(press), 1) : null,
      tapsTotal: total('taps'), extraTapsTotal: total('extraTaps'), doubleClicksTotal: total('doubleClicks'),
      targetEntriesMean: entries.length ? round(mean(entries), 2) : null,
      keyboardTrials: microlist.filter(function (m) { return m.pointerType === 'keyboard' || m.keyboardResponded; }).length,
      pointerSamplesMean: samples.length ? round(mean(samples), 1) : null,
      samplingIntervalMsMean: intervals.length ? round(mean(intervals), 1) : null,
      pathRatioN: pathRatios.length, hoverN: hovers.length, pauseN: pauses.length
    };
  }

  /* --------------------------- 任务特定指标、分母与描述带 ------------------------- */
  const MIN_VALID_RT = { simple_rt: 120, go_nogo: 150, sart: 150, flanker: 180, visual_search: 200, task_switching: 180, delay_wait: 120, working_memory: 400, time_estimation: null };

  function accuracyBy(trials, pred) {
    const arr = safeArray(trials).filter(pred);
    return arr.length ? round(arr.filter(function (t) { return t.correct === true; }).length / arr.length, 4) : null;
  }
  function rtMeanBy(trials, pred) {
    const rts = safeArray(trials).filter(pred).filter(function (t) { return t.correct === true && isNum(t.rt); }).map(function (t) { return t.rt; });
    return rts.length ? round(mean(rts), 1) : null;
  }
  function rulesOf(key) { return Data.SAMPLE_RULES && Data.SAMPLE_RULES[key] ? Data.SAMPLE_RULES[key] : {}; }

  function taskSpecificOf(key, trials) {
    const arr = safeArray(trials);
    if (key === 'simple_rt') {
      const early = sum(arr.map(function (t) { return t.extra && isNum(t.extra.earlyClicks) ? t.extra.earlyClicks : 0; }));
      const within = sum(arr.map(function (t) { return t.extra && isNum(t.extra.earlyClicksWithin300ms) ? t.extra.earlyClicksWithin300ms : 0; }));
      return { earlyClicksTotal: early, earlyClicksPerTrial: arr.length ? round(early / arr.length, 2) : null, earlyClicksWithin300msTotal: within };
    }
    if (key === 'go_nogo' || key === 'sart') {
      const go = arr.filter(function (t) { return t.condition === 'go'; });
      const nogo = arr.filter(function (t) { return t.condition === 'nogo'; });
      const goHits = go.filter(function (t) { return t.correct === true; }).length;
      const goOmissions = go.filter(function (t) { return t.omission === true; }).length;
      const nogoErrors = nogo.filter(function (t) { return t.responded === true && t.correct === false; }).length;
      const goRt = rtStatsOf(go);
      const early = sum(arr.map(function (t) { return t.extra && isNum(t.extra.earlyClicks) ? t.extra.earlyClicks : 0; }));
      return {
        goCount: go.length, nogoCount: nogo.length,
        goHitCount: goHits, goHitRate: pctFrac(goHits, go.length),
        goOmissionCount: goOmissions, goOmissionRate: pctFrac(goOmissions, go.length),
        nogoFalseAlarmCount: nogoErrors, nogoFalseAlarmRate: pctFrac(nogoErrors, nogo.length),
        noGoAccuracy: pctFrac(nogo.length - nogoErrors, nogo.length),
        noGoErrorCount: nogoErrors,
        totalFalseAlarmRate: pctFrac(nogoErrors, arr.length),
        goRtN: goRt.n, goRtCv: goRt.cv, earlyClicksTotal: early
      };
    }
    if (key === 'flanker') {
      const con = arr.filter(function (t) { return t.condition === 'congruent'; });
      const inc = arr.filter(function (t) { return t.condition === 'incongruent'; });
      const crtN = validRts(con).length, irtN = validRts(inc).length;
      const crt = rtMeanBy(con, function () { return true; }), irt = rtMeanBy(inc, function () { return true; });
      const rawCost = isNum(crt) && isNum(irt) ? round(irt - crt, 1) : null;
      const minN = rulesOf(key).minPerConditionCorrectRt || 8;
      let stable = false, reason = '';
      if (crtN < minN || irtN < minN) reason = '正确 RT 样本不足：一致 n=' + crtN + '、不一致 n=' + irtN + '（各需 ≥' + minN + '）。';
      else if (!isNum(rawCost)) reason = '无法计算冲突代价。';
      else if (rawCost < 0) reason = '冲突代价为负（不一致未比一致慢）：更可能为噪声，本模拟不解释方向。';
      else stable = true;
      const conAcc = accuracyBy(con, function () { return true; }), incAcc = accuracyBy(inc, function () { return true; });
      return {
        congruentCount: con.length, incongruentCount: inc.length, congruentAccuracy: conAcc, incongruentAccuracy: incAcc,
        congruentRtMean: crt, incongruentRtMean: irt, congruentCorrectRtN: crtN, incongruentCorrectRtN: irtN,
        conflictCostMs: stable ? rawCost : null, rawConflictCostMs: rawCost, conflictCostStable: stable, conflictCostReason: reason,
        conflictCostAccuracy: isNum(conAcc) && isNum(incAcc) ? round(conAcc - incAcc, 4) : null
      };
    }
    if (key === 'visual_search') {
      const present = arr.filter(function (t) { return t.extra && t.extra.present === true; });
      const absent = arr.filter(function (t) { return t.extra && t.extra.present === false; });
      const small = arr.filter(function (t) { return t.extra && t.extra.setSize === 8; });
      const large = arr.filter(function (t) { return t.extra && t.extra.setSize === 16; });
      const hits = present.filter(function (t) { return t.correct === true; }).length;
      const presentMiss = present.filter(function (t) { return t.correct !== true; }).length;
      const absentFA = absent.filter(function (t) { return t.responded === true && t.correct === false; }).length;
      const absentOmit = absent.filter(function (t) { return t.omission === true; }).length;
      const srt = rtMeanBy(small, function () { return true; }), lrt = rtMeanBy(large, function () { return true; });
      const sN = validRts(small).length, lN = validRts(large).length;
      const rawCost = isNum(srt) && isNum(lrt) ? round(lrt - srt, 1) : null;
      const stable = sN >= 4 && lN >= 4 && isNum(rawCost) && rawCost >= 0;
      return {
        presentCount: present.length, absentCount: absent.length,
        targetHitCount: hits, targetHitRate: pctFrac(hits, present.length),
        targetMissCount: presentMiss, targetMissRate: pctFrac(presentMiss, present.length),
        absentFalseAlarmCount: absentFA, absentFalseAlarmRate: pctFrac(absentFA, absent.length),
        absentOmissionCount: absentOmit, absentOmissionRate: pctFrac(absentOmit, absent.length),
        meanSearchRt: rtMeanBy(arr, function () { return true; }),
        setSizeCostMs: stable ? rawCost : null, rawSetSizeCostMs: rawCost, setSizeCostStable: stable,
        smallRtMean: srt, largeRtMean: lrt, smallCorrectRtN: sN, largeCorrectRtN: lN
      };
    }
    if (key === 'time_estimation') {
      const responded = arr.filter(function (t) { return t.extra && isNum(t.extra.producedMs) && isNum(t.extra.targetMs); });
      const pre = responded.filter(function (t) { return t.extra.producedMs < t.extra.targetMs * 0.75; });
      const late = responded.filter(function (t) { return t.extra.producedMs > t.extra.targetMs * 1.25; });
      const errs = responded.map(function (t) { return t.extra.producedMs - t.extra.targetMs; });
      const absRel = responded.map(function (t) { return Math.abs(t.extra.producedMs - t.extra.targetMs) / t.extra.targetMs; });
      const groups = {};
      arr.forEach(function (t) {
        const ms = t.extra && isNum(t.extra.targetMs) ? t.extra.targetMs : null; if (!isNum(ms)) return;
        if (!groups[ms]) groups[ms] = { targetMs: ms, n: 0, responded: 0, hitCount: 0, errors: [], absRel: [] };
        const g = groups[ms]; g.n += 1;
        if (t.extra && isNum(t.extra.producedMs)) { g.responded += 1; const err = t.extra.producedMs - ms; g.errors.push(err); g.absRel.push(Math.abs(err) / ms); if (t.correct === true) g.hitCount += 1; }
      });
      const byTarget = Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).map(function (ms) {
        const g = groups[ms];
        return { targetMs: ms, n: g.n, responded: g.responded, hitCount: g.hitCount, hitRate: pctFrac(g.hitCount, g.n), meanAbsRelativeError: g.absRel.length ? round(mean(g.absRel), 4) : null, meanSignedErrorMs: g.errors.length ? round(mean(g.errors), 1) : null, meanProducedMs: g.errors.length ? round(mean(g.errors) + ms, 1) : null };
      });
      const hits = arr.filter(function (t) { return t.correct === true; }).length;
      return {
        respondedCount: responded.length, earlyCount: pre.length, lateCount: late.length,
        meanSignedErrorMs: errs.length ? round(mean(errs), 1) : null,
        meanAbsErrorMs: errs.length ? round(mean(errs.map(function (v) { return Math.abs(v); })), 1) : null,
        meanAbsRelativeError: absRel.length ? round(mean(absRel), 4) : null,
        maxAbsRelativeError: absRel.length ? round(Math.max.apply(null, absRel), 4) : null,
        earlyRate: pctFrac(pre.length, responded.length), lateRate: pctFrac(late.length, responded.length),
        tolerance: 0.25, hitCount: hits, standardHitRate: pctFrac(hits, arr.length), byTarget: byTarget
      };
    }
    if (key === 'working_memory') {
      const positions = arr.map(function (t) { return t.extra && isNum(t.extra.positionAccuracy) ? t.extra.positionAccuracy : null; }).filter(isNum);
      const selected = arr.map(function (t) { return t.extra && isNum(t.extra.wrongSelections) ? t.extra.wrongSelections : 0; });
      const spans = arr.map(function (t) { return t.extra && isNum(t.extra.span) ? t.extra.span : null; }).filter(isNum);
      const bySpan = {}; arr.forEach(function (t) { const s = t.extra && isNum(t.extra.span) ? t.extra.span : null; if (!isNum(s)) return; if (!bySpan[s]) bySpan[s] = { span: s, n: 0, correct: 0, accuracy: null }; bySpan[s].n += 1; if (t.correct === true) bySpan[s].correct += 1; });
      const spanRows = Object.keys(bySpan).map(Number).sort(function (a, b) { return a - b; }).map(function (s) { const x = bySpan[s]; x.accuracy = pctFrac(x.correct, x.n); return x; });
      const lastSix = spans.slice(-6); const lastSpan = spans.length ? spans[spans.length - 1] : null;
      return {
        meanSpan: spans.length ? round(mean(spans), 2) : null, maxSpan: spans.length ? Math.max.apply(null, spans) : null, minSpan: spans.length ? Math.min.apply(null, spans) : null,
        lastSpan: lastSpan, thresholdSpanEstimate: lastSix.length ? round(mean(lastSix), 2) : null, bySpan: spanRows,
        positionAccuracyMean: positions.length ? round(mean(positions), 4) : null,
        wrongSelectionsTotal: sum(selected),
        selectionRtMean: (function () { const xs = arr.flatMap(function (t) { return t.extra && Array.isArray(t.extra.selectionRts) ? t.extra.selectionRts : []; }).filter(isNum); return xs.length ? round(mean(xs), 1) : null; })()
      };
    }
    if (key === 'task_switching') {
      const rep = arr.filter(function (t) { return t.extra && t.extra.switchFlag === false; });
      const sw = arr.filter(function (t) { return t.extra && t.extra.switchFlag === true; });
      const rrt = rtMeanBy(rep, function () { return true; }), srt = rtMeanBy(sw, function () { return true; });
      const rN = validRts(rep).length, sN = validRts(sw).length;
      const rawCost = isNum(rrt) && isNum(srt) ? round(srt - rrt, 1) : null;
      const minN = rulesOf(key).minPerConditionCorrectRt || 8;
      let stable = false, reason = '';
      if (rN < minN || sN < minN) reason = '正确 RT 样本不足：重复 n=' + rN + '、切换 n=' + sN + '（各需 ≥' + minN + '）。';
      else if (!isNum(rawCost)) reason = '无法计算切换代价。';
      else if (rawCost < 0) reason = '切换代价为负（切换未比重复慢）：更可能为噪声，本模拟不解释方向。';
      else stable = true;
      const ra = accuracyBy(rep, function () { return true; }), sa = accuracyBy(sw, function () { return true; });
      return {
        repeatCount: rep.length, switchCount: sw.length, repeatAccuracy: ra, switchAccuracy: sa,
        repeatRtMean: rrt, switchRtMean: srt, repeatCorrectRtN: rN, switchCorrectRtN: sN,
        switchCostMs: stable ? rawCost : null, rawSwitchCostMs: rawCost, switchCostStable: stable, switchCostReason: reason,
        switchAccuracyCost: isNum(ra) && isNum(sa) ? round(ra - sa, 4) : null
      };
    }
    if (key === 'delay_wait') {
      const early = arr.map(function (t) { return t.extra && isNum(t.extra.earlyClicks) ? t.extra.earlyClicks : 0; });
      const abandoned = arr.filter(function (t) { return t.outcome === 'abandoned'; }).length;
      const hits = arr.filter(function (t) { return t.correct === true; }).length;
      return {
        earlyClicksTotal: sum(early), earlyClicksPerTrial: arr.length ? round(sum(early) / arr.length, 2) : null,
        abandonedCount: abandoned, abandonedRate: pctFrac(abandoned, arr.length), successCount: hits, successRate: pctFrac(hits, arr.length),
        noEarlyClickTrialRate: arr.length ? round(arr.filter(function (t, i) { return early[i] === 0; }).length / arr.length, 4) : null
      };
    }
    return {};
  }

  function wilsonInterval(k, n, z) {
    if (!isNum(k) || !isNum(n) || n <= 0 || k < 0 || k > n) return null;
    const zz = (z === undefined ? 1.96 : z) * (z === undefined ? 1.96 : z);
    const p = k / n; const denom = 1 + zz / n;
    const center = (p + zz / (2 * n)) / denom;
    const half = Math.sqrt(zz * (p * (1 - p) + zz / (4 * n)) / n) / denom;
    return [round(clamp01(center - half), 4), round(clamp01(center + half), 4)];
  }

  /** 所有比例都带唯一口径：分子、分母、定义、Wilson 95% 区间。band 先为空，仅任务 Valid 后再填。 */
  function denominatorsOf(key, arr, sp) {
    const n = arr.length; const correct = arr.filter(function (t) { return t.correct === true; }).length;
    const rows = [];
    function addRow(k, label, num, den, definition, note) {
      rows.push({ key: k, label: label, numerator: num, denominator: den, rate: pctFrac(num, den), ci95: wilsonInterval(num, den), definition: definition, band: null, note: note || '' });
    }
    if (key === 'simple_rt') {
      addRow('accuracy', '总正确率', correct, n, '正确试次 ÷ 全部正式试次');
      addRow('omissionRate', '漏答率', arr.filter(function (t) { return t.omission === true; }).length, n, '漏答次数 ÷ 全部正式试次');
    } else if (key === 'go_nogo' || key === 'sart') {
      addRow('accuracy', '总正确率', correct, n, '正确试次 ÷ 全部正式试次（含 Go 命中与 No-Go 正确停住）');
      addRow('goOmissionRate', 'Go 漏答率', sp.goOmissionCount, sp.goCount, 'Go 漏答次数 ÷ Go 试次；只统计 Go 试次', 'Go 漏答 = Go 试次在反应窗内未点击');
      addRow('nogoFalseAlarmRate', 'No-Go 虚报率', sp.nogoFalseAlarmCount, sp.nogoCount, 'No-Go 误点次数 ÷ No-Go 试次');
      addRow('totalFalseAlarmRate', '总误报率（全部试次）', sp.nogoFalseAlarmCount, n, 'No-Go 误点次数 ÷ 全部正式试次。注意分母为全部正式试次，不是 No-Go 试次数', '与 No-Go 虚报率分子相同、分母不同；禁止混用');
    } else if (key === 'flanker') {
      addRow('accuracy', '总正确率', correct, n, '正确试次 ÷ 全部正式试次');
      addRow('congruentAccuracy', '一致条件正确率', sp.congruentAccuracy === null ? 0 : Math.round(sp.congruentAccuracy * sp.congruentCount), sp.congruentCount, '一致条件正确试次 ÷ 一致条件试次');
      addRow('incongruentAccuracy', '不一致条件正确率', sp.incongruentAccuracy === null ? 0 : Math.round(sp.incongruentAccuracy * sp.incongruentCount), sp.incongruentCount, '不一致条件正确试次 ÷ 不一致条件试次');
    } else if (key === 'visual_search') {
      addRow('accuracy', '总正确率', correct, n, '正确试次 ÷ 全部正式试次');
      addRow('targetHitRate', '目标命中率', sp.targetHitCount, sp.presentCount, '目标存在试次中正确点中目标的次数 ÷ 有目标试次');
      addRow('targetMissRate', '目标漏检 / 错误率', sp.targetMissCount, sp.presentCount, '目标存在试次中未正确命中的次数 ÷ 有目标试次');
      addRow('absentFalseAlarmRate', '无目标误报率', sp.absentFalseAlarmCount, sp.absentCount, '无目标试次中点击了图形的次数 ÷ 无目标试次');
      addRow('absentOmissionRate', '无目标未作答率', sp.absentOmissionCount, sp.absentCount, '无目标试次中到超时仍未作答的次数 ÷ 无目标试次');
    } else if (key === 'time_estimation') {
      addRow('timeToleranceRate', '容差内命中率', sp.hitCount, n, '产出时长在目标 ±25% 内的试次 ÷ 全部正式试次（漏答计未命中）');
      addRow('timeEarlyRate', '偏早率（容差外）', sp.earlyCount, sp.respondedCount, '产出时长 < 目标×0.75 的次数 ÷ 有产出时长的试次');
      addRow('timeLateRate', '偏晚率（容差外）', sp.lateCount, sp.respondedCount, '产出时长 > 目标×1.25 的次数 ÷ 有产出时长的试次');
    } else if (key === 'working_memory') {
      addRow('accuracy', '序列精确正确率', correct, n, '序列与顺序完全正确的试次 ÷ 全部正式试次');
      addRow('omissionRate', '未完成 / 超时率', arr.filter(function (t) { return t.omission === true; }).length, n, '在回忆时限内未选满序列的试次 ÷ 全部正式试次');
    } else if (key === 'task_switching') {
      addRow('accuracy', '总正确率（计分试次）', correct, n, '正确试次 ÷ 计分正式试次（前 4 个适应试次已排除，但保留原始记录）');
      addRow('switchAccuracy', '切换条件正确率', Math.round((sp.switchAccuracy || 0) * sp.switchCount), sp.switchCount, '切换条件正确试次 ÷ 计分切换试次');
      addRow('repeatAccuracy', '重复条件正确率', Math.round((sp.repeatAccuracy || 0) * sp.repeatCount), sp.repeatCount, '重复条件正确试次 ÷ 计分重复试次');
    } else if (key === 'delay_wait') {
      addRow('successRate', '成功等待率', sp.successCount, n, '金色目标出现后 1.8 秒内点击成功的试次 ÷ 全部正式试次');
      addRow('abandonedRate', '放弃本轮率', sp.abandonedCount, n, '主动放弃本轮的试次 ÷ 全部正式试次');
    }
    return { all: n, rows: rows };
  }

  function addBand(list, key, label, value, band, basis) {
    if (!isNum(value)) return;
    list.push({ key: key, label: label, value: round(value, 3), band: band, basis: basis || DENOM_BASIS });
  }
  function markRowBand(rows, key, band) { for (let i = 0; i < rows.length; i++) if (rows[i].key === key) rows[i].band = band; }
  function rateBand(rate, low, mid, lowLabel, midLabel, highLabel) {
    if (!isNum(rate)) return null;
    return rate <= low ? (lowLabel || '相对较低') : rate <= mid ? (midLabel || '中等') : (highLabel || '相对偏高');
  }
  function accuracyBand(rate) { return rateBand(rate, 0.70, 0.85, '相对偏低', '中等', '相对较高'); }
  function errorBand(rate) { if (!isNum(rate) || rate < 0 || rate > 1) return null; return rateBand(rate, 0.05, 0.15, '相对较低', '中等', '相对偏高'); }
  function cvBand(cv) { return rateBand(cv, 0.25, 0.40, '较稳定', '波动中等', '波动较大'); }

  /** 描述带仅在 validity=valid 的任务中生成；不是临床分数、不是常模。 */
  function makeBands(key, summary) {
    const sp = summary.taskSpecific || {}; const rt = summary.rt; const rows = (summary.denominators && summary.denominators.rows) || [];
    const bands = [];
    function add(k, label, value, band) { addBand(bands, k, label, value, band); if (band) markRowBand(rows, k, band); }
    if (key === 'simple_rt') {
      add('rtMedian', '正确 RT 中位数（仅描述）', rt.median, rt.median === null ? null : rt.median <= 330 ? '较短（仅描述）' : rt.median <= 480 ? '中等（仅描述）' : '较长（仅描述）');
      add('rtCv', '正确 RT 变异系数', rt.cv, cvBand(rt.cv));
      add('omissionRate', '漏答率', summary.omissionRate, errorBand(summary.omissionRate));
    } else if (key === 'go_nogo' || key === 'sart') {
      add('goOmissionRate', 'Go 漏答率', sp.goOmissionRate, errorBand(sp.goOmissionRate));
      add('nogoFalseAlarmRate', 'No-Go 虚报率', sp.nogoFalseAlarmRate, rateBand(sp.nogoFalseAlarmRate, 0.05, 0.25, '相对较低', '中等', '偏高（先核实规则理解）'));
      add('goRtCv', 'Go 正确 RT 变异系数', sp.goRtCv, cvBand(sp.goRtCv));
    } else if (key === 'flanker') {
      add('incongruentAccuracy', '不一致条件正确率', sp.incongruentAccuracy, accuracyBand(sp.incongruentAccuracy));
      if (sp.conflictCostStable) add('conflictCostMs', '冲突代价（不一致 − 一致）', sp.conflictCostMs, sp.conflictCostMs <= 80 ? '相对较小' : sp.conflictCostMs <= 160 ? '中等' : '相对较大');
    } else if (key === 'visual_search') {
      add('targetHitRate', '目标命中率', sp.targetHitRate, accuracyBand(sp.targetHitRate));
      add('absentFalseAlarmRate', '无目标误报率', sp.absentFalseAlarmRate, errorBand(sp.absentFalseAlarmRate));
      if (sp.setSizeCostStable) add('setSizeCostMs', '集合大小代价（16 格 − 8 格）', sp.setSizeCostMs, sp.setSizeCostMs <= 400 ? '相对较小' : sp.setSizeCostMs <= 1000 ? '中等' : '相对较大');
    } else if (key === 'time_estimation') {
      add('timeToleranceRate', '±25% 容差内命中率', summary.accuracy, accuracyBand(summary.accuracy));
      add('meanAbsRelativeError', '平均绝对相对误差', sp.meanAbsRelativeError, rateBand(sp.meanAbsRelativeError, 0.15, 0.30, '相对较小', '中等', '相对较大'));
    } else if (key === 'working_memory') {
      add('accuracy', '序列精确正确率', summary.accuracy, accuracyBand(summary.accuracy));
      add('thresholdSpanEstimate', '阈值跨度估计（最后 6 试次平均）', sp.thresholdSpanEstimate, sp.thresholdSpanEstimate <= 4 ? '约 3–4 个' : sp.thresholdSpanEstimate <= 6 ? '约 5–6 个' : '约 7–8 个');
    } else if (key === 'task_switching') {
      add('switchAccuracy', '切换条件正确率', sp.switchAccuracy, accuracyBand(sp.switchAccuracy));
      if (sp.switchCostStable) add('switchCostMs', '切换代价（切换 − 重复）', sp.switchCostMs, sp.switchCostMs <= 80 ? '相对较小' : sp.switchCostMs <= 160 ? '中等' : '相对较大');
    } else if (key === 'delay_wait') {
      add('successRate', '成功等待率', sp.successRate, rateBand(sp.successRate, 0.6, 0.8, '相对偏低', '中等', '相对较高'));
      add('earlyClicksPerTrial', '提前点击 / 试次', sp.earlyClicksPerTrial, rateBand(sp.earlyClicksPerTrial, 0.2, 0.5, '相对较少', '中等', '相对偏多'));
    }
    return bands;
  }

  /* ------------------------------- 三档有效性 ------------------------------ */
  function addFlag(flags, code, label, detail, severity) { flags.push({ code: code, label: label, detail: detail, severity: severity }); }

  function taskTimingOf(rec) {
    const c = safeObj(rec && rec.context);
    const provided = isNum(c.activeMs) || isNum(c.spanMs);
    if (!provided) return { provided: false, activeMs: null, awayMs: null, spanMs: isNum(rec && rec.durationMs) ? Math.max(0, rec.durationMs) : null, pausedMs: null, inconsistent: false };
    const rawActive = isNum(c.activeMs) ? Math.max(0, c.activeMs) : null;
    const rawAway = isNum(c.awayMs) ? Math.max(0, c.awayMs) : null;
    const rawSpan = isNum(c.spanMs) ? Math.max(0, c.spanMs) : null;
    const combined = (rawActive || 0) + (rawAway || 0);
    const span = rawSpan === null ? combined : rawSpan;
    const inconsistent = rawActive === null || rawAway === null || rawSpan === null || combined > span + 50 || (rawAway || 0) > span + 50 || (rawActive || 0) > span + 50;
    const safeSpan = Math.max(span, combined);
    const safeActive = Math.max(0, Math.min(rawActive || 0, safeSpan));
    const safeAway = Math.max(0, Math.min(rawAway || 0, safeSpan));
    return { provided: true, activeMs: Math.round(safeActive), awayMs: Math.round(safeAway), spanMs: Math.round(safeSpan), pausedMs: Math.round(Math.max(0, safeSpan - safeActive - safeAway)), inconsistent: inconsistent };
  }
  function buildTimingSummary(session) {
    const tasks = safeObj(session && session.tasks); let active = 0, away = 0, any = false, taskInconsistent = false; const perTask = {};
    Object.keys(tasks).forEach(function (k) { const t = taskTimingOf(tasks[k]); perTask[k] = t; if (t.provided) { any = true; active += t.activeMs; away += t.awayMs; if (t.inconsistent) taskInconsistent = true; } });
    const start = Date.parse(session && session.createdAt); const end = Date.parse(session && (session.completedAt || new Date().toISOString()));
    let rawSpan = Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, end - start) : 0;
    if (!any) return { provided: false, activeMs: null, awayMs: null, spanMs: Math.round(rawSpan), pausedMs: null, inconsistent: false, limitExceeded: false, perTask: perTask };
    rawSpan = Math.max(rawSpan, active + away);
    const inconsistent = taskInconsistent || active + away > rawSpan + 50 || away > rawSpan + 50 || active > rawSpan + 50;
    const safeSpan = Math.max(rawSpan, active + away);
    const safeAway = Math.min(away, safeSpan);
    const lim = Data.TIMING_LIMITS || {};
    return { provided: true, activeMs: Math.round(active), awayMs: Math.round(safeAway), spanMs: Math.round(safeSpan), pausedMs: Math.round(Math.max(0, safeSpan - active - safeAway)), inconsistent: inconsistent, limitExceeded: isNum(lim.sessionActiveMs) && active > lim.sessionActiveMs, limits: { taskActiveMs: lim.taskActiveMs, sessionActiveMs: lim.sessionActiveMs }, perTask: perTask };
  }
  function evaluateTaskValidity(key, trials, summary, record) {
    const arr = safeArray(trials); const n = arr.length; const flags = []; const sp = summary.taskSpecific || {}; const rules = rulesOf(key);
    function push(code, label, detail, severity) { addFlag(flags, code, label, detail, severity); }
    // 样本量门槛
    if (n === 0) push('insufficient_trials', '无正式试次数据', '没有可分析的任务试次。', 'invalid');
    else if (rules.minTrials) {
      if (n < Math.ceil(rules.minTrials * 0.5)) push('insufficient_trials', '试次明显不足', '正式试次 n=' + n + '，少于最低建议 ' + rules.minTrials + ' 的一半；不能解释。', 'invalid');
      else if (n < rules.minTrials) push('small_sample', '样本量低于最低建议', '正式试次 n=' + n + '，低于本模拟最低建议 ' + rules.minTrials + '；统计不稳定，不给描述带。', 'partial');
    }
    if (key === 'go_nogo' || key === 'sart') {
      if (n > 0 && (sp.goCount < (rules.minGo || 0) || sp.nogoCount < (rules.minNogo || 0))) push('small_condition_sample', 'Go / No-Go 亚组样本不足', 'Go n=' + sp.goCount + '（需≥' + (rules.minGo || 0) + '），No-Go n=' + sp.nogoCount + '（需≥' + (rules.minNogo || 0) + '）。', 'partial');
    }
    if (key === 'flanker' && (sp.congruentCorrectRtN < (rules.minPerConditionCorrectRt || 8) || sp.incongruentCorrectRtN < (rules.minPerConditionCorrectRt || 8))) push('small_condition_sample', '一致 / 不一致正确 RT 样本不足', '一致 n=' + sp.congruentCorrectRtN + '，不一致 n=' + sp.incongruentCorrectRtN + '（各需≥' + (rules.minPerConditionCorrectRt || 8) + '）。', 'partial');
    if (key === 'save') { /* unreachable guard */ }
    if (key === 'visual_search' && (sp.presentCount < (rules.minPresent || 0) || sp.absentCount < (rules.minAbsent || 0))) push('small_condition_sample', '有目标 / 无目标样本不足', '有目标 n=' + sp.presentCount + '，无目标 n=' + sp.absentCount + '。', 'partial');
    if (key === 'time_estimation') {
      const badTargets = (sp.byTarget || []).filter(function (g) { return g.n < (rules.minPerTarget || 2); });
      if (badTargets.length) push('small_condition_sample', '时间估计区间覆盖不足', '有目标区间的试次数不足 ' + rules.minPerTarget + '：' + badTargets.map(function (g) { return g.targetMs / 1000 + 's n=' + g.n; }).join('、') + '。', 'partial');
    }
    if (key === 'task_switching' && (sp.switchCount < (rules.minSwitch || 0) || sp.repeatCount < (rules.minRepeat || 0))) push('small_condition_sample', '切换 / 重复计分试次不足', '切换 n=' + sp.switchCount + '（需≥' + (rules.minSwitch || 0) + '），重复 n=' + sp.repeatCount + '（需≥' + (rules.minRepeat || 0) + '）。', 'partial');
    if (key === 'task_switching' && (sp.repeatCorrectRtN < (rules.minPerConditionCorrectRt || 8) || sp.switchCorrectRtN < (rules.minPerConditionCorrectRt || 8))) push('small_condition_sample', '切换 / 重复正确 RT 样本不足', '重复正确 RT n=' + sp.repeatCorrectRtN + '，切换 n=' + sp.switchCorrectRtN + '（各需≥' + (rules.minPerConditionCorrectRt || 8) + '）。', 'partial');
    if (key === 'simple_rt' && summary.rt.n < (rules.minCorrectRt || 20)) push('small_condition_sample', '正确 RT 样本不足', '正确 RT n=' + summary.rt.n + '，需≥' + (rules.minCorrectRt || 20) + '；CV 不稳定。', 'partial');

    // 标准流程：练习 + 理解检查 + 注意力确认（record 缺失时仅做行为层检查）
    if (record) {
      const rc = safeObj(record.ruleCheck);
      if (record.practiceCompleted !== true || record.practiceGatePassed !== true || rc.passed !== true) push('training_incomplete', '练习 / 理解检查未完成', '本次记录缺少完成练习或理解检查通过的证据，不能确认你已按指导语作答。', 'invalid');
      else if (isNum(rc.failures) && rc.failures > 0) push('rule_check_retried', '理解检查曾答错后通过', '理解检查累计答错 ' + rc.failures + ' 次后才通过；数据可用，但需留意规则理解的影响。', 'partial');
      if ((record.practiceAttempts || 0) < 1) push('practice_missing', '缺少练习记录', '没有练习次数记录，不能确认已熟悉任务。', 'invalid');
      const checks = safeArray(record.attentionChecks);
      if (checks.some(function (c) { return c && c.passed !== true; })) push('attention_check_not_passed', '注意力确认未通过', '任务中段的规则确认未通过，数据不能作为有效表现解释。', 'invalid');
      else if (checks.some(function (c) { return c && c.failures > 0; })) push('attention_check_retried', '注意力确认曾答错后通过', '任务中段规则确认曾答错后重答通过；结果仅作有限参考。', 'partial');
      const c = safeObj(record.context);
      const interruptions = (isNum(c.tabSwitches) ? c.tabSwitches : 0) + (isNum(c.windowBlurs) ? c.windowBlurs : 0);
      const away = isNum(c.awayMs) ? c.awayMs : 0;
      if (interruptions >= 5 || away >= 30000) push('excessive_interruption', '任务中切屏 / 失焦过多', '记录到 ' + interruptions + ' 次切屏 / 失焦，累计离开约 ' + Math.round(away / 1000) + ' 秒（阈值：≥5 次或 ≥30 秒；演示性）。', 'invalid');
      else if (interruptions >= 1 || away > 0) push('interrupted', '任务中有切屏 / 失焦', '记录到 ' + interruptions + ' 次切屏 / 失焦，累计离开约 ' + Math.round(away / 1000) + ' 秒；结果仅作有限参考。', 'partial');
    }

    if (record) {
      const tt = taskTimingOf(record);
      if (tt.provided && tt.inconsistent) push('timing_inconsistent', '计时记录不一致（数据无效）', '前台作答、离开失焦与总跨度的记录互相矛盾（或存在异常值）；已标记为需重测，请刷新后在稳定前台环境重新完成。', 'invalid');
      if (record.earlyStop) { const es = safeObj(record.earlyStop); const code = es.code || 'task_aborted'; const labels = { nogo_rule_misunderstanding: 'SART 早期停止：可能规则记反或未按规则（需重测）', practice_gate_failed: 'SART 练习未达门槛（未进入正式，需重测）', task_time_limit: '任务超时（已中止，需重测）', session_time_limit: '会话时间超限（已中止，需重测）' }; push(code, labels[code] || '任务已中止（需重测）', String(es.reason || '任务已提前中止，请重测。'), 'invalid'); }
    }
    const respondedRT = arr.filter(function (t) { return isNum(t.rt) && t.responded === true; }).map(function (t) { return t.rt; });
    const ultraMin = MIN_VALID_RT[key];
    if (isNum(ultraMin) && respondedRT.length >= 6) {
      const fast = respondedRT.filter(function (v) { return v < ultraMin; }).length;
      if (fast / respondedRT.length > 0.30) push('ultra_fast', '超快反应异常', '有 ' + pct(fast / respondedRT.length) + ' 的已作答 RT 快于 ' + ultraMin + ' ms（' + fast + '/' + respondedRT.length + '），可能是连点、误触或未按指导语等待；演示性阈值 >30%。', 'invalid');
    }
    if ((key === 'go_nogo' || key === 'sart') && isNum(sp.nogoFalseAlarmRate) && sp.nogoCount >= 10 && sp.nogoFalseAlarmRate >= 0.70) {
      push('nogo_rule_misunderstanding', 'No-Go 虚报率异常高（先怀疑规则理解 / 乱点）', 'No-Go 虚报 ' + sp.nogoFalseAlarmCount + ' / ' + sp.nogoCount + '（' + pct(sp.nogoFalseAlarmRate, 1) + '）；更可能提示未遵循规则、乱点或未理解任务，不能直接解释为持续注意或抑制能力差。', 'invalid');
    }
    let random = null;
    if (key === 'flanker' || key === 'task_switching') {
      if (isNum(summary.accuracy) && summary.accuracy < 0.55 && summary.rt.n >= 4 && isNum(summary.rt.median) && summary.rt.median < 250) random = '正确率低于随机水平附近且中位 RT <250 ms，可能未按规则作答。';
    } else if (key === 'go_nogo' || key === 'sart') {
      if (isNum(summary.accuracy) && summary.accuracy < 0.60 && isNum(summary.rt.median) && summary.rt.median < 300) random = '正确率偏低且中位 RT 很短，可能未按规则作答。';
    } else if (key === 'visual_search' || key === 'delay_wait') {
      if (isNum(summary.commissionRate) && summary.commissionRate > 0.6) random = '误报 / 抢答次数占全部试次的 ' + pct(summary.commissionRate) + '，可能为随意点击。';
    } else if (key === 'simple_rt') {
      if (summary.commissionCount > Math.max(5, n * 1.5)) random = '提前点击次数超过总试次的 1.5 倍，可能为连续乱点或未等待刺激。';
    } else if (key === 'working_memory') {
      if (isNum(summary.accuracy) && summary.accuracy <= 0.1 && isNum(summary.rt.median) && summary.rt.median < 800) random = '几乎全部错误且回忆时间很短，可能未尝试记住序列。';
    }
    if (random) push('random_clicking', '疑似随意作答 / 乱点', random, 'invalid');

    let run = 0, maxOmitRun = 0;
    arr.forEach(function (t) { if (t.omission === true) { run += 1; maxOmitRun = Math.max(maxOmitRun, run); } else run = 0; });
    if (maxOmitRun >= 5 || (isNum(summary.omissionRate) && summary.omissionRate > 0.40)) push('consecutive_omissions', '漏答极端', '最长连续漏答 ' + maxOmitRun + ' 次，漏答 ' + summary.omissionCount + ' / ' + n + '（' + pct(summary.omissionRate, 1) + '）；阈值：连续 ≥5 次或 >40%。', 'invalid');
    else if (maxOmitRun >= 3 || (isNum(summary.omissionRate) && summary.omissionRate > 0.20)) push('omission_warning', '漏答偏多', '最长连续漏答 ' + maxOmitRun + ' 次，漏答 ' + summary.omissionCount + ' / ' + n + '（' + pct(summary.omissionRate, 1) + '）；需保守看待。', 'partial');

    const handled = arr.filter(function (t) { return isNum(t.rt) || t.outcome === 'correct_rejection' || t.outcome === 'abandoned'; }).length;
    if (n > 0 && handled < Math.max(4, Math.ceil(n * 0.4))) push('low_engagement', '有效参与试次过少', '有可判定作答 / 正确停住 / 放弃记录的试次只有 ' + handled + ' / ' + n + '（阈值 max(4, 40%×n)）。', 'invalid');

    if ((key === 'flanker' || key === 'task_switching') && sp.costStable === false) push('unstable_cost', '代价估计不稳定', (sp.conflictCostReason || sp.switchCostReason || '样本不足或代价为负。'), 'partial');
    if (key === 'flanker' && sp.conflictCostStable === false) push('unstable_cost', '代价估计不稳定', sp.conflictCostReason || '样本不足或代价为负。', 'partial');
    if (key === 'task_switching' && sp.switchCostStable === false) push('unstable_cost', '代价估计不稳定', sp.switchCostReason || '样本不足或代价为负。', 'partial');
    // 去重（同一 code 可能被通用/专用分支各加一次）
    const seen = {}; const uniq = []; flags.forEach(function (f) { if (seen[f.code]) return; seen[f.code] = 1; uniq.push(f); });
    const status = uniq.some(function (f) { return f.severity === 'invalid'; }) ? 'invalid' : uniq.some(function (f) { return f.severity === 'partial'; }) ? 'partial' : 'valid';
    return { status: status, label: VALIDITY_META[status].label, note: VALIDITY_META[status].note, flags: uniq };
  }

  function summarizeTask(key, record, mode) {
    const meta = Data.taskMeta(key) || { title: key }; const rec = safeObj(record);
    const raw = safeArray(rec.trials);
    // 任务切换：前 4 个适应试次保留但不计分；其余任务全部计入。
    const scored = key === 'task_switching' ? raw.filter(function (t) { return !(t && t.extra && t.extra.warmup === true); }) : raw.slice();
    const base = groupStats(scored); const windows = windowsOf(scored); const sp = taskSpecificOf(key, scored);
    const summary = {
      key: key, label: meta.title || key, total: base.total, scoredTotal: base.total, rawTotal: raw.length, warmupExcluded: raw.length - scored.length,
      correct: base.correct, accuracy: base.accuracy, omissionCount: base.omissionCount, omissionRate: base.omissionRate,
      commissionCount: base.commissionCount, commissionRate: base.commissionRate,
      rt: base.rt, windows: windows, bins: binsOf(scored, 20), slowTail: slowTailOf(scored), errors: errorsOf(scored), fatigue: fatigueOf(scored, windows),
      micro: aggregateMicro(scored), taskSpecific: sp, denominators: denominatorsOf(key, scored, sp), bands: [],
      trajectories: safeArray(rec.trajectories).slice(0, 4), durationMs: isNum(rec.durationMs) ? rec.durationMs : null,
      protocol: { practiceCompleted: rec.practiceCompleted === true, practiceAttempts: rec.practiceAttempts || 0, practiceAccuracy: isNum(rec.practiceAccuracy) ? rec.practiceAccuracy : null, practiceGatePassed: rec.practiceGatePassed === true, ruleCheck: safeObj(rec.ruleCheck), attentionChecks: safeArray(rec.attentionChecks), rawTotal: raw.length, warmupExcluded: raw.length - scored.length },
      timing: taskTimingOf(rec), earlyStop: rec.earlyStop || null, sampleCaution: (key === 'time_estimation' || key === 'delay_wait') ? '样本小，仅作描述，不用于稳定趋势' : '' };
    if (summary.sampleCaution) summary.fatigue = Object.assign({}, summary.fatigue, { rtSlopeMsPerTrial: null, accuracyChange: null, smallSampleOnly: true });
    summary.validity = evaluateTaskValidity(key, scored, summary, rec);
    if (summary.validity.status === 'valid') summary.bands = makeBands(key, summary); else summary.bands = [];
    return summary;
  }

  /* ---------------------------- 自评与生态汇总 ----------------------------- */
  function summarizeSelfReport(sr, mode) {
    const report = safeObj(sr); const answers = safeObj(report.symptomAnswers);
    const modeCfg = Data.MODES[mode] || Data.MODES.standard; const ids = safeArray(modeCfg.symptomIds);
    const domains = Data.DOMAINS.map(function (d) {
      const qIds = ids.filter(function (id) { const q = Data.QUESTION_MAP[id]; return q && q.domain === d.key; });
      const vals = qIds.map(function (id) { return answers[id]; }).filter(isNum);
      const frequentCount = vals.filter(function (v) { return v >= 3; }).length; const itemCount = vals.length;
      const threshold = Math.max(2, Math.ceil(itemCount * 0.5)); const elevated = itemCount > 0 && frequentCount >= threshold;
      return { key: d.key, label: d.label, core: !!d.core, itemCount: itemCount, answered: vals.length, mean: vals.length ? round(mean(vals), 2) : null, frequentCount: frequentCount, ratio: pctFrac(frequentCount, itemCount), threshold: threshold, elevated: elevated };
    });
    const impact = safeObj(report.impact); let impactTotal = 0; const impactItems = [];
    Data.IMPACT_SCENARIOS.forEach(function (sc) {
      const item = safeObj(impact[sc.key]); const sev = isNum(item.severity) ? clamp(Math.round(item.severity), 0, 3) : 0; impactTotal += sev;
      impactItems.push({ key: sc.key, label: sc.label, severity: sev, hasExample: !!String(item.example || '').trim() });
    });
    const impactConcern = impactTotal >= 4; const coreElevated = domains.some(function (d) { return d.core && d.elevated; });
    const relatedElevated = domains.filter(function (d) { return d.elevated; }).map(function (d) { return d.key; });
    return {
      domains: domains, impactItems: impactItems, impactTotal: impactTotal, impactMax: 15, impactConcern: impactConcern,
      selfConcern: coreElevated && impactConcern, coreElevated: coreElevated, relatedElevated: relatedElevated,
      onset: report.onset || null, collateralNote: String(report.collateralNote || '').trim(),
      strengths: safeArray(report.strengths).slice(), strengthNotes: String(report.strengthNotes || '').trim(), ecology: safeObj(report.ecology)
    };
  }

  function postStateValid(p) { p = safeObj(p); return isNum(p.effort) && p.effort >= 0 && p.effort <= 10 && isNum(p.motivation) && p.motivation >= 0 && p.motivation <= 10 && isNum(p.distraction) && p.distraction >= 0 && p.distraction <= 10 && ['none', 'some', 'often', 'unsure'].indexOf(p.guessing) !== -1; }

  /* ----------------------------- 总览、状态与解释 --------------------------- */
  function inputMethodLabel(v) { const x = Data.INPUT_METHODS.find(function (o) { return o.value === v; }); return x ? x.label : (v || '未记录'); }
  function medicationLabel(v) { const x = Data.MEDICATION_OPTIONS.find(function (o) { return o.value === v; }); return x ? x.label : (v || '未记录'); }
  function guessingLabel(v) { const x = Data.GUESSING_OPTIONS.find(function (o) { return o.value === v; }); return x ? x.label : (v || '未记录'); }

  function stateFlagList(pre, post) {
    pre = safeObj(pre); const out = [];
    const sleep = isNum(pre.sleepHours) ? pre.sleepHours : null; const fatigue = isNum(pre.fatigue) ? pre.fatigue : null;
    if ((sleep !== null && sleep < 5) || (fatigue !== null && fatigue >= 7)) {
      out.push({ code: 'state_sleep_fatigue', severity: 'info', label: '状态提示：睡眠不足或高疲劳（非基线）', detail: '睡眠约 ' + (sleep === null ? '—' : sleep + ' 小时') + '，疲劳：' + Data.stateScaleLabel('pre', 'fatigue', pre.fatigue) + '。本模拟建议此类状态仅作探索性记录，不作为个人基线；任何结果都可能受状态影响。' });
    }
    if ((isNum(pre.stress) && pre.stress >= 8) || (isNum(pre.distraction) && pre.distraction >= 8) || pre.environment === 'distracting') out.push({ code: 'state_high_stress_or_distraction', severity: 'info', label: '状态提示：高压力 / 高干扰', detail: '压力：' + Data.stateScaleLabel('pre', 'stress', pre.stress) + '、分心：' + Data.stateScaleLabel('pre', 'distraction', pre.distraction) + '、环境 ' + (pre.environment || '未记录') + '；可能影响注意与反应。' });
    if (pre.medication && pre.medication !== 'none') out.push({ code: 'medication_reported', severity: 'info', label: '自报当前用药', detail: '是否服药：' + medicationLabel(pre.medication) + '。本系统不要求停药，也不提供用药建议；药物影响需由专业人员结合判断。' });
    if (post && postStateValid(post) && (post.distraction >= 7 || post.effort <= 3)) out.push({ code: 'post_effort_or_distraction', severity: 'info', label: '测试后状态提示：低努力 / 高分心', detail: '测试后自评努力：' + Data.stateScaleLabel('post', 'effort', post.effort) + '、分心：' + Data.stateScaleLabel('post', 'distraction', post.distraction) + '；这可能影响任务表现，应在解释中考虑。' });
    if (post && postStateValid(post) && (post.guessing === 'often' || post.guessing === 'some')) out.push({ code: 'post_guessing', severity: 'info', label: '测试后自报猜题', detail: '测试后是否猜题：' + guessingLabel(post.guessing) + '；若经常猜题，任务数据可能更不稳定。' });
    return out;
  }

  function buildValidity(session, tasks, activeKeys) {
    const flags = []; const sf = safeObj(session.setupFlags);
    const counts = { total: activeKeys.length, valid: 0, partial: 0, invalid: 0 }; const validKeys = [], partialKeys = [], invalidKeys = [], missingKeys = [];
    activeKeys.forEach(function (key) {
      const t = tasks[key];
      if (!t) { missingKeys.push(key); return; }
      counts[t.validity.status] += 1;
      if (t.validity.status === 'valid') validKeys.push(key);
      else if (t.validity.status === 'partial') { partialKeys.push(key); safeArray(t.validity.flags).forEach(function (f) { flags.push({ code: f.code, scope: 'task:' + key, label: f.label, detail: t.label + '：' + f.detail, severity: f.severity }); }); }
      else { invalidKeys.push(key); safeArray(t.validity.flags).forEach(function (f) { flags.push({ code: f.code, scope: 'task:' + key, label: f.label, detail: t.label + '：' + f.detail, severity: 'invalid' }); }); }
    });
    if (missingKeys.length) flags.push({ code: 'missing_tasks', scope: 'session', label: '缺少必做任务数据', detail: '尚未完成或缺少：' + missingKeys.map(function (k) { return (Data.TASK_MAP[k] || {}).title || k; }).join('、') + '。', severity: 'invalid' });
    const selfReportOnly = !!(session.setupFlags && session.setupFlags.selfReportOnly);
    if (selfReportOnly) flags.push({ code: 'self_report_only', scope: 'session', label: '仅自评，无行为任务数据', detail: '本次选择只做自评：没有行为任务数据，不能解释任务表现，也不能据此作任何临床判断。', severity: 'info' });
    if (activeKeys.length === 0 && !selfReportOnly) flags.push({ code: 'no_behavior_data', scope: 'session', label: '无行为任务数据', detail: '本次没有任何行为任务，无法解释任务表现。', severity: 'invalid' });
    if (isNum(session.taskOrderMode) || !session.taskOrderMode) flags.push({ code: 'order_missing', scope: 'session', label: '未记录任务顺序', detail: '任务顺序缺失，无法评估顺序带来的练习 / 疲劳影响。', severity: 'partial' });
    safeArray(session.protocolDeviations).forEach(function (d) {
      const code = d && d.code || 'protocol_deviation';
      flags.push({ code: code, scope: 'session', label: code === 'skipped_rest' ? '跳过了短休息' : '流程偏差', detail: (code === 'skipped_rest' ? '完成' + (d.task ? '「' + ((Data.TASK_MAP[d.task] || {}).title || d.task) + '」' : '任务') + '后跳过了短休息；' : '') + '记为流程偏差，本次不可作为基线。', severity: 'partial' });
    });
    const stateFlags = stateFlagList(session.preState, session.postState);
    stateFlags.forEach(function (f) { flags.push({ code: f.code, scope: 'session', label: f.label, detail: f.detail, severity: f.severity }); });
    if (sf.stateGateTriggered) flags.push({ code: 'state_gate', scope: 'session', label: '状态闸门：非基线', detail: sf.stateGateChoice === 'selfonly' ? '因睡眠 <5 小时，或选择了『很疲惫』或『几乎撑不住』，本次选择只做自评。' : sf.stateGateChoice === 'short' ? '因睡眠 <5 小时，或选择了『很疲惫』或『几乎撑不住』，本次改做探索性短版。' : '因睡眠 <5 小时，或选择了『很疲惫』或『几乎撑不住』，本次仍继续但标记非基线。', severity: 'info' });
    const total = activeKeys.length; let status;
    if (total === 0) status = selfReportOnly ? 'partial' : 'invalid';
    else if (validKeys.length + partialKeys.length === 0) status = 'invalid';
    else if (validKeys.length === total && flags.every(function (f) { return f.severity !== 'partial'; })) status = 'valid';
    else status = 'partial';
    const notes = {
      valid: '所有必做任务均通过 v3 演示性有效规则。这里只提供原始指标、分母与描述带，不是诊断或临床结论。',
      partial: '至少一个任务或流程存在限制（样本、规则理解、练习、注意力确认、切屏或流程偏差）。只对有效 / 部分有效任务作有限描述；无效任务不解释。',
      invalid: '没有可用的行为任务数据（全部任务无效或缺失）。不输出表现解释，建议在状态较稳定、按规则作答的情况下按流程重测。'
    };
    return {
      status: status, label: VALIDITY_META[status].label,
      note: selfReportOnly && total === 0 ? '本次为仅自评记录：无行为任务数据，只能查看自评与状态信息，不能解释任务表现或作为行为基线。' : notes[status],
      flags: flags, counts: counts,
      validTaskKeys: validKeys, partialTaskKeys: partialKeys, invalidTaskKeys: invalidKeys, missingTaskKeys: missingKeys,
      usableTaskKeys: validKeys.concat(partialKeys), excludedTaskKeys: invalidKeys.concat(missingKeys),
      sessionFlags: stateFlags.concat([{ code: selfReportOnly ? 'self_report_only' : '', label: selfReportOnly ? '仅自评（无行为数据）' : '', detail: '' }]).filter(function (f) { return f.code; })
    };
  }

  function buildBaseline(session, tasks, validity, postState) {
    const reasons = []; const sf = safeObj(session.setupFlags);
    if (session.mode !== 'standard') reasons.push('探索性短版（不用于建立基线）');
    if (sf.selfReportOnly) reasons.push('仅自评：没有行为任务数据');
    if (sf.stateNonBaseline) reasons.push('状态闸门选择继续：睡眠<5 小时，或选择了『很疲惫』或『几乎撑不住』，仅作探索性记录');
    if (sf.exploratoryOnly) reasons.push('本次为探索性设置，不作基线');
    if (!Array.isArray(session.taskOrder) || !session.taskOrder.length) reasons.push('未记录任务顺序');
    if (safeArray(session.protocolDeviations).length) reasons.push('存在流程偏差：' + safeArray(session.protocolDeviations).map(function (d) { return d && d.code || 'protocol_deviation'; }).join('、'));
    if (validity.status !== 'valid') reasons.push('数据有效性为「' + validity.label + '」，不是完整有效');
    if (!postStateValid(postState)) reasons.push('测试后状态未填完整');
    if (validity.flags.some(function (f) { return /规则|练习|attention|interrupted|unstable_cost|small_/.test(f.code); })) reasons.push('存在任务级限制或流程限制标记');
    const eligible = reasons.length === 0;
    return { eligible: eligible, label: eligible ? '本次可作为个人同模式重测比较的基线（非临床）' : '本次不可作为基线（探索性或受限）', reasons: reasons, criteriaVersion: 'v3-baseline-1' };
  }

  function buildOverall(report) {
    const v = report.validity;
    const canSay = [], cannotSay = [];
    if (v.status === 'valid') { canSay.push('可查看带分子 / 分母的原始指标与演示性描述带，用作本次自我观察与沟通素材。'); cannotSay.push('不能用于判断或排除 ADHD 或任何疾病。'); }
    if (v.status === 'partial') { canSay.push('只能对状态为有效 / 部分有效的任务作有限的原始指标描述；请同时看限制标记。'); cannotSay.push('无效任务不得解释其表现或与趋势比较；不能据此下综合结论。'); }
    if (v.status === 'invalid') { cannotSay.push('不提供行为表现好坏的综合解释；只能把原始记录、流程和状态作为反思与重测依据。'); }
    cannotSay.push('不能替代临床访谈、发育史、鉴别诊断或标准化评估；所有阈值与描述带是演示性、非常模的。');
    if (v.status === 'partial' && report.validity.invalidTaskKeys && report.validity.invalidTaskKeys.length) cannotSay.push('以下任务无效，仅保留原始记录：' + report.validity.invalidTaskKeys.map(function (k) { return (Data.TASK_MAP[k] || {}).title || k; }).join('、') + '。');
    const summary = v.status === 'valid'
      ? '本次数据按 v3 演示性规则为有效。没有七维合成指数；请查看每个任务带分子 / 分母的原始指标、描述带、状态和趋势，而不是寻找“确诊分数”。'
      : v.status === 'partial'
        ? '本次数据部分有效：至少部分任务或流程存在限制。请优先查看有效性等级、无效 / 部分有效任务的原因和状态提示；只对可用任务作有限解释，不形成强综合结论。'
        : '本次数据无效：没有可用于解释的行为任务数据（或全部任务无效）。本报告不提供表现优劣总结；原始记录与状态保留供核对与重测参考。';
    return { status: v.status, label: v.label, summary: summary, canSay: canSay, cannotSay: cannotSay, reasons: safeArray(v.flags).filter(function (f) { return f.severity !== 'info'; }).map(function (f) { return f.detail; }).slice(0, 8) };
  }

  function buildAlternativeExplanations(session, self, switches) {
    const pre = safeObj(session.preState); const post = safeObj(session.postState); const out = [];
    function add(key, label, level, note) { out.push({ key: key, label: label, level: level, note: note }); }
    const sleep = isNum(pre.sleepHours) ? pre.sleepHours : null;
    add('sleep', '睡眠不足或作息波动', sleep !== null && sleep < 5 ? 'possible' : 'limited', sleep === null ? '本次未记录睡眠。' : '本次报告前睡眠约 ' + sleep + ' 小时。' + (sleep < 5 ? '睡眠明显偏少，按本模拟建议只作探索性记录、不建议作为基线；可能让注意力、反应时和抑制控制波动。' : sleep < 6 ? '睡眠略少，可能影响本次状态。' : '睡眠时长尚可，但个体所需睡眠量、睡眠质量也重要。'));
    add('fatigue', '疲劳 / 精力不足', isNum(pre.fatigue) && pre.fatigue >= 7 ? 'possible' : 'limited', isNum(pre.fatigue) ? '测试前疲劳：' + Data.stateScaleLabel('pre', 'fatigue', pre.fatigue) + '。' + (pre.fatigue >= 7 ? '疲劳较高，可能让反应变慢或更容易漏答；不应将其直接解释为能力下降。' : '疲劳感受因人而异，仍需结合近期状态。') : '本次未记录测试前疲劳。');
    add('stress', '紧张、焦虑或压力', isNum(pre.stress) && pre.stress >= 8 ? 'possible' : 'limited', isNum(pre.stress) ? '最近压力：' + Data.stateScaleLabel('pre', 'stress', pre.stress) + '。' + (pre.stress >= 8 ? '压力较高时，注意力、工作记忆与冲动控制都可能受影响。' : '即使评分不高，测评本身的紧张或对“做好”的在意也可能影响表现。') : '本次未记录压力。');
    add('environment', '环境干扰与分心', (isNum(pre.distraction) && pre.distraction >= 7) || pre.environment === 'distracting' ? 'possible' : 'limited', '此刻分心自评：' + Data.stateScaleLabel('pre', 'distraction', pre.distraction) + '，环境：' + ({ quiet: '比较安静', some: '有一些干扰', distracting: '经常被打断' }[pre.environment] || '未记录') + '。' + (switches.switchCount > 0 ? '任务中记录到 ' + switches.switchCount + ' 次切屏 / 窗口失焦。' : '未记录到切屏，但消息、声音或旁人等仍可能影响。'));
    add('device', '设备、输入方式与计时环境', (pre.inputMethod === 'touchscreen' || pre.inputMethod === 'trackpad' || pre.inputMethod === 'other') ? 'possible' : 'limited', '自报主要输入方式：' + inputMethodLabel(pre.inputMethod) + '。触摸定位、触控板、屏幕尺寸、浏览器刷新率与输入延迟都可能影响反应时与轨迹；本报告的技术附录记录实际设备与时间元数据。');
    add('novelty', '新鲜感、紧张与练习效应', 'limited', '第一次接触任务可能因陌生而变慢；重复测评时也可能因熟悉而变快。任务顺序、模式、理解检查与练习门槛都会影响结果；请更关注同模式、同版本、状态记录完整的重测趋势。');
    add('caffeine', '咖啡因、能量饮料或用药', (isNum(pre.caffeine) && pre.caffeine >= 2) || (pre.medication && pre.medication !== 'none') ? 'possible' : 'limited', '咖啡因 / 能量饮料：' + (Data.CAFFEINE_LABELS[pre.caffeine] || '未记录') + '；自报是否服药：' + medicationLabel(pre.medication) + '。本系统不要求停药、不提供用药建议；这些因素对表现的影响需由专业人员结合判断。');
    const rumination = self.domains.find(function (d) { return d.key === 'rumination'; });
    add('mood', '情绪低落或反复思考', rumination && rumination.elevated ? 'possible' : 'limited', rumination && rumination.elevated ? '自评情绪反刍维度有较明显信号，情绪状态可能占用注意资源，从而影响任务参与。' : '情绪低落、担忧或反复思考都可能影响注意力，即使本次自评没有明显升高也需要考虑。');
    if (postStateValid(post)) add('effort', '努力、动机与猜题', (post.distraction >= 7 || post.effort <= 3 || post.guessing === 'often' || post.guessing === 'some') ? 'possible' : 'limited', '测试后自评：努力：' + Data.stateScaleLabel('post', 'effort', post.effort) + '、动机：' + Data.stateScaleLabel('post', 'motivation', post.motivation) + '、分心：' + Data.stateScaleLabel('post', 'distraction', post.distraction) + '、是否猜题：' + guessingLabel(post.guessing) + '。努力不足、分心或猜题都会降低本次数据的解释力。');
    return out;
  }
  function buildStrengths(self, taskSummaries, pre) {
    const out = []; const lookup = {}; Data.STRENGTH_OPTIONS.forEach(function (o) { lookup[o.label] = o; });
    safeArray(self.strengths).forEach(function (label) { const opt = lookup[label] || { label: label, hint: '' }; out.push({ label: label, source: 'user', detail: opt.hint || '你自己选择的优势 / 保护因素。' }); });
    const usableTasks = Object.keys(taskSummaries).map(function (k) { return taskSummaries[k]; }).filter(function (t) { return t && t.validity.status === 'valid' && t.total > 0; });
    const highAcc = usableTasks.filter(function (t) { return isNum(t.accuracy) && t.accuracy >= 0.85 && t.total >= 20; }).sort(function (a, b) { return b.accuracy - a.accuracy; })[0];
    if (highAcc) out.push({ label: '在“' + highAcc.label + '”中保持较高正确率', source: 'observed', detail: '正确率 ' + pct(highAcc.accuracy) + '（' + highAcc.total + ' 个计分试次）。这是本次有效任务中的相对优势，不等于所有任务都同样稳定。' });
    const recover = usableTasks.filter(function (t) { return t.errors.count >= 2 && isNum(t.errors.meanRecoveryTrials) && t.errors.meanRecoveryTrials <= 1.5; })[0];
    if (recover) out.push({ label: '出错后较快回到正轨', source: 'observed', detail: '在“' + recover.label + '”中，错误后平均约 ' + recover.errors.meanRecoveryTrials + ' 个试次恢复正确。' });
    if (!out.length) out.push({ label: '完成测评的投入与自我觉察', source: 'observed', detail: '你完成了本次任务与自评，愿意认真观察自己的状态，这是了解自己、与专业人员沟通的重要起点。' });
    return out;
  }
  function buildQuestions(report) {
    const qs = [
      '这些注意力、冲动或组织上的困扰大约从什么时候开始？在哪些场景最明显？',
      '最近半年，它们对你的工作 / 学习、关系、生活管理、财务或健康作息造成了哪些具体影响？',
      '最近睡眠、压力、情绪、咖啡因或用药是否会影响你的专注和冲动控制？',
      '是否做过视力、听力、甲状腺功能、贫血、睡眠等方面的评估？',
      '你希望优先解决哪一个具体问题？什么样的支持对你会有帮助？'
    ];
    if (report.selfReport.selfConcern) qs.push('我自评中注意或多动冲动的条目出现得较频繁，如何区分这是长期特质、近期压力，还是其他情况的共同表现？');
    if (report.validity.status && report.validity.status !== 'valid') qs.push('本次测评的有效性为「' + report.validity.label + '」，其中睡眠、疲劳、环境、任务理解或练习因素可能影响了结果；是否需要在状态更稳定时按流程重测或由专业人员进一步评估？');
    if (report.selfReport.onset !== 'early') qs.push('我对童年期情况的记忆不太确定，是否可以请家人或旧友补充，或参考以前的成绩单、评语？');
    if (report.selfReport.impactConcern) qs.push('这些困难里，哪一个最影响我的日常生活？有没有已经试过、稍微有帮助的办法？');
    if (report.validity.flags && report.validity.flags.some(function (f) { return f.code === 'nogo_rule_misunderstanding'; })) qs.push('我在 No-Go 类的停住试次中可能没有完全理解或遵循规则；如果重测，请先帮我确认规则与理解检查。');
    return qs.slice(0, 10);
  }
  function buildExperiments(report) {
    const ex = [
      { action: '连续 7 天尽量固定起床时间，并记录前一晚睡眠时长（无需追求完美）', observe: '当天上午的专注、易怒或冲动感有没有变化', duration: '7天' },
      { action: '挑一件拖延的小任务，只承诺开始做 10 分钟；把手机放到另一个房间', observe: '开始之前的阻力、开始后能否继续，以及用了多久', duration: '7天' },
      { action: '在一天结束时用 2 分钟记下“今天最容易分心 / 最专注的时刻与当时环境”', observe: '分心是否有固定场景、时间或情绪触发点', duration: '7天' }
    ];
    const rum = report.selfReport.domains.find(function (d) { return d.key === 'rumination'; });
    if (rum && rum.elevated) ex.push({ action: '每天固定留 10 分钟“担心时间”，把反复出现的事写下来；其他时间只标记“稍后再想”', observe: '反刍出现的频率、以及写下来后是否更容易回到当下', duration: '7天' });
    return ex.slice(0, 3);
  }

  function buildTechnical() {
    return {
      version: VERSION, rulesVersion: RULES_VERSION, protocolVersion: Data.PROTOCOL_VERSION || 'v3-validity-3.0.1', appVersion: VERSION, simulation: true,
      notValidated: '所有描述带、阈值、分母口径、有效性规则与自评规则均为演示性本地设计，未经过临床常模、重测信度、结构效度或诊断准确性验证。v3 不提供七维综合分数。',
      taskCriteria: [
        '简单反应时：正式 40 次（练习 5 门槛 80%）；标准建议正式 ≥30、正确 RT ≥20。',
        'Go / No-Go：正式 100 次、No-Go 24（24%）、练习 12（3 No-Go，门槛 70%）；标准建议正式 ≥80、Go ≥60、No-Go ≥20。',
        'SART：快速 60（No-Go 15）、标准 80（No-Go 20），即 No-Go 25%；练习 10（2 No-Go，门槛 60%）；标准建议正式 ≥60、Go ≥40、No-Go ≥15。',
        'Flanker：快速 40 / 标准 48（一致与不一致各半、打乱）；练习 6 / 8，门槛 65%；正确 RT 只统计 correct 的试次，错误 / 漏答另报。',
        '视觉搜索：快速 16（12 有目标 / 4 无目标）/ 标准 24（18 / 6），集合 8 与 16 各半；练习 2，门槛 50%。',
        '时间估计：快速 12 / 标准 15，3s、6s、10s 均衡；练习 2（2s / 4s，门槛 50%）；±25% 容差仅为本模拟演示性口径。',
        '工作记忆：标准版 18 次自适应，起始 span 3、范围 3–10；连续 2 次完全正确 +1，错误 / 漏答 −1；练习 2（span 2/3，门槛 50%）。',
        '任务切换：标准 52 = 前 4 个适应（不计分但保留）+ 48 计分（24 切换 / 24 重复）；练习 8；门槛 60%。',
        '延迟等待：标准 4 次（3s、5s、7s、8.5s + 0–700ms jitter），练习 1；完全可选；门槛 40%。'
      ],
      validityRules: [
        '样本：正式试次低于任务最少建议的 50% → insufficient_trials（无效）；在 50% 至最少建议之间 → small_sample（部分有效，统计不稳定）。',
        'Go / No-Go 类：No-Go 虚报率（No-Go 误点 ÷ No-Go 试次）≥70% 且 No-Go n≥10 → nogo_rule_misunderstanding（无效）；先怀疑规则未遵循、乱点或未理解，不直接解释为持续注意差。',
        'ultra_fast：已作答 RT（responded 且 rt 数值）≥6 个时，低于任务下限（简单 120、Go/NoGo 150、SART 150、Flanker 180、搜索 200、切换 180、等待 120、WM 400 ms）的比例 >30% → 无效。',
        'consecutive_omissions：最长连续漏答 ≥5 或漏答率 >40% → 无效；≥3 或 >20% → 部分有效（omission_warning）。',
        'low_engagement：有 RT、正确停住或放弃记录的试次 < max(4, 40%×n) → 无效。',
        '流程：练习未完成、practiceGatePassed 非 true、ruleCheck.passed 非 true、无练习记录 → training_incomplete / practice_missing（无效）；理解检查曾答错后通过 → 部分有效（rule_check_retried）。',
        '注意力确认：任务中段规则确认未通过 → attention_check_not_passed（无效）；曾失败后通过 → attention_check_retried（部分有效）。',
        '切屏 / 失焦：任务级合计 ≥5 次或累计离开 ≥30 秒 → excessive_interruption（无效）；≥1 次或有离开 → interrupted（部分有效）。',
        '代价不稳定：Flanker 冲突代价 / 切换代价的条件正确 RT 各 <8 或代价为负 → 不报告代价数值（设为 null），unstable_cost（部分有效）。',
        '随机作答：Flanker / 切换正确率 <55% 且中位 RT <250ms；搜索 / 等待 commissionRate>60%；简单 RT 提前点击 >max(5,1.5×n)；WM 几乎全错且中位回忆 RT <800ms → random_clicking（无效）。',
        '会话三档：所有必做任务 valid 且无部分性流程标记 → valid；至少一个可用（valid/partial）但有 invalid 或 partial 任务 / 流程偏差 → partial；无可用任务 → invalid；仅自评 → partial（无行为数据）；缺失必做任务 → 部分/无效视情况。',
        'v3 不生成七维指数，因此不存在“合成分数与原始错误率矛盾”的加总路径。所有描述带仅在任务 validity=valid 时生成；partial/invalid 不作方向性描述。'
      ],
      metricDefinitions: [
        '总正确率 = 正确试次 ÷ 全部计分正式试次。',
        'Go 漏答率 = Go 漏答次数 ÷ Go 试次。只统计 Go 条件。',
        'No-Go 虚报率 = No-Go 误点次数 ÷ No-Go 试次。只统计 No-Go 条件。',
        '总误报率（全部试次） = No-Go 误点次数 ÷ 全部正式试次；与 No-Go 虚报率分子相同、分母不同，报告分栏显示且禁止互换。',
        '目标命中率（视觉搜索） = 有目标试次中正确点中目标次数 ÷ 有目标试次；无目标误报率 = 无目标试次中点击图形次数 ÷ 无目标试次。',
        '容差内命中率（时间估计） = |产出 − 目标| ≤ 目标×25% 的试次 ÷ 全部正式试次；偏早 / 偏晚率以已给出产出时长的试次为分母。',
        'RT 统计只使用 correct=true 且 rt 非空的试次；时间估计的 rt 表示产出时长，不是反应速度。选错 / 漏答试次的 RT 只保留原始，不计入正确 RT 均值、中位、SD、CV。',
        '慢反应尾 = 正确 RT 中大于 mean+2SD 的比例（仅描述性；样本不足时不解释）。',
        '分窗：正式试次 <60 用前半 / 后半；≥60 才用前 / 中 / 后三段（每段至少 20）。bins 固定每 20 试次；少于 2 箱不绘制趋势。',
        '错误后行为：错误后紧接试次的 RT 与正确 RT 中位比较、错误后下一试次点击前停顿与基线中位比较、最长连续错误数、3 试次内恢复率；均为描述性。',
        'RT 斜率：仅当正确 RT n≥8 时，以正确 RT 对试次序号作最小二乘斜率（ms/trial）；否则为 null。',
        'Wilson 95% 区间：基于本次计分试次的二项比例区间，仅表示抽样波动，不是临床参考区间；n 很小（如 <5）或计数 > 分母时不展示区间。',
        '描述带是内部演示性阈值（见任务配置），不是正常 / 异常界线或临床切分；仅有效任务可显示。',
        '自定义窗口 / 指标脚本、原始 JSON 与 CSV 可复核上述所有值；版本与规则版本、协议版本随报告保存。'
      ],
      aiDeidentification: '发送给可选 AI 的仅为脱敏汇总 JSON：schemaVersion、模式、年龄段、有效性状态 / 标志代码、任务有效性 / 原始汇总 / 分母行 / 描述带 / 任务特定数值、微行为汇总（按输入方式）、自评数值域、生态数值、用户选择的优势标签、分档状态与约束。不发送姓名、内部编号、精确日期、自由文本备注 / 例子 / 病例文字、原始逐试次数据、轨迹采样或 API Key。本地后端会按白名单再次重建载荷。',
      aiBoundary: 'AI 解读是可选、默认关闭的外部模型生成内容，可能错误，只提供“行为模式假设 / 值得关注的信号 / 需专业人员核实”，不是诊断、不是用药建议；任何 AI 失败自动降级为本地规则报告。',
      changesFromV2: ['移除七维合成指数与雷达图；改原始指标 + 分母 + 描述带 + 重测趋势。', '扩大试次、SART 与 Go/No-Go 25% 左右 No-Go 并分开三个率。', '工作记忆改自适应 span 3–10；任务切换前 4 试次适应不计分并平衡计分切换 / 重复。', '增加练习门槛、理解检查、中段注意力确认、短休息、任务顺序与状态闸门。', '微行为按约 55Hz 采样并按 pointer type 分开；CSV 导出逐试次原始数据。']
    };
  }

  function buildTrends(session, history, report) {
    const curReport = report || (session && session.report) || {};
    const sameProfile = safeArray(history).concat([session]).filter(function (s) { return s && s.profileKey === session.profileKey && (!s.schemaVersion || s.schemaVersion === VERSION); });
    const seen = {}; const unique = [];
    sameProfile.forEach(function (s) { if (!seen[s.id]) { seen[s.id] = 1; unique.push(s); } });
    unique.sort(function (a, b) { return new Date(a.completedAt || 0) - new Date(b.completedAt || 0); });
    function hourBand(dateStr) { const d = new Date(dateStr || Date.now()); const h = d.getHours(); return h < 6 ? '凌晨' : h < 12 ? '上午' : h < 18 ? '下午' : '晚上'; }
    function metric(s) {
      const repForMetric = s.id === session.id ? curReport : (s.report || {});
      const t = repForMetric.tasks || {};
      function sp(k, fn) { return t[k] && t[k].validity && t[k].validity.status !== 'invalid' ? fn(t[k]) : null; }
      function row(k, key) { if (!t[k] || !t[k].validity || t[k].validity.status === 'invalid') return null; const r = (t[k].denominators && t[k].denominators.rows || []).find(function (x) { return x.key === key; }); return r && r.rate !== undefined ? r.rate : null; }
      return {
        sartGoOmissionRate: row('sart', 'goOmissionRate'), sartNogoFalseAlarmRate: row('sart', 'nogoFalseAlarmRate'),
        flankerAccuracy: sp('flanker', function (x) { return x.accuracy; }), flankerConflictCostMs: sp('flanker', function (x) { return x.taskSpecific.conflictCostStable ? x.taskSpecific.conflictCostMs : null; }),
        simpleRtMedian: sp('simple_rt', function (x) { return x.rt.median; }), goNogoAccuracy: sp('go_nogo', function (x) { return x.accuracy; }), goNogoNogoFalseAlarmRate: row('go_nogo', 'nogoFalseAlarmRate'),
        workingMemoryAccuracy: sp('working_memory', function (x) { return x.accuracy; }), workingMemoryThresholdSpan: sp('working_memory', function (x) { return x.taskSpecific.thresholdSpanEstimate; }),
        taskSwitchCostMs: sp('task_switching', function (x) { return x.taskSpecific.switchCostStable ? x.taskSpecific.switchCostMs : null; }),
        timeAbsRelativeError: sp('time_estimation', function (x) { return x.taskSpecific.meanAbsRelativeError; }), visualSearchAccuracy: sp('visual_search', function (x) { return x.accuracy; })
      };
    }
    const sameMode = unique.filter(function (s) { return s.mode === session.mode; });
    const recent = sameMode.slice(-5);
    const currBand = hourBand(session.createdAt || session.completedAt);
    const attempts = recent.map(function (s) {
      const rep = s.id === session.id ? curReport : (s.report || {});
      if (s.id === session.id && (!rep || !rep.tasks)) { /* current report is being built; caller will not rely on current period */ }
      const v = rep.validity || {}; const baseline = rep.baseline || {};
      return {
        id: s.id, completedAt: s.completedAt, createdAt: s.createdAt, mode: s.mode, isCurrent: s.id === session.id,
        validity: v.status || 'invalid', validityLabel: v.label || VALIDITY_META.invalid.label,
        baselineEligible: !!baseline.eligible, timeBand: hourBand(s.createdAt || s.completedAt), sameTimeBandAsCurrent: hourBand(s.createdAt || s.completedAt) === currBand,
        state: { sleepHours: isNum(s.preState && s.preState.sleepHours) ? s.preState.sleepHours : null, fatigue: isNum(s.preState && s.preState.fatigue) ? s.preState.fatigue : null, caffeine: isNum(s.preState && s.preState.caffeine) ? s.preState.caffeine : null, medication: s.preState && s.preState.medication || null, inputMethod: s.preState && s.preState.inputMethod || null, postEffort: s.postState && isNum(s.postState.effort) ? s.postState.effort : null },
        metrics: metric(s)
      };
    }).filter(function (a) { return a; });
    const previous = attempts.filter(function (a) { return !a.isCurrent; });
    const note = 'v3 只比较同一档案、同一模式、同一 v3 规则版本的原始指标；优先同时段（上午/下午/晚上）作为观察背景，不做因果或临床推断。探索性短版与标准版不直接比较；v2 旧数据不进入趋势。';
    return { profileKeyLabel: String(session.profile ? session.profile.name : '') + ' · ' + (session.profile ? session.profile.age : '') + ' 岁', previousCount: previous.length, attempts: attempts, comparableModes: previous.filter(function (a) { return a.mode === session.mode; }).length, comparableTimeCount: previous.filter(function (a) { return a.sameTimeBandAsCurrent && a.baselineEligible; }).length, currentTimeBand: currBand, note: note, changesNote: '每个数值请结合有效性、基线资格、状态与描述带阅读；缺测显示为 —，不填补。' };
  }

  /* -------------------------------- 微行为报告 ------------------------------- */
  function buildMicroReport(tasks, session) {
    const keys = Object.keys(tasks);
    const agg = {
      trialsWithMicro: 0, pointerTypeCounts: {}, pathRatioMean: null, meanSpeedMean: null, maxSpeedMax: null,
      stopsTotal: 0, stopsPerTrial: null, hoverMsMean: null, preClickPauseMsMean: null, pressMsMean: null,
      tapsTotal: 0, extraTapsTotal: 0, doubleClicksTotal: 0, targetEntriesMean: null, keyboardTrials: 0, pointerSamplesMean: null, samplingIntervalMsMean: null
    };
    const accum = { pathRatio: [], speed: [], maxSpeed: [], hover: [], pause: [], press: [], entries: [], stops: 0, taps: 0, extra: 0, doubles: 0, micro: 0, types: {} };
    keys.forEach(function (k) {
      const m = tasks[k].micro || {};
      accum.micro += m.trialsWithMicro || 0;
      Object.keys(m.pointerTypeCounts || {}).forEach(function (pt) { accum.types[pt] = (accum.types[pt] || 0) + m.pointerTypeCounts[pt]; });
      if (isNum(m.pathRatioMean)) accum.pathRatio.push({ v: m.pathRatioMean, w: m.pathRatioN || 1 });
      if (isNum(m.meanSpeedMean)) accum.speed.push({ v: m.meanSpeedMean, w: m.trialsWithMicro || 1 });
      if (isNum(m.maxSpeedMax)) accum.maxSpeed.push(m.maxSpeedMax);
      if (isNum(m.hoverMsMean)) accum.hover.push({ v: m.hoverMsMean, w: m.hoverN || 1 });
      if (isNum(m.preClickPauseMsMean)) accum.pause.push({ v: m.preClickPauseMsMean, w: m.pauseN || 1 });
      if (isNum(m.pressMsMean)) accum.press.push({ v: m.pressMsMean, w: m.trialsWithMicro || 1 });
      if (isNum(m.targetEntriesMean)) accum.entries.push({ v: m.targetEntriesMean, w: m.trialsWithMicro || 1 });
      accum.stops += m.stopsTotal || 0; accum.taps += m.tapsTotal || 0; accum.extra += m.extraTapsTotal || 0; accum.doubles += m.doubleClicksTotal || 0;
    });
    function wmean(items) { if (!items.length) return null; const w = sum(items.map(function (x) { return x.w; })); return w ? round(sum(items.map(function (x) { return x.v * x.w; })) / w, 2) : null; }
    agg.trialsWithMicro = accum.micro; agg.pointerTypeCounts = accum.types; agg.pathRatioMean = wmean(accum.pathRatio);
    agg.meanSpeedMean = wmean(accum.speed); agg.maxSpeedMax = accum.maxSpeed.length ? round(Math.max.apply(null, accum.maxSpeed), 3) : null;
    agg.stopsTotal = accum.stops; agg.stopsPerTrial = accum.micro ? round(accum.stops / accum.micro, 2) : null;
    agg.hoverMsMean = wmean(accum.hover); agg.preClickPauseMsMean = wmean(accum.pause); agg.pressMsMean = wmean(accum.press);
    agg.tapsTotal = accum.taps; agg.extraTapsTotal = accum.extra; agg.doubleClicksTotal = accum.doubles;
    agg.targetEntriesMean = wmean(accum.entries); agg.keyboardTrials = keys.reduce(function (acc, k) { return acc + ((tasks[k].micro && tasks[k].micro.keyboardTrials) || 0); }, 0);
    agg.pointerSamplesMean = wmean(keys.map(function (k) { return tasks[k].micro && isNum(tasks[k].micro.pointerSamplesMean) ? { v: tasks[k].micro.pointerSamplesMean, w: tasks[k].micro.trialsWithMicro || 1 } : null; }).filter(Boolean));
    agg.samplingIntervalMsMean = wmean(keys.map(function (k) { return tasks[k].micro && isNum(tasks[k].micro.samplingIntervalMsMean) ? { v: tasks[k].micro.samplingIntervalMsMean, w: tasks[k].micro.trialsWithMicro || 1 } : null; }).filter(Boolean));

    // 按输入方式分开统计（鼠标 / 触摸 / 键盘…）
    const byPointerType = {};
    keys.forEach(function (k) {
      const rec = (session.tasks && session.tasks[k]) || {};
      (rec.trials || []).forEach(function (t) {
        if (!t || !t.micro) return; const pt = t.micro.pointerType || 'none';
        if (!byPointerType[pt]) byPointerType[pt] = { trialCount: 0, correct: 0, errors: 0, commissions: 0, extraTapTrials: 0, pathRatios: [], pauses: [], presses: [], samples: [], intervals: [] };
        const b = byPointerType[pt]; b.trialCount += 1; if (t.correct === true) b.correct += 1; else b.errors += 1; b.commissions += isNum(t.commissions) ? t.commissions : 0;
        if (isNum(t.micro.extraTaps) && t.micro.extraTaps > 0) b.extraTapTrials += 1;
        if (isNum(t.micro.pathRatio)) b.pathRatios.push(t.micro.pathRatio); if (isNum(t.micro.preClickPauseMs)) b.pauses.push(t.micro.preClickPauseMs); if (isNum(t.micro.pressMs)) b.presses.push(t.micro.pressMs); if (isNum(t.micro.pointerSamples)) b.samples.push(t.micro.pointerSamples); if (isNum(t.micro.samplingIntervalMs)) b.intervals.push(t.micro.samplingIntervalMs);
      });
    });
    Object.keys(byPointerType).forEach(function (pt) {
      const b = byPointerType[pt];
      byPointerType[pt] = { trialCount: b.trialCount, accuracy: pctFrac(b.correct, b.trialCount), errorRate: pctFrac(b.errors, b.trialCount), commissionRate: pctFrac(b.commissions, b.trialCount), extraTapRate: pctFrac(b.extraTapTrials, b.trialCount), pathRatioMean: b.pathRatios.length ? round(mean(b.pathRatios), 2) : null, preClickPauseMsMean: b.pauses.length ? round(mean(b.pauses), 1) : null, pressMsMean: b.presses.length ? round(mean(b.presses), 1) : null, pointerSamplesMean: b.samples.length ? round(mean(b.samples), 1) : null, samplingIntervalMsMean: b.intervals.length ? round(mean(b.intervals), 1) : null };
    });
    // 切屏 / 失焦与切回后前 3 个试次
    let tabSwitches = 0, windowBlurs = 0, awayMs = 0; const switchedTrials = [], otherTrials = [];
    keys.forEach(function (k) {
      const rec = (session.tasks && session.tasks[k]) || {}; const c = safeObj(rec.context);
      tabSwitches += isNum(c.tabSwitches) ? c.tabSwitches : 0; windowBlurs += isNum(c.windowBlurs) ? c.windowBlurs : 0; awayMs += isNum(c.awayMs) ? c.awayMs : 0;
      (rec.trials || []).forEach(function (t) { if (t && t.afterSwitch === true) switchedTrials.push(t); else if (t) otherTrials.push(t); });
    });
    const accOf = function (arr) { const c = arr.filter(function (t) { return t.correct === true; }).length; return arr.length ? round(c / arr.length, 4) : null; };
    const medRt = function (arr) { const v = validRts(arr); return v.length ? round(median(v), 1) : null; };
    const switchReport = { switchCount: tabSwitches + windowBlurs, tabSwitches: tabSwitches, windowBlurs: windowBlurs, awayMs: round(awayMs, 0), afterSwitchTrialCount: switchedTrials.length, afterSwitchAccuracy: accOf(switchedTrials), otherAccuracy: accOf(otherTrials), afterSwitchRtMedian: medRt(switchedTrials), otherRtMedian: medRt(otherTrials), deltaAccuracy: isNum(accOf(switchedTrials)) && isNum(accOf(otherTrials)) ? round(accOf(switchedTrials) - accOf(otherTrials), 4) : null, deltaRtMs: isNum(medRt(switchedTrials)) && isNum(medRt(otherTrials)) ? round(medRt(switchedTrials) - medRt(otherTrials), 1) : null };
    const valid = keys.map(function (k) { return tasks[k]; }).filter(function (t) { return t.validity.status === 'valid'; });
    const tags = [];
    const rtTasks = valid.filter(function (t) { return t.key !== 'time_estimation' && t.key !== 'working_memory' && t.key !== 'delay_wait' && t.rt.n >= 12; });
    const medOfMeds = median(rtTasks.map(function (t) { return t.rt.median; }).filter(isNum));
    const avgErr = mean(rtTasks.map(function (t) { return t.commissionRate || 0; }).filter(isNum));
    const avgAcc = mean(rtTasks.map(function (t) { return t.accuracy; }).filter(isNum));
    if (isNum(medOfMeds) && medOfMeds < 380 && isNum(avgErr) && avgErr >= 0.10) tags.push({ label: '快速作答伴较多错误', description: '反应启动较快，同时出现较多误答 / 抢答。需结合准确性一起看，并不代表“更冲动”，更可能提示速度—准确权衡或规则理解问题。', evidence: ['RT 中位的任务中位约 ' + Math.round(medOfMeds) + ' ms', '有效任务平均 commissionRate ' + pct(avgErr) + '（各任务口径见分母表）'] });
    if (isNum(medOfMeds) && medOfMeds > 600 && isNum(avgAcc) && avgAcc >= 0.85 && rtTasks.every(function (t) { return !isNum(t.rt.cv) || t.rt.cv <= 0.30; })) tags.push({ label: '相对较慢但稳定', description: '花更多时间检查后作答，且本次有效任务正确率较高、RT 波动较小。', evidence: ['RT 中位的任务中位约 ' + Math.round(medOfMeds) + ' ms', '有效任务平均正确率 ' + pct(avgAcc)] });
    const declineTask = valid.find(function (t) { return t.key !== 'time_estimation' && t.key !== 'delay_wait' && ((isNum(t.fatigue.accuracyChange) && t.fatigue.accuracyChange <= -0.15) || (t.fatigue.rtSlopeMsPerTrial > 0 && isNum(t.rt.mean) && t.rt.mean > 0 && t.fatigue.rtSlopeMsPerTrial * (t.total / 3) / t.rt.mean > 0.12)); });
    if (declineTask) tags.push({ label: '前后段波动', description: '任务后段的正确率或速度较前段有下降，可能来自练习效应、策略变化（速度—准确率权衡）或疲劳，本次无法区分；不表示“能力下降”。', evidence: [declineTask.label + '：后段相对前段准确率变化 ' + (declineTask.fatigue.accuracyChange === null ? '—' : Math.round(declineTask.fatigue.accuracyChange * 100) + '%') + '，RT 斜率 ' + (declineTask.fatigue.rtSlopeMsPerTrial === null ? '—' : declineTask.fatigue.rtSlopeMsPerTrial + ' ms/试次')] });
    if (isNum(switchReport.deltaAccuracy) && switchReport.deltaAccuracy <= -0.15 || isNum(switchReport.deltaRtMs) && switchReport.deltaRtMs >= 100) tags.push({ label: '切回后恢复偏慢', description: '切回页面后的前 3 个正式试次表现较其他试次更慢或更易出错；样本有限，仅作观察。', evidence: ['切回后准确率 ' + pct(switchReport.afterSwitchAccuracy) + ' vs 其他 ' + pct(switchReport.otherAccuracy), '切回后 RT 中位 ' + fmtMs(switchReport.afterSwitchRtMedian) + ' vs 其他 ' + fmtMs(switchReport.otherRtMedian)] });
    if (isNum(agg.preClickPauseMsMean) && agg.preClickPauseMsMean >= 250 || isNum(agg.pressMsMean) && agg.pressMsMean >= 140) tags.push({ label: '点击前停顿较长', description: '点击前停顿或按压保持时间相对较长，可能反映更谨慎的操作风格。样本有限。', evidence: ['点击前微停顿均值 ' + (isNum(agg.preClickPauseMsMean) ? Math.round(agg.preClickPauseMsMean) + ' ms' : '—'), '按压时长均值 ' + (isNum(agg.pressMsMean) ? Math.round(agg.pressMsMean) + ' ms' : '—')] });
    if (isNum(agg.pathRatioMean) && agg.pathRatioMean <= 1.15 && isNum(agg.meanSpeedMean) && agg.meanSpeedMean >= 0.5 && (!isNum(agg.preClickPauseMsMean) || agg.preClickPauseMsMean < 200)) tags.push({ label: '指针移动较直接', description: '指针路径较直接、速度较快，停留犹豫较少。', evidence: ['路径长度比均值 ' + agg.pathRatioMean, '平均移动速度 ' + agg.meanSpeedMean + ' px/ms'] });
    const vs = tasks.visual_search;
    if (vs && vs.validity.status === 'valid' && isNum(vs.micro.pathRatioMean) && vs.micro.pathRatioMean > 1.5) tags.push({ label: '逐项搜索', description: '网格中移动、回看或进入目标区的次数较多，可能反映逐项扫描的搜索策略。', evidence: ['视觉搜索路径比均值 ' + vs.micro.pathRatioMean, '平均目标区进入次数 ' + (isNum(vs.micro.targetEntriesMean) ? vs.micro.targetEntriesMean : '—')] });
    if (!tags.length) tags.push({ label: '未达到描述性标签阈值', description: '人的操作方式会随任务、设备和状态变化；这不是稳定的人格分类或诊断。', evidence: ['未达到上述描述性标签阈值'] });
    return { aggregate: agg, byPointerType: byPointerType, switch: switchReport, styleTags: tags.slice(0, 4) };
  }

  function buildDeidentifiedPayload(session, report) {
    const pre = session.preState || {}; const post = session.postState || {};
    function stateBand(value, cuts) { if (!isNum(value)) return 'unknown'; for (let i = 0; i < cuts.length; i++) if (value <= cuts[i]) return i === 0 ? 'low' : i === cuts.length - 1 ? 'high' : 'mid'; return 'high'; }
    const tasks = {};
    Object.keys(report.tasks || {}).forEach(function (k) {
      const t = report.tasks[k];
      tasks[k] = {
        validity: t.validity.status, total: t.total, rawTotal: t.rawTotal, warmupExcluded: t.warmupExcluded, accuracy: t.accuracy,
        rt: { n: t.rt.n, mean: t.rt.mean, median: t.rt.median, sd: t.rt.sd, cv: t.rt.cv },
        denominators: { rows: (t.denominators && t.denominators.rows || []).map(function (r) { return { key: r.key, label: r.label, numerator: r.numerator, denominator: r.denominator, rate: r.rate, ci95: r.ci95, band: r.band, definition: r.definition }; }) },
        bands: (t.bands || []).map(function (b) { return { key: b.key, label: b.label, value: b.value, band: b.band }; }),
        slowTailRatio: t.slowTail && t.slowTail.ratio !== undefined ? t.slowTail.ratio : null,
        windows: (t.windows || []).map(function (w) { return { key: w.key, total: w.total, accuracy: w.accuracy, rtMean: w.rtMean }; }),
        fatigue: { rtSlopeMsPerTrial: t.fatigue.rtSlopeMsPerTrial, accuracyChange: t.fatigue.accuracyChange },
        errors: { count: t.errors.count, maxConsecutiveErrors: t.errors.maxConsecutiveErrors, meanRecoveryTrials: t.errors.meanRecoveryTrials, slowingMs: t.errors.slowingMs },
        taskSpecific: t.taskSpecific,
        micro: { pointerTypes: t.micro.pointerTypeCounts, pathRatioMean: t.micro.pathRatioMean, stopsPerTrial: t.micro.stopsPerTrial, preClickPauseMsMean: t.micro.preClickPauseMsMean, pressMsMean: t.micro.pressMsMean, extraTapsTotal: t.micro.extraTapsTotal, doubleClicksTotal: t.micro.doubleClicksTotal }
      };
    });
    const domains = report.selfReport.domains.map(function (d) { return { key: d.key, label: d.label, mean: d.mean, frequentCount: d.frequentCount, itemCount: d.itemCount, ratio: d.ratio, elevated: d.elevated }; });
    return {
      schemaVersion: VERSION, mode: session.mode, ageBand: Data.ageBand(session.profile.age),
      validity: { status: report.validity.status, counts: report.validity.counts, flags: report.validity.flags.map(function (f) { return { code: f.code, severity: f.severity, scope: f.scope }; }) },
      tasks: tasks,
      microSummary: { aggregate: report.micro.aggregate, byPointerType: report.micro.byPointerType, switch: report.micro.switch, styleTags: report.micro.styleTags.map(function (t) { return t.label; }) },
      selfReport: { domains: domains, impactTotal: report.selfReport.impactTotal, impactConcern: report.selfReport.impactConcern, selfConcern: report.selfReport.selfConcern, coreElevated: report.selfReport.coreElevated, relatedElevated: report.selfReport.relatedElevated, onset: report.selfReport.onset, postState: postStateValid(post) ? { effort: post.effort, motivation: post.motivation, distraction: post.distraction, guessing: post.guessing } : null },
      ecology: safeObj(report.selfReport.ecology),
      strengths: report.strengths.filter(function (s) { return s.source === 'user'; }).map(function (s) { return s.label; }),
      timing: report.timing ? { activeMs: report.timing.activeMs, awayMs: report.timing.awayMs, spanMs: report.timing.spanMs, pausedMs: report.timing.pausedMs } : null,
      preState: {
        ageBand: Data.ageBand(session.profile.age), sleepBand: !isNum(pre.sleepHours) ? 'unknown' : pre.sleepHours < 5 ? 'under_5h' : pre.sleepHours < 6 ? '5_6h' : pre.sleepHours < 7 ? '6_7h' : pre.sleepHours < 8 ? '7_8h' : '8h_plus',
        fatigue: stateBand(pre.fatigue, [3, 6, 10]), stress: stateBand(pre.stress, [3, 6, 10]), distraction: stateBand(pre.distraction, [3, 6, 10]),
        caffeine: isNum(pre.caffeine) ? (pre.caffeine >= 2 ? 'high' : pre.caffeine === 1 ? 'one' : 'none') : 'unknown', environment: pre.environment || 'unknown',
        medication: pre.medication || 'unknown', inputMethod: pre.inputMethod || 'unknown'
      },
      constraints: Data.DEID_CONSTRAINTS.slice()
    };
  }

  function buildReport(session, history) {
    const selfOnlySession = !!(session.setupFlags && session.setupFlags.selfReportOnly);
    const activeKeys = selfOnlySession ? [] : (Array.isArray(session.taskOrder) && session.taskOrder.length ? session.taskOrder.slice() : Data.activeTaskKeys(session.mode));
    const tasks = {};
    activeKeys.forEach(function (key) { const rec = session.tasks && session.tasks[key]; if (rec && rec.status === 'done') tasks[key] = summarizeTask(key, rec, session.mode); });
    const validity = buildValidity(session, tasks, activeKeys);
    const timing = buildTimingSummary(session);
    if (timing.provided && (timing.inconsistent || timing.limitExceeded)) {
      validity.flags.push({ code: timing.inconsistent ? 'timing_inconsistent' : 'session_time_limit', scope: 'session', label: timing.inconsistent ? '计时记录不一致（数据无效）' : '会话有效作答时间超限（数据无效）', detail: timing.inconsistent ? '有效作答、离开失焦与总跨度的记录互相矛盾或异常，本次不解释表现，请稳定前台重测。' : '本次会话的有效作答时间超过上限，已标记为需重测；请改天在稳定状态重新开始。', severity: 'invalid' });
      validity.status = 'invalid'; validity.label = VALIDITY_META.invalid.label; validity.note = VALIDITY_META.invalid.note;
    }
    const selfReport = summarizeSelfReport(session.selfReport || {}, session.mode); selfReport.ecology = safeObj(session.selfReport && session.selfReport.ecology);
    const postState = postStateValid(session.postState) ? { effort: session.postState.effort, motivation: session.postState.motivation, distraction: session.postState.distraction, guessing: session.postState.guessing, completedAt: session.postState.completedAt || null } : null;
    const report = {
      generatedAt: new Date().toISOString(), version: VERSION, rulesVersion: RULES_VERSION, protocolVersion: session.protocol && session.protocol.id || Data.PROTOCOL_VERSION || 'v3-validity-3.0.1', timing: timing,
      validity: validity, tasks: tasks, micro: buildMicroReport(tasks, session), selfReport: selfReport, postState: postState,
      strengths: [], alternativeExplanations: [], clinicianQuestions: [], practicalExperiments: [], technical: buildTechnical()
    };
    report.alternativeExplanations = buildAlternativeExplanations(session, selfReport, report.micro.switch);
    report.overall = buildOverall(report);
    report.baseline = buildBaseline(session, tasks, validity, postState);
    report.strengths = buildStrengths(selfReport, tasks, session.preState);
    report.clinicianQuestions = buildQuestions(report);
    report.practicalExperiments = buildExperiments(report);
    // 趋势中当前 session 的指标需要从刚构建的报告读取；buildReport 调用后 app 也会把 report 挂回 active.report。
    session.report = report; session.timing = timing;
    report.trends = buildTrends(session, history || [], report);
    report.deidentifiedPayload = buildDeidentifiedPayload(session, report);
    return report;
  }

  return {
    VERSION: VERSION, RULES_VERSION: RULES_VERSION, VALIDITY_META: VALIDITY_META,
    round: round, mean: mean, median: median, sd: sd, pct: pct, fmtMs: fmtMs, fmtDuration: fmtDuration, clamp01: clamp01,
    validRts: validRts, rtStatsOf: rtStatsOf, groupStats: groupStats, windowsOf: windowsOf, binsOf: binsOf, slowTailOf: slowTailOf, errorsOf: errorsOf, fatigueOf: fatigueOf, aggregateMicro: aggregateMicro,
    wilsonInterval: wilsonInterval, denominatorsOf: denominatorsOf, makeBands: makeBands, taskSpecificOf: taskSpecificOf,
    evaluateTaskValidity: evaluateTaskValidity, summarizeTask: summarizeTask, summarizeSelfReport: summarizeSelfReport, postStateValid: postStateValid,
    stateFlagList: stateFlagList, buildValidity: buildValidity, buildBaseline: buildBaseline, buildOverall: buildOverall,
    buildAlternativeExplanations: buildAlternativeExplanations, buildStrengths: buildStrengths, buildQuestions: buildQuestions, buildExperiments: buildExperiments,
    buildTechnical: buildTechnical, buildTrends: buildTrends, buildMicroReport: buildMicroReport, buildDeidentifiedPayload: buildDeidentifiedPayload, buildReport: buildReport, taskTimingOf: taskTimingOf, buildTimingSummary: buildTimingSummary
  };
});
