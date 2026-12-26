/* 澄明 v3 · 内置标准版演示数据（确定性生成；非真实用户；不写入测评记录）
 * v3：9 任务扩样、自适应 WM、完整协议字段（练习门槛 / 理解检查 / 注意力确认）、状态与环境元数据。
 */
(function (global) {
  'use strict';
  const V2 = global.ADHDV2 = global.ADHDV2 || {};
  const Data = V2.Data, Metrics = V2.Metrics;

  function makeDemoSession() {
    const now = new Date();
    const completedAt = now.toISOString();
    const createdAt = new Date(now.getTime() - 24 * 60000 - 36000).toISOString();
    const rng = Data.mulberry32(20261224);
    const r1 = function (a, b, d) { const v = a + rng() * (b - a); return d === undefined ? Math.round(v) : Math.round(v * Math.pow(10, d)) / Math.pow(10, d); };
    const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    const rtAround = function (base, amp) { return Math.round(base + (rng() * 2 - 1) * amp); };
    function micro(opts) {
      opts = opts || {};
      if (opts.keyboard) return { pointerType: 'keyboard', pathLength: 0, straightDistance: 0, pathRatio: null, meanSpeed: null, maxSpeed: null, stops: 0, targetEntries: null, targetExits: null, hoverMs: null, preClickPauseMs: null, pressMs: null, taps: 0, extraTaps: 0, doubleClicks: 0, keyboardResponded: true, pointerSamples: 0, samplingIntervalMs: null };
      if (opts.none) return { pointerType: 'none', pathLength: 0, straightDistance: 0, pathRatio: null, meanSpeed: null, maxSpeed: null, stops: 0, targetEntries: null, targetExits: null, hoverMs: null, preClickPauseMs: null, pressMs: null, taps: 0, extraTaps: 0, doubleClicks: 0, keyboardResponded: false, pointerSamples: 0, samplingIntervalMs: null };
      const target = !!opts.zone;
      const entries = target ? r1(1, 3) : null;
      return {
        pointerType: 'mouse', pathLength: r1(120, 520, 1), straightDistance: r1(85, 360, 1), pathRatio: r1(1.04, 1.58, 2), meanSpeed: r1(0.36, 1.08, 3), maxSpeed: r1(1.2, 2.5, 2), stops: r1(0, 2),
        targetEntries: entries, targetExits: target ? Math.max(0, entries - 1) : null, hoverMs: target ? r1(35, 260, 1) : null,
        preClickPauseMs: r1(35, 240, 1), pressMs: r1(66, 142, 1), taps: 1, extraTaps: 0, doubleClicks: 0, keyboardResponded: false,
        pointerSamples: r1(18, 34), samplingIntervalMs: r1(16.4, 19.2, 1)
      };
    }
    function timing(over) { return Object.assign({ isiPlannedMs: 550, isiActualMs: 560, stimulusDurationMs: null, responseWindowMs: null, trialDurationMs: 1000, trialStartedAtPerfMs: 0 }, over || {}); }
    function makeTrajectory(trialIndex, condition, outcome, rt, zone) {
      const z = zone || { x: 0.64, y: 0.32, w: 0.14, h: 0.2 }; let x = 0.14 + rng() * 0.16, y = 0.7 + rng() * 0.12;
      const tx = z.x + z.w / 2, ty = z.y + z.h / 2; const samples = [[0, +x.toFixed(3), +y.toFixed(3)]];
      for (let i = 1; i <= 22; i++) { const f = i / 22; x = x + (tx - x) * 0.22 + (rng() - 0.5) * 0.055; y = y + (ty - y) * 0.22 + (rng() - 0.5) * 0.055; samples.push([Math.round(i * (rt || 500) / 22), +clamp(x, 0.03, 0.97).toFixed(3), +clamp(y, 0.05, 0.95).toFixed(3)]); }
      samples[samples.length - 1] = [Math.round(rt || 500), +(z.x + z.w / 2).toFixed(3), +(z.y + z.h / 2).toFixed(3)];
      return { trialIndex: trialIndex, condition: condition, outcome: outcome, rt: rt || null, aspect: 1.7, targetZone: z, samples: samples };
    }
    function context(durationMs) { const span = Math.round(durationMs || 0); const active = Math.round(span * 0.82); return { tabSwitches: 0, windowBlurs: 0, awayMs: 0, activeMs: active, spanMs: span, pausedMs: Math.max(0, span - active), afterSwitchTrials: [] }; }
    const tasks = {};
    let offset = 0;
    function record(key, seed, trials, trajectories, durationMs) {
      const start = new Date(now.getTime() - 24 * 60000 - 36000 + offset * 1000).toISOString(); offset += Math.round(durationMs / 1000) + 2;
      const cfg = Data.taskConfig(key, 'standard'); const main = cfg ? cfg.main : trials.length;
      return {
        key: key, seed: seed, status: 'done', startedAt: start, completedAt: start, durationMs: durationMs, protocolVersion: Data.PROTOCOL_VERSION || 'v3-validity-3.0.1',
        practiceCompleted: true, practiceAttempts: 1, practiceAccuracy: Math.max(0.6, Math.min(1, (cfg && cfg.practiceGate || 0.6) + 0.2)), practiceGatePassed: true,
        ruleCheck: { passed: true, attempts: 2, failures: 0, questionCount: 2, passedAt: start },
        attentionChecks: main >= 12 ? [{ afterTrial: Math.floor(main / 2), attempts: 1, failures: 0, passed: true }] : [],
        trials: trials, trajectories: trajectories || [], context: context(durationMs)
      };
    }
    function baseTrial(over) {
      return Object.assign({ task: '', condition: '', correct: false, outcome: 'hit', responded: false, rt: null, omission: false, commissions: 0, afterSwitch: false, micro: micro(), extra: {}, timing: timing() }, over || {});
    }

    /* 01 简单反应时（40） */
    (function () {
      const seed = 31001; const plan = Data.makePlan('simple_rt', 'standard', seed); const trials = [];
      plan.forEach(function (p, i) {
        if (i === 16) { trials.push(baseTrial({ index: i + 1, task: 'simple_rt', condition: p.condition, correct: false, outcome: 'omission', responded: false, rt: null, omission: true, commissions: 0, micro: micro({ none: true }), extra: { earlyClicks: 0, earlyClicksWithin300ms: 0 }, timing: timing({ stimulusDurationMs: 1300, responseWindowMs: 1300, trialDurationMs: 2600 }) })); return; }
        const rt = rtAround(345 + (i % 9) * 6, 46); const early = i === 29 ? 1 : 0;
        trials.push(baseTrial({ index: i + 1, task: 'simple_rt', condition: p.condition, correct: true, outcome: 'hit', responded: true, rt: rt, commissions: early, micro: micro({ zone: true }), extra: { earlyClicks: early, earlyClicksWithin300ms: early, earlyClickGapsMs: early ? [-120] : [] }, timing: timing({ stimulusDurationMs: rt, responseWindowMs: 1300, trialDurationMs: 2200 + rt }) }));
      });
      tasks.simple_rt = record('simple_rt', seed, trials, [makeTrajectory(2, 'target', 'hit', 370), makeTrajectory(6, 'target', 'hit', 356)], 110000);
    })();

    /* 02 Go / No-Go（100，No-Go 24 = 24%） */
    (function () {
      const seed = 31002; const plan = Data.makePlan('go_nogo', 'standard', seed); const trials = []; let goSeen = 0, nogoSeen = 0;
      plan.forEach(function (p, i) {
        const kind = p.condition; let correct, outcome, responded, rt = null, omission = false, commissions = 0, m = micro({ zone: kind === 'go' });
        if (kind === 'go') {
          goSeen += 1;
          if (goSeen === 13 || goSeen === 41) { correct = false; outcome = 'omission'; responded = false; omission = true; m = micro({ none: true }); }
          else { correct = true; outcome = 'hit'; responded = true; rt = rtAround(408 + (i % 5) * 7, 55); }
        } else {
          nogoSeen += 1;
          if (nogoSeen === 6) { correct = false; outcome = 'commission'; responded = true; rt = 388; commissions = 1; m = micro({ zone: false }); }
          else { correct = true; outcome = 'correct_rejection'; responded = false; m = micro({ none: true }); }
        }
        trials.push(baseTrial({ index: i + 1, task: 'go_nogo', condition: kind, correct: correct, outcome: outcome, responded: responded, rt: responded ? rt : null, omission: omission, commissions: commissions, micro: m, extra: { earlyClicks: 0, earlyClicksWithin300ms: 0 }, timing: timing({ isiPlannedMs: 580, isiActualMs: 590, stimulusDurationMs: responded ? (kind === 'go' ? rt : 388) : 900, responseWindowMs: 900, trialDurationMs: 1900 }) }));
      });
      tasks.go_nogo = record('go_nogo', seed, trials, [makeTrajectory(1, 'go', 'hit', 390, { x: 0.42, y: 0.3, w: 0.15, h: 0.24 })], 246000);
    })();

    /* 03 SART（80，No-Go 20 = 25%） */
    (function () {
      const seed = 31003; const plan = Data.makePlan('sart', 'standard', seed); const trials = []; let goSeen = 0, nogoSeen = 0;
      plan.forEach(function (p, i) {
        const kind = p.condition; let correct, outcome, responded, rt = null, omission = false, commissions = 0;
        if (kind === 'go') {
          goSeen += 1;
          if (goSeen === 22) { correct = false; outcome = 'omission'; responded = false; omission = true; }
          else { correct = true; outcome = 'hit'; responded = true; rt = rtAround(423 + (i % 4) * 7, 54); }
        } else {
          nogoSeen += 1;
          if (nogoSeen === 4) { correct = false; outcome = 'commission'; responded = true; rt = 441; commissions = 1; }
          else { correct = true; outcome = 'correct_rejection'; responded = false; }
        }
        trials.push(baseTrial({ index: i + 1, task: 'sart', condition: kind, correct: correct, outcome: outcome, responded: responded, rt: responded ? rt : null, omission: omission, commissions: commissions, micro: responded ? micro() : micro({ none: true }), extra: { digit: p.digit, earlyClicks: 0, earlyClicksWithin300ms: 0 }, timing: timing({ stimulusDurationMs: 520, responseWindowMs: 1100, trialDurationMs: 1100 }) }));
      });
      tasks.sart = record('sart', seed, trials, [makeTrajectory(2, 'go', 'hit', 430, { x: 0.38, y: 0.3, w: 0.22, h: 0.25 })], 106000);
    })();

    /* 04 Flanker（48，24 一致 / 24 不一致） */
    (function () {
      const seed = 31004; const plan = Data.makePlan('flanker', 'standard', seed); const trials = []; let incSeen = 0, incWrong = 0;
      plan.forEach(function (p, i) {
        const con = p.congruency; let rt, correct = true, outcome = 'hit', commissions = 0, answer = p.direction; let m = micro({ keyboard: i % 6 === 0, zone: true });
        if (con === 'congruent') rt = rtAround(458 + (i % 4) * 7, 44);
        else { incSeen += 1; rt = rtAround(571 + (i % 4) * 8, 51); if (incSeen === 6 || incSeen === 14) { incWrong += 1; correct = false; outcome = 'incorrect'; commissions = 1; answer = p.direction === 'left' ? 'right' : 'left'; rt = rtAround(593, 25); } }
        trials.push(baseTrial({ index: i + 1, task: 'flanker', condition: con, correct: correct, outcome: outcome, responded: true, rt: rt, omission: false, commissions: commissions, micro: m, extra: { direction: p.direction, answer: answer, earlyClicks: 0, earlyClicksWithin300ms: 0 }, timing: timing({ isiPlannedMs: 600, isiActualMs: 610, stimulusDurationMs: rt, responseWindowMs: 1500, trialDurationMs: 1700 }) }));
      });
      tasks.flanker = record('flanker', seed, trials, [makeTrajectory(2, 'congruent', 'hit', 470, { x: 0.25, y: 0.66, w: 0.22, h: 0.16 })], 103000);
    })();

    /* 05 视觉搜索（24：18 有目标 / 6 无目标；集合 8/16 各 12） */
    (function () {
      const seed = 31005; const plan = Data.makePlan('visual_search', 'standard', seed); const trials = []; let presentSeen = 0, absentSeen = 0;
      plan.forEach(function (p, i) {
        const z = p.targetCell !== null ? { x: (p.targetCell % 4) * 0.25 + 0.06, y: Math.floor(p.targetCell / 4) * 0.25 + 0.16, w: 0.13, h: 0.13 } : null;
        let correct = true, outcome = 'hit', responded = true, rt = r1(p.setSize === 16 ? 2250 : 1650, p.setSize === 16 ? 3200 : 2300), omission = false, commissions = 0, selCell = p.targetCell, selAbsent = !p.present, m = micro({ zone: !!z });
        if (p.present) {
          presentSeen += 1; 
          if (presentSeen === 8) { correct = false; outcome = 'omission'; responded = false; rt = null; omission = true; commissions = 0; selCell = null; selAbsent = false; m = micro({ none: true }); }
          else { selCell = p.targetCell; selAbsent = false; }
        } else {
          absentSeen += 1;
          if (absentSeen === 3) { correct = false; outcome = 'commission'; commissions = 1; selAbsent = false; selCell = p.layout.findIndex(function (v) { return v === 'distractor'; }); rt = 2860; }
          else { selCell = null; selAbsent = true; }
        }
        trials.push(baseTrial({ index: i + 1, task: 'visual_search', condition: p.condition, correct: correct, outcome: outcome, responded: responded, rt: responded ? rt : null, omission: omission, commissions: commissions, micro: m, extra: { present: p.present, setSize: p.setSize, targetCell: p.present ? p.targetCell : null, selectedCell: selCell, selectedAbsent: selAbsent }, timing: timing({ isiPlannedMs: 540, isiActualMs: 545, stimulusDurationMs: responded ? rt : 8000, responseWindowMs: 8000, trialDurationMs: 9000 }) }));
      });
      tasks.visual_search = record('visual_search', seed, trials, [makeTrajectory(1, plan[0].condition, 'hit', 2340, { x: 0.58, y: 0.28, w: 0.13, h: 0.14 })], 145000);
    })();

    /* 06 时间估计（15：3s/6s/10s 各 5 次） */
    (function () {
      const seed = 31006; const plan = Data.makePlan('time_estimation', 'standard', seed); const ratios = [1.08, 0.88, 0.92, 1.1, 0.78, 1.16, 0.84, 0.97, 1.24, 1.14, 0.72, 1.02, 0.9, 1.08, 0.86];
      const trials = plan.map(function (p, i) {
        const produced = Math.round(p.targetMs * ratios[i] + (rng() - 0.5) * 260); const err = produced - p.targetMs; const rel = Math.abs(err) / p.targetMs; const within = rel <= 0.25;
        return baseTrial({ index: i + 1, task: 'time_estimation', condition: p.condition, correct: within, outcome: within ? 'hit' : 'incorrect', responded: true, rt: produced, omission: false, commissions: within ? 0 : 1, micro: micro({ zone: false }), extra: { targetMs: p.targetMs, originalTargetMs: p.targetMs, producedMs: produced, errorMs: err, absErrorMs: Math.abs(err), absRelError: Math.round(rel * 10000) / 10000, withinTolerance: within, started: true }, timing: timing({ stimulusDurationMs: null, responseWindowMs: Math.round(p.targetMs * 1.8), trialDurationMs: produced + 800 }) });
      });
      tasks.time_estimation = record('time_estimation', seed, trials, [makeTrajectory(1, plan[0].condition, 'hit', plan[0].targetMs, { x: 0.38, y: 0.72, w: 0.24, h: 0.16 })], 142000);
    })();

    /* 07 工作记忆：自适应 span，约 70–80% 正确率，非天花板 */
    (function () {
      const seed = 31007; const plan = Data.makePlan('working_memory', 'standard', seed); const cfg = Data.taskConfig('working_memory', 'standard').adaptive; const pattern = [true, true, true, true, false, true, true, false, true, true, false, true, true, true, true, false, true, true];
      let span = cfg.start, streak = 0; const trials = [];
      plan.forEach(function (p, i) {
        const usedSpan = span; const digits = Data.wmDigitsFor(seed, i, usedSpan); const good = pattern[i];
        let selected, outcome, correct, omission = false, commissions = 0, timedOut = false, rt;
        if (good) { selected = digits.slice(); outcome = 'hit'; correct = true; rt = r1(2300, 4100); }
        else if (i === 4) { selected = digits.slice(0, Math.max(1, usedSpan - 1)); outcome = 'omission'; correct = false; omission = true; timedOut = true; commissions = 0; rt = 25000; }
        else { selected = digits.slice(); let pos = usedSpan - 1; selected[pos] = selected[pos] === 9 ? 0 : selected[pos] + 1; outcome = 'incorrect'; correct = false; commissions = 1; rt = r1(2200, 3600); }
        let posCorrect = 0; for (let k = 0; k < usedSpan; k++) if (selected[k] === digits[k]) posCorrect += 1;
        const wrongSelections = selected.filter(function (d, k) { return d !== digits[k]; }).length;
        trials.push(baseTrial({ index: i + 1, task: 'working_memory', condition: p.condition, correct: correct, outcome: outcome, responded: selected.length > 0, rt: rt, omission: omission, commissions: commissions, micro: micro(), extra: { adaptive: true, span: usedSpan, adaptiveNextSpan: null, presented: digits.slice(), selected: selected, positionCorrect: posCorrect, positionAccuracy: usedSpan ? posCorrect / usedSpan : 0, wrongSelections: wrongSelections, selectionRts: selected.map(function () { return r1(350, 720); }), timedOut: timedOut }, timing: timing({ stimulusDurationMs: Math.round(usedSpan * 830 + 450), responseWindowMs: 25000, trialDurationMs: Math.round(usedSpan * 830 + 450 + Math.min(rt, 9000)) }) }));
        if (correct) { streak += 1; if (streak >= cfg.stepUpAfter) { span = Math.min(cfg.max, usedSpan + 1); streak = 0; } } else { span = Math.max(cfg.min, usedSpan - 1); streak = 0; }
      });
      tasks.working_memory = record('working_memory', seed, trials, [makeTrajectory(1, 'adaptive', 'hit', 3200, { x: 0.34, y: 0.62, w: 0.3, h: 0.22 })], 206000);
    })();

    /* 08 任务切换（52：4 适应 + 48 计分，计分 24 切换 / 24 重复） */
    (function () {
      const seed = 31008; const plan = Data.makePlan('task_switching', 'standard', seed); const trials = []; let switchSeen = 0, repeatSeen = 0; const errorSwitch = new Set([2, 7]), errorRepeat = new Set([5]);
      plan.forEach(function (p, i) {
        const side = p.cue === 'color' ? (p.color === 'red' ? 'left' : 'right') : (p.shape === 'circle' ? 'left' : 'right');
        let isErr = false;
        if (!p.warmup) { if (p.switch) { if (errorSwitch.has(switchSeen)) isErr = true; switchSeen += 1; } else { if (errorRepeat.has(repeatSeen)) isErr = true; repeatSeen += 1; } }
        const answer = isErr ? (side === 'left' ? 'right' : 'left') : side;
        let rt = p.warmup ? rtAround(530, 30) : p.switch ? rtAround(604 + (i % 3) * 7, 40) : rtAround(487 + (i % 3) * 6, 36); if (isErr) rt = rtAround(570, 25);
        trials.push(baseTrial({ index: i + 1, task: 'task_switching', condition: p.condition, correct: !isErr, outcome: isErr ? 'incorrect' : 'hit', responded: true, rt: rt, omission: false, commissions: isErr ? 1 : 0, micro: micro({ keyboard: i % 7 === 1, zone: true }), extra: { cue: p.cue, switchFlag: !!p.switch, warmup: !!p.warmup, color: p.color, shape: p.shape, correctSide: side, answer: answer, earlyClicks: 0, earlyClicksWithin300ms: 0 }, timing: timing({ isiPlannedMs: 590, isiActualMs: 600, stimulusDurationMs: rt, responseWindowMs: 1600, trialDurationMs: 1900 }) }));
      });
      tasks.task_switching = record('task_switching', seed, trials, [makeTrajectory(2, 'repeat', 'hit', 490, { x: 0.28, y: 0.68, w: 0.2, h: 0.15 })], 99000);
    })();

    /* 09 延迟等待（可选，4） */
    (function () {
      const seed = 31009; const plan = Data.makePlan('delay_wait', 'standard', seed);
      const make = function (i, over, extraOver, tim) { return baseTrial(Object.assign({ index: i + 1, task: 'delay_wait', condition: 'wait', responded: false, extra: Object.assign({ delayMs: plan[i].delayMs }, extraOver || {}), timing: timing(tim) }, over)); };
      const trials = [
        make(0, { correct: true, outcome: 'hit', responded: true, rt: 350, omission: false, commissions: 0, micro: micro({ zone: true }) }, { earlyClicks: 0, earlyClicksWithin300ms: 0, abandoned: false, targetShown: true }, { stimulusDurationMs: 350, responseWindowMs: 1800, trialDurationMs: 4600 }),
        make(1, { correct: true, outcome: 'hit', responded: true, rt: 402, omission: false, commissions: 1, micro: micro({ zone: true }) }, { earlyClicks: 1, earlyClicksWithin300ms: 0, earlyClickGapsMs: [-900], abandoned: false, targetShown: true }, { stimulusDurationMs: 402, responseWindowMs: 1800, trialDurationMs: 7100 }),
        make(2, { correct: false, outcome: 'abandoned', responded: false, rt: null, omission: false, commissions: 0, micro: micro({ none: true }) }, { earlyClicks: 0, earlyClicksWithin300ms: 0, abandoned: true, targetShown: false }, { stimulusDurationMs: null, responseWindowMs: null, trialDurationMs: 2400 }),
        make(3, { correct: true, outcome: 'hit', responded: true, rt: 381, omission: false, commissions: 0, micro: micro({ zone: true }) }, { earlyClicks: 0, earlyClicksWithin300ms: 0, abandoned: false, targetShown: true }, { stimulusDurationMs: 381, responseWindowMs: 1800, trialDurationMs: 9100 })
      ];
      tasks.delay_wait = record('delay_wait', seed, trials, [makeTrajectory(1, 'wait', 'hit', 350, { x: 0.39, y: 0.3, w: 0.22, h: 0.26 })], 40000);
    })();

    const answers = {
      a1: 3, a2: 4, a3: 2, a4: 3, a5: 3, a6: 3, a7: 2, a8: 3, a9: 2,
      b1: 2, b2: 1, b3: 2, b4: 1, b5: 2, b6: 2, b7: 3, b8: 3, b9: 2,
      c1: 3, c2: 3, c3: 2, c4: 2, o1: 3, o2: 4, o3: 3, o4: 4, o5: 2, e1: 3, e2: 2, e3: 3, e4: 2
    };
    const impact = {
      work_study: { severity: 3, example: '周报和需要持续专注的任务总是拖到最后一晚；开会时容易漏掉后半段。' },
      relationship: { severity: 2, example: '聊天时会走神，想到别的事就打断对方；事后又容易反复自责。' },
      life_management: { severity: 2, example: '出门前经常找钥匙和手机；答应的小事需要靠提醒才能记住。' },
      finance: { severity: 2, example: '心情不好时会临时下单；账单和预算常常拖到最后才处理。' },
      health_routine: { severity: 2, example: '晚上刷视频很难停下来，第二天起床困难，运动计划也经常中断。' }
    };
    const postState = { effort: 8, motivation: 8, distraction: 5, guessing: 'none', completedAt: completedAt };
    const selfReport = {
      symptomAnswers: answers, impact: impact, onset: 'early',
      collateralNote: '（示例旁证）妈妈说小学时老师常反映我上课走神、作业漏做；旧同学记得我总忘带课本。',
      ecology: { lateNights: 2, doomscroll: 4, callOverruns: 3, lostOrForgot: 3, procrastination: 4, deadlineCrunch: 2, exerciseDays: 2, sleepVariabilityHours: 1.5 },
      strengths: ['创意产出', '危机后调整', '社交组织'], strengthNotes: '遇到喜欢的事情能研究很久；朋友说我总能把大家聚在一起；状态很差时也能慢慢找回节奏。',
      sectionDone: { symptoms: true, growth: true, ecology: true, strengths: true, impact: true, poststate: true }, completedAt: completedAt
    };

    const demo = {
      schemaVersion: Data.VERSION, appVersion: Data.VERSION, id: 'CM3-DEMO-0001', createdAt: createdAt, updatedAt: completedAt, completedAt: completedAt, status: 'completed', isDemo: true,
      profile: { name: '探索者', age: 27 }, profileKey: '探索者|27', mode: 'standard', consent: true,
      protocol: { id: Data.PROTOCOL_VERSION || 'v3-validity-3.0.1', rulesVersion: Data.RULES_VERSION, appVersion: Data.VERSION, taskOrderMode: 'fixed', taskOrderNote: '固定标准任务顺序（v3）' },
      seed: 31000, taskOrderMode: 'fixed', taskOrderSeed: null, taskOrder: Data.activeTaskKeys('standard').slice(), actualTaskOrder: Data.activeTaskKeys('standard').slice(),
      setupFlags: { selfReportOnly: false, exploratoryOnly: false, stateNonBaseline: false, stateGateChoice: 'none', stateGateTriggered: false, stateGateReason: '' },
      protocolDeviations: [],
      preState: { sleepHours: 7.5, fatigue: 5, caffeine: 1, stress: 5, distraction: 2, environment: 'quiet', medication: 'none', inputMethod: 'mouse', device: { primaryPointer: 'mouse', touchCapable: false, viewport: 'desktop' } },
      postState: postState,
      environment: { userAgent: 'Demo Agent (synthetic, not a real user)', language: 'zh-CN', timezone: 'Asia/Shanghai', screen: { width: 1440, height: 900, dpr: 1 }, refreshHz: 60, refreshSamples: 15, inputMethod: 'mouse', capturedAt: createdAt, device: { primaryPointer: 'mouse', touchCapable: false, viewport: 'desktop' } },
      tasks: tasks, selfReport: selfReport
    };
    const rep = Metrics.buildReport(demo, []);
    rep.generatedAt = completedAt; if (rep.trends) { rep.trends.attempts.forEach(function (a) { if (a.isCurrent) a.completedAt = completedAt; }); }
    demo.report = rep;
    return demo;
  }
  V2.makeDemoSession = makeDemoSession;
})(typeof window !== 'undefined' ? window : globalThis);
