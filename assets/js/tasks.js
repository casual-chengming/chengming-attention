/* 澄明 v2 · 任务实现（第一批：简单反应时、Go/No-Go、SART、Flanker）
 * 每个任务继承 V2.TaskBase；正式试次按统一结构输出：correct / outcome / rt / omission / commissions / extra / micro
 */
(function (global) {
  'use strict';
  const V2 = global.ADHDV2 = global.ADHDV2 || {};
  const Base = V2.TaskBase;
  const Data = V2.Data;
  const Metrics = V2.Metrics;
  const rnd = function (a, b) { return a + Math.random() * (b - a); };
  const round = Math.round;
  const max = Math.max;
  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function ruleContrast(active) {
    return '<div class="v3-rule-contrast" aria-label="SART 与 Go / No-Go 的规则对照"><p class="v3-rule-contrast__note">规则相反，操作也不同</p><div class="v3-rule-contrast__grid">' +
      '<article class="' + (active === 'go_nogo' ? 'is-current' : '') + '"><span>Go / No-Go · 看形状</span><b>圆形点，方形停</b><small>操作：点击舞台或按空格</small></article>' +
      '<article class="' + (active === 'sart' ? 'is-current' : '') + '"><span>SART · 只看数字</span><b>3 停，其他数字点</b><small>操作：按 J 或点「点」按钮；不用空格</small></article>' +
      '</div></div>';
  }
  function noResponseTarget(e) { return !!(e.target.closest && e.target.closest('[data-ui], [data-overlay], [data-no-response]')); }
  function isBtn(e, attr) { return !!(e.target.closest && e.target.closest('[' + attr + ']')); }

  class SimpleRtTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-rt-layout">',
        '  <div class="v2-arena-topline"><span>简单视觉反应任务</span><span data-test-instruction>保持注视，等待变色</span></div>',
        '  <div class="v2-stim-center"><div class="v2-rt-orb" data-orb data-orb-state="idle"><span class="v2-rt-orb-ring"></span><span data-orb-label>等</span></div></div>',
        '  <div class="v2-arena-feedback" data-feedback aria-live="polite"></div>',
        '</div>'
      ].join('');
    }
    footerHint() { return '可点击 / 轻触舞台任意位置，或按空格键 · 等待时点击会记为提前点击'; }
    introHTML() {
      return this.overlayCard({
        kicker: '先熟悉一下节奏', title: '等它变成亮橙色，马上点击。',
        body: '圆形会在随机等待后变色。等待时先别点击；变色后越果断越好。可以先练习 ' + this.cfg.practice + ' 次，练习不计分。',
        extra: '<div class="v2-demo-row"><span class="v2-demo-dot is-wait">等</span><span class="v2-demo-arrow">→</span><span class="v2-demo-dot is-go">点</span></div><ul class="v2-rule-list"><li>鼠标左键、触摸或空格键均可，<b>不要连点</b>。</li><li>每次等待 0.9–2.4 秒不等，不要让固定节奏带着你走。</li><li>练习 ' + this.cfg.practice + ' 次 + 正式 <b>' + this.cfg.main + '</b> 次；正式约 2 分钟（40 次）。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '正式数据才会进入报告 · 练习不计分'
      });
    }
    itiRange(practice) { return practice ? [280, 420] : [420, 780]; }
    _orb(state, label) {
      const o = this.arenaEl.querySelector('[data-orb]'); if (o) o.setAttribute('data-orb-state', state);
      const l = this.arenaEl.querySelector('[data-orb-label]'); if (l) l.textContent = label;
    }
    _instruction(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _feedback(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    onPracticeStart() { this._instantPause = false; this._orb('idle', '等'); this._instruction('保持注视，等待变色'); this._feedback('', ''); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial) return;
      if (this._trialStage === 'wait') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._showEarly(); }
      else if (this._trialStage === 'target') { e.preventDefault(); this._keyboard = false; this.respond({ via: 'pointer' }); }
    }
    handleKey(e) {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (!this._awaitingTrial) return;
      e.preventDefault();
      if (this._trialStage === 'wait') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._showEarly(); }
      else if (this._trialStage === 'target') { this._keyboard = true; this.respond({ via: 'key' }); }
    }
    _showEarly() { this._feedback('太早了，等圆形变成亮橙色再点击', 'warn'); }
    async runTrial(planItem, i, isPractice) {
      this._earlyClicks = 0; this._earlyTimes = []; this._keyboard = false; this._trialStage = 'fixation'; this._awaitingTrial = false;
      this._orb('idle', '等'); this._instruction('注视圆形 · 准备'); this._feedback('', '');
      this.setArenaState('fixation'); this.setTest({ 'data-test-state': 'fixation' });
      const fixStart = performance.now();
      await this.sleep(320, 20);
      this._trialStage = 'wait'; this._awaitingTrial = true; this._orb('wait', '等'); this._instruction('保持注视 · 等它变成亮橙色');
      this.setArenaState('waiting'); this.setTest({ 'data-test-state': 'waiting' });
      const waitStart = performance.now();
      await this.sleep(rnd(900, 2400), 50);
      const waitActual = performance.now() - waitStart;
      if (this.destroyed) throw V2.abortError();
      this._trialStage = 'target'; this._orb('target', '点'); this._instruction('现在，点击！'); this._feedback('', '');
      this.setArenaState('target'); this.setTest({ 'data-test-state': 'target' });
      this.telemetry.setTargetZone(this.arenaEl.querySelector('[data-orb]').getBoundingClientRect());
      const onset = performance.now();
      const res = await this.waitForResponse(1300, 460);
      const earlyWithin300 = this._earlyTimes.filter(function (t) { const gap = onset - t; return gap >= 0 && gap <= 300; }).length;
      this.setTrialTiming({ fixationMs: Math.round(waitStart - fixStart), waitMs: Math.round(waitActual), stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - onset), responseWindowMs: 1300 });
      this._awaitingTrial = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone();
      const rt = res.responded ? max(1, round(res.t - onset)) : null;
      this._orb('idle', '等'); this.setArenaState('feedback');
      this.setTest({ 'data-test-state': 'feedback' });
      if (res.responded) {
        this._instruction('已记录 · 准备下一次');
        this._feedback(isPractice ? '已记录 · ' + rt + ' ms' : '已记录', 'good');
      } else {
        this._instruction('没关系 · 准备下一次');
        this._feedback('这次没有点到，下一轮继续', 'warn');
      }
      await this.sleep(isPractice ? 650 : 260, 20);
      this._feedback('', '');
      return { condition: 'target', outcome: res.responded ? 'hit' : 'omission', correct: res.responded, responded: res.responded, rt: res.responded ? rt : null, omission: !res.responded, commissions: this._earlyClicks, extra: { earlyClicks: this._earlyClicks, earlyClicksWithin300ms: earlyWithin300, earlyClickGapsMs: this._earlyTimes.map(function (t) { return Math.round(onset - t); }).slice(-12) } };
    }
  }

  class GoNogoTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>Go / No-Go 抑制任务</span><span data-test-instruction>注视“+”，等图形出现</span></div>',
        '<div class="v2-stim-center"><div class="v2-ng-frame">',
        '  <span class="v2-ng-fixation" aria-hidden="true">+</span>',
        '  <span class="v2-ng-shape v2-ng-circle" aria-hidden="true"><span>点</span></span>',
        '  <span class="v2-ng-shape v2-ng-square" aria-hidden="true"><span>停</span></span>',
        '</div></div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '看到圆形点击 / 轻触舞台或按空格；看到方形请停住 · 随机间隔，不要抢拍'; }
    introHTML() {
      return this.overlayCard({
        kicker: '规则只有两条', title: '圆形就点击，方形要停住。',
        body: '每次先出现一个“+”，随后出现图形。图形只停留约 0.9 秒，请在图形出现后尽快判断。',
        extra: ruleContrast('go_nogo') + '<div class="v2-demo-rules"><div><span class="v2-demo-shape is-circle">点</span><b>圆形</b><small>立即点击</small></div><div><span class="v2-demo-shape is-square">停</span><b>方形</b><small>保持不动</small></div></div><ul class="v2-rule-list"><li>正式测试 <b>' + this.cfg.main + '</b> 次：' + (this.cfg.main - this.cfg.nogo) + ' 个圆形（Go）与 <b>' + this.cfg.nogo + '</b> 个方形（No-Go，约 ' + Math.round(this.cfg.nogo / this.cfg.main * 100) + '%）。</li><li>随机间隔约 0.5–0.7 秒 + 反应窗 0.9 秒；图形还没出现就点击，会记入提前点击。</li><li>练习 ' + this.cfg.practice + ' 次（有对错反馈）→ 理解检查 → 正式测试（不提示对错）。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '先练习 ' + this.cfg.practice + ' 次 + 正式 ' + this.cfg.main + ' 次 · 约 4 分钟 · Go / No-Go 分别统计'
      });
    }
    itiRange(practice) { return practice ? [220, 350] : [420, 760]; }
    _stim(kind) { this.arenaEl.dataset.stimulus = kind; }
    _instruction(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _feedback(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    onPracticeStart() { this._instantPause = false; this._stim('idle'); this._feedback('', ''); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial) return;
      if (this._trialStage === 'fixation') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._feedback('等图形出现再判断', 'warn'); }
      else if (this._trialStage === 'stimulus') { e.preventDefault(); this._keyboard = false; this.respond({ via: 'pointer' }); }
    }
    handleKey(e) {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (!this._awaitingTrial) return;
      e.preventDefault();
      if (this._trialStage === 'fixation') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._feedback('等图形出现再判断', 'warn'); }
      else if (this._trialStage === 'stimulus') { this._keyboard = true; this.respond({ via: 'key' }); }
    }
    async runTrial(planItem, i, isPractice) {
      const kind = planItem.condition;
      this._earlyClicks = 0; this._earlyTimes = []; this._keyboard = false;
      this._trialStage = 'fixation'; this._awaitingTrial = true; this._stim('fixation'); this._feedback('', '');
      this._instruction('注视“+” · 等图形出现');
      this.setArenaState('fixation'); this.setTest({ 'data-test-state': 'fixation', 'data-test-kind': kind });
      const fixStart = performance.now();
      await this.sleep(rnd(520, 720), 45);
      this._trialStage = 'stimulus'; this._stim(kind); this._instruction('现在，请判断'); this._feedback('', '');
      this.setArenaState('stimulus'); this.setTest({ 'data-test-state': 'stimulus', 'data-test-kind': kind });
      const onset = performance.now();
      if (kind === 'go') this.telemetry.setTargetZone(this.arenaEl.querySelector('.v2-ng-circle').getBoundingClientRect());
      else this.telemetry.clearTargetZone();
      const res = await this.waitForResponse(900, 460);
      const earlyWithin300 = this._earlyTimes.filter(function (t) { const gap = onset - t; return gap >= 0 && gap <= 300; }).length;
      this.setTrialTiming({ fixationMs: Math.round(onset - fixStart), stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - onset), responseWindowMs: 900 });
      this._awaitingTrial = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone();
      this._stim('idle'); this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-kind': null });
      const rt = res.responded ? max(1, round(res.t - onset)) : null;
      let outcome, correct, omission = false, commissions = 0;
      if (res.responded) {
        if (kind === 'go') { outcome = 'hit'; correct = true; }
        else { outcome = 'commission'; correct = false; commissions = 1; }
      } else if (kind === 'go') { outcome = 'omission'; correct = false; omission = true; }
      else { outcome = 'correct_rejection'; correct = true; }
      this._instruction(res.responded ? '已记录 · 准备下一次' : (kind === 'nogo' ? '很好，停住了' : '没关系 · 准备下一次'));
      if (isPractice) {
        if (kind === 'nogo') this._feedback(correct ? '✓ 抑制成功 · 方形不需要点击' : '这是方形 · 需要停住不点击', correct ? 'good' : 'warn');
        else this._feedback(responded(res) ? '✓ 命中 · 反应很快' : '漏掉了圆形 · 看到圆形要点击', responded(res) ? 'good' : 'warn');
      } else this._feedback('', '');
      await this.sleep(isPractice ? 650 : 260, 20);
      this._feedback('', '');
      return { condition: kind, outcome, correct, responded: res.responded, rt: res.responded ? rt : null, omission, commissions, extra: { earlyClicks: this._earlyClicks, earlyClicksWithin300ms: earlyWithin300, earlyClickGapsMs: this._earlyTimes.map(function (t) { return Math.round(onset - t); }).slice(-12) } };
      function responded(x) { return x.responded; }
    }
  }

  class SartTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>SART 持续注意</span><span data-test-instruction>只看数字：3 停，其他数字按 J 或点「点」</span></div>',
        '<div class="v2-stim-center"><div class="v2-sart-display" data-sart-display><span data-sart-digit>—</span></div><button type="button" class="v2-sart-click" data-sart-click>点</button></div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '看到数字 3 就停住；其他数字按 J 键或点下方「点」按钮 · 空格不是本任务的有效按键，点击舞台也不算作答'; }
    introHTML() {
      return this.overlayCard({
        kicker: '先分清：这是 SART，不是 Go / No-Go', title: '只看数字：3 停，其他数字按 J 或点「点」。',
        body: '数字一个接一个出现。只有数字 <b>3</b> 是例外：请完全停住，不按 J，也不点下方「点」按钮。其他数字请按 <b>J</b> 键，或点下方专用的「点」按钮。',
        extra: ruleContrast('sart') + '<div class="v2-demo-digits"><span>7</span><span>2</span><span class="is-nogo">3</span><span>5</span><span>8</span></div><ul class="v2-rule-list"><li><b>规则相反</b>：Go / No-Go 看形状（圆形点、方形停）；SART 只看数字（3 停、其他数字点）。<b>操作也不同</b>：Go / No-Go 用点击舞台或空格；SART 用 <b>J</b> 或「点」按钮，<b>不用空格，点击舞台不算作答</b>。</li><li>正式 <b>' + this.cfg.main + '</b> 次，其中数字 3（No-Go）共 <b>' + this.cfg.nogo + '</b> 次（约 ' + Math.round(this.cfg.nogo / this.cfg.main * 100) + '%），其余为 Go。</li><li>练习 10 次，必须答对至少 <b>8/10</b>、2 个数字 3 至少<b>正确停住 1 次</b>，并出现<b>连续 4 次正确</b>（其中包含一次正确停住）。练习最多重练 3 次；仍不过就退出，建议状态平稳时重测。</li><li>如果连续把 3 当成要点、或前 20 次里多次误点而其他数字都答对，系统会尽早停止并标记无效——这可能只是规则记反，不是持续注意差的结论。</li><li>练习 ' + this.cfg.practice + ' 次 → 理解检查 → 正式测试；约 ' + (this.mode === 'standard' ? '3' : '2') + ' 分钟。别只追速度，保持稳定更重要。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '练习有对错提示 · 正式测试不提示对错 · 数字 3 停住，其他数字按 J 或点「点」'
      });
    }
    itiRange() { return [0, 0]; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _digit(text, cls) { const e = this.arenaEl.querySelector('[data-sart-digit]'); if (e) { e.textContent = text; e.className = cls || ''; } }
    _clear() { this._digit('—', 'is-idle'); }
    onPracticeStart() { this._instantPause = false; this._fb('', ''); this._clear(); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial || this._trialStage !== 'stimulus') return;
      if (!(e.target.closest && e.target.closest('[data-sart-click]'))) return;
      e.preventDefault(); this._keyboard = false; this.respond({ via: 'button' });
    }
    handleKey(e) {
      if (!this._awaitingTrial || this._trialStage !== 'stimulus') return;
      if (e.code === 'KeyJ' || e.key === 'j' || e.key === 'J') { e.preventDefault(); this._keyboard = true; this.respond({ via: 'key' }); return; }
      if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); this._fb('SART 用 J 或点按钮，不用空格', 'warn'); }
    }
    async runTrial(planItem, i, isPractice) {
      const kind = planItem.condition;
      this._keyboard = false; this._awaitingTrial = true; this._trialStage = 'stimulus';
      const totalMs = rnd(1000, 1200);
      const actualWait = this._dur(totalMs, 560);
      const digitMs = Math.min(actualWait - 40, this._dur(520, 90));
      this._fb('', ''); this._digit(String(planItem.digit), 'is-digit'); this._inst('非 3 按 J / 点按钮；看到 3 停住');
      this.setArenaState('stimulus');
      this.setTest({ 'data-test-state': 'stimulus', 'data-test-digit': String(planItem.digit), 'data-test-kind': kind });
      const onset = performance.now();
      const respPromise = this.waitForResponseActual(actualWait);
      const maskTimer = setTimeout(() => { if (!this.destroyed && !this.leaving) this._digit('•', 'is-mask'); }, Math.max(20, digitMs));
      let res;
      try { res = await respPromise; } finally { clearTimeout(maskTimer); }
      const elapsed = performance.now() - onset;
      this.setTrialTiming({ stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - onset), responseWindowMs: Math.round(actualWait), digitRequestedMs: Math.round(digitMs) });
      this._awaitingTrial = false; this._trialStage = 'idle';
      this.setTest({ 'data-test-digit': null, 'data-test-kind': null });
      const rt = res.responded ? max(1, round(res.t - onset)) : null;
      let outcome, correct, omission = false, commissions = 0;
      if (res.responded) {
        if (kind === 'go') { outcome = 'hit'; correct = true; }
        else { outcome = 'commission'; correct = false; commissions = 1; }
      } else if (kind === 'go') { outcome = 'omission'; correct = false; omission = true; }
      else { outcome = 'correct_rejection'; correct = true; }
      this._digit('•', 'is-mask'); this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback' });
      if (isPractice) {
        if (kind === 'go') { this._inst(correct ? '✓ 命中' : '这是非 3 的数字，需要点击'); this._fb(correct ? '✓ 命中了，节奏不错' : '这是非 3 的数字，需要点击', correct ? 'good' : 'warn'); }
        else {
          let ngStreak = 0; if (!correct) { for (let j = this.practiceTrials.length - 1; j >= 0; j--) { const pt = this.practiceTrials[j]; if (pt.condition !== 'nogo') continue; if (pt.correct === true) break; ngStreak += 1; } ngStreak += 1; }
          this._inst(correct ? '✓ 停住了' : '看到 3 要停住'); this._fb(correct ? '✓ 3 时停住了，很好' : (ngStreak >= 2 ? '又误点了：这是连续第 ' + ngStreak + ' 次在数字 3 上点击。3 出现时请完全停住，不按 J、不点「点」。' : '3 出现时要停住：不按 J，也不点「点」按钮'), correct ? 'good' : 'warn');
        }
      } else this._fb('');
      const remain = Math.max(0, actualWait - elapsed);
      if (remain > 0) await this.sleepActual(remain);
      this._fb('', ''); this._clear(); this._inst('继续下一个数字');
      return { condition: kind, outcome, correct, responded: res.responded, rt: res.responded ? rt : null, omission, commissions, extra: { inputVia: res.responded && res.payload ? (res.payload.via || 'unknown') : null } };
    }
    _sartGateEvaluate(trials) {
      const arr = trials || []; const g = Metrics.groupStats(arr);
      const nos = arr.filter(function (t) { return t.condition === 'nogo'; });
      const nogoCorrect = nos.filter(function (t) { return t.correct === true; }).length;
      let run = 0, fourGood = false, hasNoGoInRun = false;
      arr.forEach(function (t) {
        if (t.correct === true) { run += 1; if (t.condition === 'nogo') hasNoGoInRun = true; if (run >= 4 && hasNoGoInRun) fourGood = true; }
        else { run = 0; hasNoGoInRun = false; }
      });
      const total = g.total || 0, correct = g.correct || 0;
      return { total: total, correct: correct, accuracy: g.accuracy, nogoTotal: nos.length, nogoCorrect: nogoCorrect, nogoMisses: nos.length - nogoCorrect,
        hasFourCorrectWithNoGo: fourGood, accuracyOk: total >= 10 && correct >= 8, nogoOk: nos.length >= 2 && nogoCorrect >= 1, fourOk: fourGood,
        passed: total >= 10 && correct >= 8 && nos.length >= 2 && nogoCorrect >= 1 && fourGood };
    }
    _refreshPracticeSummary() {
      const gate = this._sartGateEvaluate(this.practiceTrials); this._sartGate = gate;
      this.practiceAccuracy = gate.accuracy; this.practiceGatePassed = gate.passed;
    }
    practiceStatsHTML(trials) {
      const gate = this._sartGateEvaluate(trials || []);
      return this.statBlock(gate.correct + ' / ' + gate.total, '练习正确') + this.statBlock(gate.nogoCorrect + ' / ' + gate.nogoTotal, 'No-Go 正确停住') + this.statBlock('至少 8/10 · 含正确抑制', '进入正式门槛');
    }
    _practiceGateFailed() {
      this.phase = 'practice-gate'; this._updatePauseButton();
      const g = this._sartGate || (this.opts.resume && this.opts.resume.practiceGateChecks) || null;
      const attempts = this.practiceAttempts || 0; const maxAttempts = 4; const left = Math.max(0, maxAttempts - attempts);
      const detail = g ? '正确 ' + g.correct + ' / ' + g.total + '（需至少 8/10）；2 个 No-Go 正确停住 ' + g.nogoCorrect + ' 次（至少 1 次）；连续 4 次正确且含正确抑制：' + (g.hasFourCorrectWithNoGo ? '已达到' : '未达到') + '。' : '还没有达到本任务的练习门槛：至少 8/10 正确、2 个 No-Go 至少停住 1 次，并出现连续 4 次正确（其中含一次正确停住）。';
      const targeted = (g && g.nogoCorrect === 0) ? '<p class="v2-quiz-note"><b>反复在数字 3 上点击？</b>数字 3 是 No-Go：看到它时请完全停住，不按 J，也不点「点」；其他数字才按 J 或点「点」。</p>' : '';
      if (attempts >= maxAttempts) {
        this.updateProgress('练习门槛', this.practiceTrials.length, this.cfg.practice, '已用完重练机会；不能进入正式测试。');
        this.showOverlay(this.overlayCard({ kicker: '这次先不进入正式测试', title: '先停一下：状态平稳时再重测。', body: '你已经用完 3 次重练机会，练习仍未达到进入正式的要求。' + detail + ' 请不要勉强继续；这不是“持续注意差”的结论。', extra: targeted, actions: this.actionButton('结束本次任务（标记需重测）', 'fail-exit'), foot: '没有进入正式测试 · 本次任务标记为无效 / 需重测' }), 'practice-gate');
        return;
      }
      this.updateProgress('练习门槛', this.practiceTrials.length, this.cfg.practice, '练习正确率未达到进入正式测试的要求；请再练一遍。');
      this.showOverlay(this.overlayCard({ kicker: '练习门槛未通过 · 还可以重练 ' + left + ' 次', title: '再熟悉一下：数字 3 要停，其他数字按 J 或点「点」。', body: detail + ' 练习不计分，重练没有惩罚。', extra: targeted + '<div class="v2-practice-stats">' + this.practiceStatsHTML(this.practiceTrials) + '</div><p class="v2-quiz-note">规则相反，操作也不同：Go / No-Go 看形状（圆形点、方形停，点击舞台或空格）；SART 只看数字（3 停、其他数字点，按 J 或「点」，不用空格）。</p>', actions: this.actionButton('再练一遍', 'practice') + this.actionButton('返回流程概览', 'leave', 'btn--ghost-light'), foot: '通过练习门槛 + 理解检查后才可进入正式测试' }), 'practice-gate');
    }
    getDraft(status) { const d = super.getDraft(status); if (this._sartGate) d.practiceGateChecks = Object.assign({}, this._sartGate); return d; }
    checkEarlyStop() {
      const arr = this.trials; if (!arr.length) return null;
      let streak = 0;
      for (let i = arr.length - 1; i >= 0; i--) { const t = arr[i]; if (t.condition !== 'nogo') continue; if (t.outcome === 'correct_rejection' || t.correct === true) break; streak += 1; }
      if (streak >= 3) return { code: 'nogo_rule_misunderstanding', reason: '连续 ' + streak + ' 次 No-Go 机会都在数字 3 时误点。可能是规则记反或未按规则，不是持续注意差的结论。已提前停止并标记无效；请先确认规则：数字 3 要完全停住，其他数字按 J 或点「点」。', atTrial: arr.length, at: new Date().toISOString() };
      if (arr.length <= 20) {
        const g = arr.filter(function (t) { return t.condition === 'go'; }), n = arr.filter(function (t) { return t.condition === 'nogo'; });
        const misses = n.filter(function (t) { return t.responded === true && t.correct === false; }).length; const goAcc = g.length ? g.filter(function (t) { return t.correct === true; }).length / g.length : null;
        if (misses >= 4 && goAcc !== null && goAcc >= 0.70) return { code: 'nogo_rule_misunderstanding', reason: '前 20 个试次里 No-Go 误点 ' + misses + ' 次，而 Go 正确率仍有 ' + Math.round(goAcc * 100) + '%：可能把规则记反了（数字 3 要停，其他数字才点）。不是持续注意差的结论。已提前停止并标记无效，请确认规则后重测。', atTrial: arr.length, at: new Date().toISOString() };
      }
      if (arr.length >= 10 && arr.slice(-10).every(function (t) { return t.correct !== true; })) return { code: 'nogo_rule_misunderstanding', reason: '连续 10 个正式试次无正确反应或乱点。可能是规则理解困难、状态不适或误操作，不能解释为持续注意差。已提前停止并标记无效，请休息后在状态平稳时重测。', atTrial: arr.length, at: new Date().toISOString() };
      return null;
    }
  }
  class FlankerTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>Flanker 干扰抑制</span><span data-test-instruction>只判断中间的箭头</span></div>',
        '<div class="v2-flanker-wrap">',
        '  <div class="v2-flanker-arrows" data-arrows aria-hidden="true"><span></span><span></span><span class="is-mid"></span><span></span><span></span></div>',
        '  <div class="v2-choice-row" data-choices>',
        '    <button type="button" class="v2-choice-btn" data-choice="left"><span class="v2-choice-main">← 朝左</span><span class="v2-choice-key">← 键</span></button>',
        '    <button type="button" class="v2-choice-btn" data-choice="right"><span class="v2-choice-main">朝右 →</span><span class="v2-choice-key">→ 键</span></button>',
        '  </div>',
        '</div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '点击下方按钮，或按键盘 ← / →；只判断正中间那个箭头'; }
    introHTML() {
      return this.overlayCard({
        kicker: '有时候，两边会来捣乱', title: '看中间，不看两边。',
        body: '屏幕出现 5 个箭头时，请只判断<b>正中间</b>的箭头朝左还是朝右。两侧箭头可能与你一致，也可能相反。',
        extra: '<div class="v2-demo-arrows"><span>→</span><span>→</span><b>←</b><span>→</span><span>→</span><small>中间朝左，两侧在干扰你</small></div><ul class="v2-rule-list"><li>用鼠标 / 触摸点击“朝左 / 朝右”，或按键盘 ← / →。</li><li>先看图再判断；图形出现前按键或点击会记入提前点击。</li><li>练习 ' + this.cfg.practice + ' 次 → 理解检查 → 正式 ' + this.cfg.main + ' 次（一致 / 不一致各 ' + (this.cfg.main / 2) + ' 次，打乱）；约 2 分钟。</li><li>只统计正确试次的 RT；错误 / 漏答另报，不计入正确 RT。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '练习有对错反馈 · 正式测试不提示对错'
      });
    }
    itiRange(practice) { return practice ? [250, 400] : [430, 760]; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _arrows(dir, con) {
      const els = this.arenaEl.querySelectorAll('[data-arrows] span');
      const side = '←';
      const center = dir === 'left' ? '←' : '→';
      const flank = con === 'congruent' ? center : (dir === 'left' ? '→' : '←');
      els.forEach(function (el, i) { el.textContent = i === 2 ? center : flank; });
    }
    _clearArrows() { this.arenaEl.querySelectorAll('[data-arrows] span').forEach(function (el) { el.textContent = ''; }); }
    onPracticeStart() { this._instantPause = false; this._fb('', ''); this._clearArrows(); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial) return;
      const btn = e.target.closest && e.target.closest('[data-choice]');
      if (!btn) return;
      const answer = btn.getAttribute('data-choice');
      if (this._trialStage === 'fixation') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._fb('先等图形出现再判断', 'warn'); }
      else if (this._trialStage === 'stimulus') { e.preventDefault(); this._keyboard = false; this.respond({ answer: answer, via: 'pointer' }); }
    }
    handleKey(e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (!this._awaitingTrial) return;
      e.preventDefault();
      const answer = e.key === 'ArrowLeft' ? 'left' : 'right';
      if (this._trialStage === 'fixation') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._fb('先等图形出现再判断', 'warn'); }
      else if (this._trialStage === 'stimulus') { this._keyboard = true; this.respond({ answer: answer, via: 'key' }); }
    }
    async runTrial(planItem, i, isPractice) {
      const dir = planItem.direction, con = planItem.congruency;
      this._earlyClicks = 0; this._earlyTimes = []; this._keyboard = false; this._awaitingTrial = true; this._trialStage = 'fixation';
      this._clearArrows(); this._fb('', ''); this._inst('先看中间，准备…');
      this.setArenaState('fixation'); this.setTest({ 'data-test-state': 'fixation', 'data-test-correct': null, 'data-test-cond': con });
      const fixStart = performance.now();
      await this.sleep(rnd(460, 700), 55);
      this._arrows(dir, con); this._trialStage = 'stimulus'; this._inst('只判断正中间的箭头：朝哪边？');
      this.setArenaState('stimulus'); this.setTest({ 'data-test-state': 'stimulus', 'data-test-correct': dir, 'data-test-cond': con });
      const onset = performance.now();
      this.telemetry.setTargetZone(this.arenaEl.querySelector('[data-choice="' + dir + '"]').getBoundingClientRect());
      const res = await this.waitForResponse(1500, 460);
      const earlyWithin300 = this._earlyTimes.filter(function (t) { const gap = onset - t; return gap >= 0 && gap <= 300; }).length;
      this.setTrialTiming({ fixationMs: Math.round(onset - fixStart), stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - onset), responseWindowMs: 1500 });
      this._awaitingTrial = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone();
      this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-correct': null });
      const answer = res.responded && res.payload ? res.payload.answer : null;
      const correct = !!(res.responded && answer === dir);
      const rt = res.responded ? max(1, round(res.t - onset)) : null;
      const outcome = !res.responded ? 'omission' : (correct ? 'hit' : 'incorrect');
      const commissions = (res.responded && !correct) ? 1 : 0;
      if (isPractice) {
        if (correct) { this._inst('✓ 判断正确'); this._fb('✓ 判断正确，不被两边带走', 'good'); }
        else if (res.responded) { this._inst('中间箭头朝' + (dir === 'left' ? '左' : '右')); this._fb('中间箭头朝' + (dir === 'left' ? '左' : '右') + '，应该按“' + (dir === 'left' ? '← 朝左' : '朝右 →') + '”', 'warn'); }
        else { this._inst('这轮没有作答'); this._fb('这轮没有作答。只判断正中间的箭头。', 'warn'); }
      } else { this._inst('已记录 · 准备下一次'); this._fb(''); }
      await this.sleep(isPractice ? 620 : 260, 20);
      this._fb(''); this._clearArrows();
      return { condition: con, outcome, correct, responded: res.responded, rt: res.responded ? rt : null, omission: !res.responded, commissions, extra: { direction: dir, answer: answer, earlyClicks: this._earlyClicks, earlyClicksWithin300ms: earlyWithin300, earlyClickGapsMs: this._earlyTimes.map(function (t) { return Math.round(onset - t); }).slice(-12) } };
    }
  }

  class VisualSearchTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>视觉搜索</span><span data-test-instruction>找出橙色圆形</span></div>',
        '<div class="v2-search-wrap">',
        '  <div class="v2-search-grid" data-grid role="group" aria-label="视觉搜索网格"></div>',
        '  <div class="v2-search-actions"><button type="button" class="v2-absent-btn" data-absent>没有目标</button><span>没有看到橙色圆形时点这里</span></div>',
        '</div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '点击橙色圆形；没有目标就点“没有目标” · 用鼠标或触摸均可'; }
    introHTML() {
      return this.overlayCard({
        kicker: '在干扰中寻找目标', title: '找到橙色圆形，点它。',
        body: '网格里会出现蓝绿色的干扰图形。找到一个橙色圆形就点击它；如果整个网格都没有，就点击下方的“没有目标”。',
        extra: '<div class="v2-search-demo"><span class="v2-search-distractor"></span><span class="v2-search-target"></span><span class="v2-search-distractor is-diamond"></span><small>只点橙色圆形；干扰项只是用来分散注意力的</small></div><ul class="v2-rule-list"><li>练习 ' + this.cfg.practice + ' 次 → 理解检查 → 正式 <b>' + this.cfg.main + '</b> 次（有目标 ' + this.cfg.present + ' / 无目标 ' + this.cfg.absent + '），约 1–2 分钟。</li><li>网格有大（16 格）有小（8 格）；正式测试有目标和无目标都会出现。</li><li>点击错误位置、误报“没有目标”或对无目标网格点击图形，均按任务分母统计；无目标误报率的分母只是无目标试次。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '慢一点没关系，先看清楚再点击'
      });
    }
    itiRange(practice) { return practice ? [250, 420] : [460, 800]; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _renderGrid(plan) {
      const grid = this.arenaEl.querySelector('[data-grid]');
      const absentBtn = this.arenaEl.querySelector('[data-absent]');
      if (absentBtn) absentBtn.disabled = !plan;
      if (!plan) {
        let empty = '';
        for (let i = 0; i < 16; i++) empty += '<span class="v2-search-cell is-empty" aria-hidden="true"></span>';
        grid.innerHTML = empty;
        return;
      }
      let html = '';
      for (let i = 0; i < 16; i++) {
        const kind = plan.layout[i];
        if (!kind) { html += '<span class="v2-search-cell is-empty" aria-hidden="true"></span>'; continue; }
        const mark = kind === 'target'
          ? '<span class="v2-search-target" aria-hidden="true"></span>'
          : '<span class="v2-search-distractor' + (i % 2 ? ' is-diamond' : '') + '" aria-hidden="true"></span>';
        html += '<button type="button" class="v2-search-cell ' + (kind === 'target' ? 'is-target' : 'is-distractor') + '" data-search-cell="' + i + '" data-kind="' + kind + '" aria-label="网格第 ' + (i + 1) + ' 格，' + (kind === 'target' ? '橙色圆形' : '蓝绿色干扰图形') + '">' + mark + '</button>';
      }
      grid.innerHTML = html;
    }
    onPracticeStart() { this._instantPause = false; this._renderGrid(null); this._fb('', ''); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial || this._trialStage !== 'stimulus') return;
      const cell = e.target.closest && e.target.closest('[data-search-cell]');
      if (cell && !cell.disabled) {
        e.preventDefault(); this._keyboard = false;
        this.respond({ cell: Number(cell.getAttribute('data-search-cell')), absent: false, via: 'pointer' });
        return;
      }
      const absentBtn = e.target.closest && e.target.closest('[data-absent]');
      if (absentBtn && !absentBtn.disabled) {
        e.preventDefault(); this._keyboard = false;
        this.respond({ absent: true, via: 'pointer' });
      }
    }
    async runTrial(planItem, i, isPractice) {
      this._keyboard = false; this._awaitingTrial = false; this._trialStage = 'fixation';
      this._renderGrid(null); this._fb('', ''); this._inst('准备…');
      this.setArenaState('fixation'); this.setTest({ 'data-test-state': 'fixation', 'data-test-present': null, 'data-test-target': null, 'data-test-setsize': null });
      const fixStart = performance.now();
      await this.sleep(rnd(500, 800), 55);
      this._renderGrid(planItem); this._inst('找到橙色圆形就点击它；没有就点“没有目标”'); this._awaitingTrial = true; this._trialStage = 'stimulus';
      this.setArenaState('stimulus');
      this.setTest({ 'data-test-state': 'stimulus', 'data-test-present': planItem.present ? '1' : '0', 'data-test-target': planItem.present ? String(planItem.targetCell) : '', 'data-test-setsize': String(planItem.setSize) });
      const onset = performance.now();
      if (planItem.present) { const t = this.arenaEl.querySelector('[data-kind="target"]'); if (t) this.telemetry.setTargetZone(t.getBoundingClientRect()); }
      else { const ab = this.arenaEl.querySelector('[data-absent]'); if (ab) this.telemetry.setTargetZone(ab.getBoundingClientRect()); }
      const res = await this.waitForResponse(8000, 900);
      this.setTrialTiming({ fixationMs: Math.round(onset - fixStart), stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - onset), responseWindowMs: 8000 });
      this._awaitingTrial = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone();
      this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-present': null, 'data-test-target': null });
      const answeredAbsent = !!(res.responded && res.payload && res.payload.absent);
      const selectedCell = res.responded && res.payload && !res.payload.absent ? res.payload.cell : null;
      const correct = res.responded ? (planItem.present ? (!answeredAbsent && selectedCell === planItem.targetCell) : answeredAbsent) : false;
      const outcome = !res.responded ? 'omission' : (correct ? 'hit' : 'commission');
      const rt = res.responded ? max(1, round(res.t - onset)) : null;
      const commissions = (res.responded && !correct) ? 1 : 0;
      if (isPractice) {
        if (!res.responded) { this._inst('时间到了'); this._fb('时间到了，下一次可以再快一点。', 'warn'); }
        else if (correct) { this._inst('✓ 判断正确'); this._fb(planItem.present ? '✓ 找到了橙色圆形！' : '✓ 判断正确，这里没有目标。', 'good'); }
        else if (!planItem.present) { this._inst('这里没有目标'); this._fb('这里没有目标，应该点“没有目标”。', 'warn'); }
        else if (answeredAbsent) { this._inst('这次其实有目标'); this._fb('这次有目标，再仔细找找。', 'warn'); }
        else { this._inst('这格不是目标'); this._fb('这格不是目标，橙色圆形才是。', 'warn'); }
      } else { this._inst('已记录 · 准备下一次'); this._fb(''); }
      await this.sleep(isPractice ? 680 : 280, 20);
      this._fb(''); this._renderGrid(null);
      return { condition: planItem.condition, outcome, correct, responded: res.responded, rt: res.responded ? rt : null, omission: !res.responded, commissions, extra: { present: planItem.present, setSize: planItem.setSize, targetCell: planItem.present ? planItem.targetCell : null, selectedCell: selectedCell, selectedAbsent: answeredAbsent } };
    }
  }

  class TimeEstimationTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>时间估计</span><span data-test-instruction>不看计时器，凭感觉估计</span></div>',
        '<div class="v2-time-wrap">',
        '  <div class="v2-time-target" data-time-target>请估计 <b>8 秒</b> 有多长</div>',
        '  <div class="v2-time-orb" data-time-orb data-state="idle"><span class="v2-time-orb-ring"></span><span data-time-label>准备好了吗</span></div>',
        '  <button type="button" class="v2-time-btn" data-time-action><span data-time-btn-label>开始计时</span></button>',
        '</div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '点击按钮或按空格键开始 / 停止；过程中没有计时器，也没有进度条'; }
    introHTML() {
      return this.overlayCard({
        kicker: '不看表，也知道“差不多到了”', title: '凭感觉，把时间等出来。',
        body: '每一轮会告诉你一个目标时长（例如 8 秒）。点击“开始计时”后，凭自己的感觉在差不多到达时点击“到了”。过程中不会显示计时器。',
        extra: '<div class="v2-demo-time"><span class="v2-time-demo-ring"></span><b>开始 → 等待 → 到了</b></div><ul class="v2-rule-list"><li>只有开始和停止两个动作；可以点击按钮或按空格。</li><li>正式测试：<b>3 秒 / 6 秒 / 10 秒</b> 各 ' + (this.cfg.main / 3) + ' 次（共 ' + this.cfg.main + ' 次）；超过 1.8 倍目标时长会自动记为漏答。</li><li>±25% 以内算作本模拟的“容差内命中”，不是诊断标准；报告按区间分别给出 n 与误差。</li></ul>',
        actions: this.actionButton('开始练习（2 次）', 'practice'),
        foot: '练习会给出时间反馈 · 正式测试不反馈对错'
      });
    }
    itiRange(practice) { return practice ? [220, 320] : [520, 900]; }
    _fmt(ms) { return ms >= 1000 ? (Math.round(ms / 100) / 10).toString().replace(/\.0$/, '') + ' 秒' : Math.round(ms) + ' 毫秒'; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _orb(state, label) {
      const o = this.arenaEl.querySelector('[data-time-orb]'); if (o) o.setAttribute('data-state', state);
      const l = this.arenaEl.querySelector('[data-time-label]'); if (l) l.textContent = label;
    }
    _btn(label, disabled) {
      const b = this.arenaEl.querySelector('[data-time-action]'); const l = this.arenaEl.querySelector('[data-time-btn-label]');
      if (l) l.textContent = label; if (b) b.disabled = !!disabled;
    }
    _target(text) { const e = this.arenaEl.querySelector('[data-time-target]'); if (e) e.innerHTML = text; }
    onPracticeStart() { this._instantPause = false; this._fb('', ''); this._btn('开始计时', true); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial) return;
      const btn = e.target.closest && e.target.closest('[data-time-action]');
      if (!btn || btn.disabled) return;
      if (this._trialStage === 'ready' || this._trialStage === 'running') { e.preventDefault(); this._keyboard = false; this.respond({ via: 'pointer' }); }
    }
    handleKey(e) {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (!this._awaitingTrial) return;
      if (this._trialStage === 'ready' || this._trialStage === 'running') { e.preventDefault(); this._keyboard = true; this.respond({ via: 'key' }); }
    }
    practiceStatsHTML(trials) {
      const g = Metrics.groupStats(trials); const sp = Metrics.taskSpecificOf('time_estimation', trials);
      return this.statBlock(g.total ? Metrics.pct(g.accuracy) : '—', '容差内命中') + this.statBlock(sp.meanAbsRelativeError === null ? '—' : Metrics.pct(sp.meanAbsRelativeError, 1), '平均相对误差');
    }
    async runTrial(planItem, i, isPractice) {
      const actualTarget = this._dur(planItem.targetMs, 450);
      this._keyboard = false; this._awaitingTrial = true; this._instantPause = true; this._trialStage = 'ready';
      this._fb('', ''); this._inst('准备好后，点击“开始计时”'); this._target('请估计 <b>' + this._fmt(actualTarget) + '</b> 有多长'); this._orb('idle', '准备好'); this._btn('开始计时', false);
      this.setArenaState('ready'); this.setTest({ 'data-test-state': 'ready', 'data-test-target-ms': String(Math.round(actualTarget)), 'data-test-original-target-ms': String(planItem.targetMs) });
      const startRes = await this.waitForResponse(60000, 10000);
      if (!startRes.responded) {
        this._awaitingTrial = false; this._instantPause = false; this._trialStage = 'idle'; this._btn('开始计时', true); this._orb('idle', '未开始');
        this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-target-ms': null });
        this._fb('这一轮没有开始计时', 'warn');
        await this.sleep(isPractice ? 600 : 260, 20); this._fb('');
        return { condition: planItem.condition, outcome: 'omission', correct: false, responded: false, rt: null, omission: true, commissions: 0, extra: { targetMs: actualTarget, originalTargetMs: planItem.targetMs, producedMs: null, errorMs: null, absErrorMs: null, absRelError: null, withinTolerance: false, started: false } };
      }
      this._instantPause = false; this._trialStage = 'running';
      this._inst('时间到了吗？点击“到了”'); this._orb('running', '感受时间…'); this._btn('到了', false); this._fb('');
      this.setArenaState('running'); this.setTest({ 'data-test-state': 'running' });
      this.telemetry.setTargetZone(this.arenaEl.querySelector('[data-time-action]').getBoundingClientRect());
      const maxStop = this.e2e ? Math.max(Math.round(actualTarget * 2.5), actualTarget + 500) : Math.round(planItem.targetMs * 1.8);
      const stopRes = await this.waitForResponseActual(maxStop);
      this.setTrialTiming({ responseWindowMs: maxStop, actualTargetMs: Math.round(actualTarget), producedMs: stopRes.responded ? Math.round(stopRes.t - startRes.t) : null });
      this._awaitingTrial = false; this._instantPause = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone();
      this._btn('开始计时', true); this._orb('idle', '已记录'); this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-target-ms': null });
      let record;
      if (!stopRes.responded) {
        this._inst('时间到了，没有等到“到了”'); this._fb('这一轮超过上限，没有记录到停止时间。', 'warn');
        record = { condition: planItem.condition, outcome: 'omission', correct: false, responded: false, rt: null, omission: true, commissions: 0, extra: { targetMs: actualTarget, originalTargetMs: planItem.targetMs, producedMs: null, errorMs: null, absErrorMs: null, absRelError: null, withinTolerance: false, started: true } };
      } else {
        const produced = max(1, round(stopRes.t - startRes.t));
        const error = produced - actualTarget;
        const absRel = Math.abs(error) / actualTarget;
        const within = Math.abs(error) <= actualTarget * 0.25;
        const outcome = within ? 'hit' : 'incorrect';
        record = { condition: planItem.condition, outcome, correct: within, responded: true, rt: produced, omission: false, commissions: within ? 0 : 1, extra: { targetMs: actualTarget, originalTargetMs: planItem.targetMs, producedMs: produced, errorMs: round(error), absErrorMs: round(Math.abs(error)), absRelError: Math.round(absRel * 10000) / 10000, withinTolerance: within, started: true } };
        if (isPractice) {
          this._inst(within ? '✓ 在容差范围内' : (error < 0 ? '稍微早了一点' : '稍微晚了一点'));
          this._fb('你估计了 ' + this._fmt(produced) + '，目标是 ' + this._fmt(actualTarget) + '（' + (error < 0 ? '偏早 ' + this._fmt(Math.abs(error)) : '偏晚 ' + this._fmt(error)) + '）。', within ? 'good' : 'warn');
        } else { this._inst('已记录 · 准备下一次'); this._fb(''); }
      }
      await this.sleep(isPractice ? 720 : 280, 20);
      this._fb(''); this._inst('下一轮会给出新的目标时长');
      return record;
    }
  }

  class WorkingMemoryTask extends Base {
    arenaTemplate() {
      const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(function (d) {
        return '<button type="button" class="v2-wm-key" data-wm-digit="' + d + '" disabled>' + d + '</button>';
      }).join('');
      return [
        '<div class="v2-arena-topline"><span>工作记忆 · 数字序列</span><span data-test-instruction>记住数字的顺序</span></div>',
        '<div class="v2-wm-wrap">',
        '  <div class="v2-wm-display" data-wm-display><span data-wm-digit>—</span></div>',
        '  <div class="v2-wm-slots" data-slots aria-label="回忆序列"></div>',
        '  <div class="v2-wm-pad is-disabled" data-wm-pad>' + keys + '<button type="button" class="v2-wm-key v2-wm-undo" data-wm-undo disabled>撤销上一步</button></div>',
        '</div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '数字会逐个出现（很快）· 回忆时用鼠标 / 触摸点击数字键，或直接按键盘数字；Backspace 撤销'; }
    introHTML() {
      return this.overlayCard({
        kicker: '顺序很重要', title: '记住这一串数字，再按顺序点出来。',
        body: '数字会一个一个出现在屏幕中央。全部显示完后，请在下方按<b>出现顺序</b>点出刚才的数字。序列长度会根据你的表现自动变长或变短（开始 3 个，范围 3–10 个），不能回看。',
        extra: '<div class="v2-demo-wm"><span>4</span><span>2</span><span>7</span><small>→ 回忆时依次点 4、2、7</small></div><ul class="v2-rule-list"><li>数字出现约 0.65 秒，间隔约 0.18 秒；练习固定 2 / 3 个。</li><li><b>连续 2 次完全正确 → 下一次序列 +1；任何错误或漏答 → −1</b>（范围 3–10）。</li><li>按满序列自动提交；可用“撤销上一步”或 Backspace。练习 ' + this.cfg.practice + ' 次 → 理解检查 → 正式 ' + this.cfg.main + ' 次，约 4–6 分钟。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '回忆时不要着急 · 练习有完整答案反馈'
      });
    }
    itiRange(practice) { return practice ? [250, 400] : [450, 800]; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _setPad(on) {
      const pad = this.arenaEl.querySelector('[data-wm-pad]');
      if (pad) { pad.classList.toggle('is-disabled', !on); pad.querySelectorAll('[data-wm-digit],[data-wm-undo]').forEach(function (b) { b.disabled = !on; }); }
    }
    _slots(span, selected) {
      const el = this.arenaEl.querySelector('[data-slots]'); if (!el) return;
      let html = '';
      for (let i = 0; i < span; i++) {
        const filled = i < selected.length;
        html += '<span class="v2-wm-slot' + (filled ? ' is-filled' : '') + '">' + (filled ? selected[i] : '·') + '</span>';
      }
      el.innerHTML = html;
    }
    _showDigit(text) { const d = this.arenaEl.querySelector('[data-wm-display]'); const s = this.arenaEl.querySelector('[data-wm-digit]'); if (s) s.textContent = text; if (d) d.classList.add('is-visible'); }
    _hideDigit() { const d = this.arenaEl.querySelector('[data-wm-display]'); if (d) d.classList.remove('is-visible'); }
    _nextAdaptiveSpan(extraTrial) {
      const a = (this.cfg && this.cfg.adaptive) || { start: 3, min: 3, max: 10, stepUpAfter: 2 };
      let span = a.start, streak = 0; const list = this.trials.concat(extraTrial ? [extraTrial] : []);
      list.forEach(function (t) {
        if (!t || !t.extra || !isNum(t.extra.span)) return;
        span = t.extra.span;
        if (t.correct === true) { streak += 1; if (streak >= a.stepUpAfter) { span = Math.min(a.max, span + 1); streak = 0; } }
        else { span = Math.max(a.min, span - 1); streak = 0; }
      });
      return span;
    }
    onPracticeStart() { this._instantPause = false; this._setPad(false); this._hideDigit(); this._fb('', ''); }
    onMainStart() { this.onPracticeStart(); }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial || this._trialStage !== 'recall') return;
      const undo = e.target.closest && e.target.closest('[data-wm-undo]');
      if (undo && !undo.disabled) { e.preventDefault(); this._keyboard = false; this._wmUndo(); return; }
      const btn = e.target.closest && e.target.closest('[data-wm-digit]');
      if (btn && !btn.disabled) { e.preventDefault(); this._keyboard = false; this._wmAdd(Number(btn.getAttribute('data-wm-digit'))); }
    }
    handleKey(e) {
      if (!this._awaitingTrial || this._trialStage !== 'recall') return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); this._keyboard = true; this._wmAdd(Number(e.key)); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); this._keyboard = true; this._wmUndo(); }
    }
    _wmAdd(d) {
      if (!this._awaitingTrial || this._trialStage !== 'recall' || this._wmSelected.length >= this._wmSpan) return;
      this._wmSelected.push(d); this._wmRts.push(max(0, round(performance.now() - this._wmRecallStart)));
      this._slots(this._wmSpan, this._wmSelected);
      if (this._wmSelected.length === this._wmSpan) {
        this._wmFinishedAt = performance.now(); this._awaitingTrial = false; this._trialStage = 'idle';
        const settle = this._wmSettle; this._wmSettle = null; if (settle) settle('submitted');
      }
    }
    _wmUndo() {
      if (!this._awaitingTrial || this._trialStage !== 'recall' || !this._wmSelected.length) return;
      this._wmSelected.pop(); this._wmRts.pop(); this._slots(this._wmSpan, this._wmSelected);
    }
    async runTrial(planItem, i, isPractice) {
      let span, digits;
      if (isPractice) { span = planItem.span; digits = planItem.digits.slice(); }
      else { span = this._nextAdaptiveSpan(); digits = Data.wmDigitsFor(this.seed, i, span); }
      this._keyboard = false; this._awaitingTrial = false; this._trialStage = 'encoding'; this._setPad(false);
      this._fb('', ''); this._slots(span, []); this._setPad(false); this._inst('记住这些数字的顺序');
      this.setArenaState('encoding'); this.setTest({ 'data-test-state': 'encoding', 'data-test-digits': null, 'data-test-span': String(span), 'data-test-current-digit': null });
      const encStart = performance.now();
      await this.sleep(450, 50);
      for (let k = 0; k < digits.length; k++) {
        this._showDigit(String(digits[k])); this.setTest({ 'data-test-current-digit': String(digits[k]) });
        await this.sleep(650, 95);
        this._hideDigit(); this.setTest({ 'data-test-current-digit': null });
        await this.sleep(180, 35);
      }
      this._wmSpan = span; this._wmSelected = []; this._wmRts = []; this._wmFinishedAt = null; this._wmRecallStart = performance.now(); this._wmSettle = null;
      this._trialStage = 'recall'; this._awaitingTrial = true;
      this._inst('请按出现顺序点出刚才的数字'); this._setPad(true); this._slots(span, []);
      this.setArenaState('recall'); this.setTest({ 'data-test-state': 'recall', 'data-test-digits': digits.join(','), 'data-test-span': String(span) });
      const chosen = new Promise(res => { this._wmSettle = res; });
      const timeout = this.sleep(25000, 1800).then(function () { return 'timeout'; });
      let why;
      try { why = await Promise.race([chosen, timeout]); } finally { this._wmSettle = null; }
      const encMs = performance.now() - encStart;
      this._awaitingTrial = false; this._trialStage = 'idle'; this._setPad(false);
      if (this._wmFinishedAt === null) this._wmFinishedAt = performance.now();
      const selected = this._wmSelected.slice(); let posCorrect = 0, wrong = 0;
      for (let k = 0; k < span; k++) if (selected[k] === digits[k]) posCorrect += 1;
      for (let k = 0; k < selected.length; k++) if (selected[k] !== digits[k]) wrong += 1;
      const completed = selected.length === span;
      const correct = completed && posCorrect === span;
      const outcome = correct ? 'hit' : (completed ? 'incorrect' : 'omission');
      const responded = selected.length > 0;
      const rt = responded ? max(1, round(this._wmFinishedAt - this._wmRecallStart)) : null;
      this.setTrialTiming({ stimulusDurationMs: Math.round(encMs), responseWindowMs: 25000, recallMs: rt, adaptiveSpan: span });
      this._hideDigit(); this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-digits': null });
      const seqText = digits.join(' · '); const chooseText = selected.length ? selected.join(' · ') : '（没有选择）';
      if (isPractice) {
        if (correct) { this._inst('✓ 顺序完全正确'); this._fb('✓ 顺序完全正确！', 'good'); }
        else if (!completed) { this._inst('时间到了，还没有选完'); this._fb('时间到了。正确顺序是 ' + seqText + '。', 'warn'); }
        else { this._inst('正确顺序是 ' + seqText); this._fb('正确顺序是 ' + seqText + '；你点的是 ' + chooseText + '。', 'warn'); }
      } else { this._inst('已记录 · 准备下一次'); this._fb(''); }
      await this.sleep(isPractice ? 700 : 280, 20);
      this._fb(''); this._hideDigit();
      const adaptiveNextSpan = isPractice ? null : this._nextAdaptiveSpan({ correct: correct, extra: { span: span } });
      return { condition: planItem.condition, outcome, correct, responded: responded, rt: responded ? rt : null, omission: !completed, commissions: wrong, extra: { adaptive: !isPractice, span: span, adaptiveNextSpan: adaptiveNextSpan, presented: digits.slice(), selected: selected, positionCorrect: posCorrect, positionAccuracy: span ? posCorrect / span : 0, wrongSelections: wrong, selectionRts: this._wmRts.slice(), timedOut: why === 'timeout' } };
    }
  }

  class TaskSwitchingTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>任务切换</span><span data-test-instruction>先看线索，再判断</span></div>',
        '<div class="v2-switch-wrap">',
        '  <div class="v2-switch-cue" data-cue><span class="v2-cue-dot"></span><span>现在请按</span><b data-cue-label>—</b><span>判断</span></div>',
        '  <div class="v2-switch-stim"><span class="v2-cs" data-cs></span></div>',
        '  <div class="v2-choice-row">',
        '    <button type="button" class="v2-choice-btn" data-choice="left"><span class="v2-choice-main" data-choice-left-label>红色</span><span class="v2-choice-key">← 键</span></button>',
        '    <button type="button" class="v2-choice-btn" data-choice="right"><span class="v2-choice-main" data-choice-right-label>蓝色</span><span class="v2-choice-key">→ 键</span></button>',
        '  </div>',
        '</div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '按屏幕上方线索，在“颜色”和“形状”之间切换判断；点击按钮或按 ← / → 键'; }
    introHTML() {
      return this.overlayCard({
        kicker: '规则会变，先看清线索', title: '按颜色？还是按形状？',
        body: '每个图形都有颜色和形状。屏幕上方会先出现线索：<b>按颜色</b>时判断它是红色还是蓝色；<b>按形状</b>时判断它是圆形还是方形。按钮上的文字会跟着线索变化。',
        extra: '<div class="v2-switch-demo"><div><span class="v2-cs is-visible shape-circle color-red"></span><small>线索“按形状”→ 圆形</small></div><span class="v2-demo-arrow">→</span><div><span class="v2-cs is-visible shape-circle color-red"></span><small>线索“按颜色”→ 红色</small></div></div><ul class="v2-rule-list"><li>线索出现约 0.65 秒后，图形才出现；图形出现前点击会记入提前点击。</li><li>正式 <b>' + this.cfg.main + '</b> 次 = 前 ' + this.cfg.warmup + ' 个<b>适应试次（不计分但保留）</b> + ' + this.cfg.scored + ' 个计分试次；计分中切换 / 重复各 ' + (this.cfg.scored / 2) + ' 次。</li><li>练习 ' + this.cfg.practice + ' 次 → 理解检查 → 正式；约 2 分钟。只统计计分试次；负切换代价或样本不足标为不稳定，不硬算。</li></ul>',
        actions: this.actionButton('开始练习', 'practice'),
        foot: '只按当前线索作答 · 练习有对错反馈'
      });
    }
    itiRange(practice) { return practice ? [250, 400] : [430, 760]; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _setCue(cue) { const el = this.arenaEl.querySelector('[data-cue-label]'); if (el) el.textContent = cue === 'color' ? '颜色' : '形状'; }
    _setLabels(cue) {
      const l = this.arenaEl.querySelector('[data-choice-left-label]'); const r = this.arenaEl.querySelector('[data-choice-right-label]');
      if (l) l.textContent = cue === 'color' ? '红色' : '圆形';
      if (r) r.textContent = cue === 'color' ? '蓝色' : '方形';
    }
    _setShape(p, visible) {
      const el = this.arenaEl.querySelector('[data-cs]'); if (!el) return;
      el.className = 'v2-cs shape-' + p.shape + ' color-' + p.color + (visible ? ' is-visible' : '');
    }
    onPracticeStart() { this._instantPause = false; this._fb('', ''); this._setShape({ shape: 'circle', color: 'red' }, false); }
    onMainStart() { this.onPracticeStart(); }
    _choice(answer, viaKey) {
      if (!this._awaitingTrial) return;
      if (this._trialStage === 'cue') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._fb('等图形出现再判断', 'warn'); return; }
      if (this._trialStage === 'stimulus') { this._keyboard = !!viaKey; this.respond({ answer: answer, via: viaKey ? 'key' : 'pointer' }); }
    }
    handlePointerDown(e) {
      if (noResponseTarget(e) || !this._awaitingTrial) return;
      const btn = e.target.closest && e.target.closest('[data-choice]');
      if (!btn) return;
      if (this._trialStage === 'stimulus') e.preventDefault();
      this._choice(btn.getAttribute('data-choice'), false);
    }
    handleKey(e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (!this._awaitingTrial) return;
      e.preventDefault(); this._choice(e.key === 'ArrowLeft' ? 'left' : 'right', true);
    }
    async runTrial(planItem, i, isPractice) {
      const p = planItem;
      const correctSide = p.cue === 'color' ? (p.color === 'red' ? 'left' : 'right') : (p.shape === 'circle' ? 'left' : 'right');
      this._earlyClicks = 0; this._earlyTimes = []; this._keyboard = false; this._awaitingTrial = true; this._trialStage = 'cue';
      this._fb('', ''); this._setCue(p.cue); this._setLabels(p.cue); this._setShape(p, false);
      this._inst('先看线索：这次按“' + (p.cue === 'color' ? '颜色' : '形状') + '”判断');
      this.setArenaState('cue'); this.setTest({ 'data-test-state': 'cue', 'data-test-cue': p.cue, 'data-test-switch': p.switch ? '1' : '0', 'data-test-warmup': p.warmup ? '1' : '0', 'data-test-correct': null, 'data-test-color': p.color, 'data-test-shape': p.shape });
      const cueStart = performance.now();
      await this.sleep(650, 80);
      this._trialStage = 'stimulus'; this._setShape(p, true); this._inst(p.cue === 'color' ? '它是什么颜色？' : '它是什么形状？');
      this.setArenaState('stimulus'); this.setTest({ 'data-test-state': 'stimulus', 'data-test-correct': correctSide });
      const onset = performance.now();
      this.telemetry.setTargetZone(this.arenaEl.querySelector('[data-choice="' + correctSide + '"]').getBoundingClientRect());
      const res = await this.waitForResponse(1600, 460);
      const earlyWithin300 = this._earlyTimes.filter(function (t) { const gap = onset - t; return gap >= 0 && gap <= 300; }).length;
      this.setTrialTiming({ cueMs: Math.round(onset - cueStart), stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - onset), responseWindowMs: 1600 });
      this._awaitingTrial = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone();
      this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-correct': null });
      const answer = res.responded && res.payload ? res.payload.answer : null;
      const correct = !!(res.responded && answer === correctSide);
      const outcome = !res.responded ? 'omission' : (correct ? 'hit' : 'incorrect');
      const rt = res.responded ? max(1, round(res.t - onset)) : null;
      const commissions = (res.responded && !correct) ? 1 : 0;
      if (isPractice) {
        if (correct) { this._inst('✓ 判断正确'); this._fb('✓ 判断正确，跟上了线索', 'good'); }
        else if (res.responded) { this._inst('规则：' + (p.cue === 'color' ? '按颜色' : '按形状')); this._fb('这次应该按“' + (p.cue === 'color' ? '颜色' : '形状') + '”判断，' + (correctSide === 'left' ? '选左边' : '选右边') + '。', 'warn'); }
        else { this._inst('这轮没有作答'); this._fb('这轮没有作答。看清楚线索再按钮。', 'warn'); }
      } else { this._inst('已记录 · 准备下一次'); this._fb(''); }
      await this.sleep(isPractice ? 650 : 260, 20);
      this._fb(''); this._setShape(p, false);
      return { condition: p.condition, outcome, correct, responded: res.responded, rt: res.responded ? rt : null, omission: !res.responded, commissions, extra: { cue: p.cue, switchFlag: !!p.switch, warmup: !!p.warmup, color: p.color, shape: p.shape, correctSide: correctSide, answer: answer, earlyClicks: this._earlyClicks, earlyClicksWithin300ms: earlyWithin300, earlyClickGapsMs: this._earlyTimes.map(function (t) { return Math.round(onset - t); }).slice(-12) } };
    }
  }

  class DelayWaitTask extends Base {
    arenaTemplate() {
      return [
        '<div class="v2-arena-topline"><span>延迟等待 · 可选</span><span data-test-instruction>先等一等</span></div>',
        '<div class="v2-wait-wrap">',
        '  <div class="v2-wait-orb" data-wait-orb data-state="wait"><span class="v2-wait-ring"></span><span data-wait-label>等</span></div>',
        '  <div class="v2-wait-message" data-wait-message>先不要点击，等它变成金色</div>',
        '  <button type="button" class="v2-abandon-btn" data-wait-abandon>放弃本轮</button>',
        '</div>',
        '<div class="v2-arena-feedback" data-feedback aria-live="polite"></div>'
      ].join('');
    }
    footerHint() { return '等圆形变成金色再点击 / 轻触 / 按空格；提前点击会被记录，但可以继续等；可随时放弃本轮'; }
    introHTML() {
      return this.overlayCard({
        kicker: '有些事，只能等它发生', title: '先等一等，等到金色再点。',
        body: '点击开始后，圆形会保持深色一段时间。请等它变成金色后再点击。如果提前点了，不会结束本轮，但会被记录为一次提前点击。你也可以选择“放弃本轮”。',
        extra: '<div class="v2-demo-row"><span class="v2-demo-dot is-wait">等</span><span class="v2-demo-arrow">→</span><span class="v2-demo-dot is-gold">点</span></div><ul class="v2-rule-list"><li>等待时长约 3–9 秒；金色目标出现后 1.8 秒内点击有效。</li><li>正式 <b>' + this.cfg.main + '</b> 次 + 练习 1 次；这个任务完全可选，可以跳过。</li><li>它记录的只是等待中的点击行为和选择，不是“自控力好坏”的标签。</li></ul>',
        actions: this.actionButton('开始练习', 'practice') + '<button type="button" class="btn btn--ghost-light btn--lg" data-overlay-action="skip">跳过此任务</button>',
        foot: '可跳过 · 不影响其余任务与报告完整性'
      });
    }
    itiRange(practice) { return practice ? [220, 320] : [480, 800]; }
    _inst(t) { const e = this.arenaEl.querySelector('[data-test-instruction]'); if (e) e.textContent = t; }
    _fb(t, tone) { const e = this.arenaEl.querySelector('[data-feedback]'); if (e) { e.textContent = t || ''; e.className = 'v2-arena-feedback' + (tone ? ' is-' + tone : ''); } }
    _orb(state, label) {
      const o = this.arenaEl.querySelector('[data-wait-orb]'); if (o) o.setAttribute('data-state', state);
      const l = this.arenaEl.querySelector('[data-wait-label]'); if (l) l.textContent = label;
    }
    _msg(t) { const e = this.arenaEl.querySelector('[data-wait-message]'); if (e) e.textContent = t; }
    _abandonBtn(disabled) { const b = this.arenaEl.querySelector('[data-wait-abandon]'); if (b) b.disabled = !!disabled; }
    onPracticeStart() { this._instantPause = false; this._fb('', ''); this._abandonResolve = null; }
    onMainStart() { this.onPracticeStart(); }
    practiceStatsHTML(trials) {
      const g = Metrics.groupStats(trials); const sp = Metrics.taskSpecificOf('delay_wait', trials);
      return this.statBlock(g.correct + ' / ' + g.total, '成功等到的试次') + this.statBlock(sp.earlyClicksTotal || 0, '提前点击');
    }
    handlePointerDown(e) {
      if (!this._awaitingTrial) return;
      if (noResponseTarget(e)) return;
      const abandon = e.target.closest && e.target.closest('[data-wait-abandon]');
      if (abandon) {
        if (!abandon.disabled && this._trialStage === 'waiting' && this._abandonResolve) { e.preventDefault(); const r = this._abandonResolve; this._abandonResolve = null; r('abandoned'); }
        return;
      }
      if (this._trialStage === 'waiting') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._fb('还没到，继续等一等 · 已记录一次提前点击', 'warn'); }
      else if (this._trialStage === 'target') { e.preventDefault(); this._keyboard = false; this.respond({ via: 'pointer' }); }
    }
    handleKey(e) {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (!this._awaitingTrial) return;
      e.preventDefault();
      if (this._trialStage === 'waiting') { this._earlyClicks += 1; this._earlyTimes.push(performance.now()); this._fb('还没到，继续等一等 · 已记录一次提前点击', 'warn'); }
      else if (this._trialStage === 'target') { this._keyboard = true; this.respond({ via: 'key' }); }
    }
    async runTrial(planItem, i, isPractice) {
      const delay = this._dur(planItem.delayMs, 600);
      this._earlyClicks = 0; this._earlyTimes = []; this._keyboard = false; this._awaitingTrial = true; this._trialStage = 'waiting';
      this._fb('', ''); this._orb('wait', '等'); this._msg('先不要点击，等它变成金色'); this._abandonBtn(false); this._inst('耐心等一等 · 不要提前点击');
      this.setArenaState('waiting'); this.setTest({ 'data-test-state': 'waiting', 'data-test-delay-ms': String(Math.round(delay)) });
      let abandonResolve; const abandonPromise = new Promise(res => { abandonResolve = res; this._abandonResolve = (val) => res(val); });
      const waitStart = performance.now();
      const delayPromise = this.sleepActual(delay).then(function () { return 'target'; });
      const signal = await Promise.race([delayPromise, abandonPromise]);
      const waitActual = performance.now() - waitStart;
      this._abandonResolve = null;
      if (signal === 'abandoned') {
        this._awaitingTrial = false; this._trialStage = 'idle'; this._abandonBtn(true); this._orb('idle', '—'); this._msg('已放弃本轮'); this._inst('已放弃本轮'); this._fb('已放弃本轮等待', 'warn');
        this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-delay-ms': null });
        this.setTrialTiming({ waitMs: Math.round(waitActual), wantedDelayMs: Math.round(delay), abandonedAtMs: Math.round(waitActual) });
        await this.sleep(isPractice ? 650 : 260, 20); this._fb('');
        return { condition: planItem.condition, outcome: 'abandoned', correct: false, responded: false, rt: null, omission: false, commissions: this._earlyClicks, extra: { delayMs: Math.round(delay), earlyClicks: this._earlyClicks, abandoned: true, targetShown: false } };
      }
      this._trialStage = 'target'; this._orb('gold', '点'); this._msg('就是现在，点击！'); this._inst('金色出现了 · 现在点击'); this._abandonBtn(true); this._fb('');
      this.setArenaState('target'); this.setTest({ 'data-test-state': 'target' });
      this.telemetry.setTargetZone(this.arenaEl.querySelector('[data-wait-orb]').getBoundingClientRect());
      const targetOnset = performance.now();
      const res = await this.waitForResponse(1800, 460);
      const earlyWithin300 = this._earlyTimes.filter(function (t) { const gap = targetOnset - t; return gap >= 0 && gap <= 300; }).length;
      this.setTrialTiming({ waitMs: Math.round(waitActual), wantedDelayMs: Math.round(delay), stimulusDurationMs: Math.round((res.responded ? res.t : performance.now()) - targetOnset), responseWindowMs: 1800 });
      this._awaitingTrial = false; this._trialStage = 'idle'; this.telemetry.clearTargetZone(); this._abandonBtn(true);
      this._orb('idle', '—'); this._msg('这一轮结束了'); this.setArenaState('feedback'); this.setTest({ 'data-test-state': 'feedback', 'data-test-delay-ms': null });
      const rt = res.responded ? max(1, round(res.t - targetOnset)) : null;
      const correct = !!res.responded;
      const outcome = res.responded ? 'hit' : 'omission';
      if (isPractice) {
        if (res.responded) { this._inst('✓ 点到了'); this._fb(this._earlyClicks ? '点到了！不过之前有 ' + this._earlyClicks + ' 次提前点击。' : '✓ 等到了，也点得正是时候。', this._earlyClicks ? 'warn' : 'good'); }
        else { this._inst('目标出现后没有点到'); this._fb('金色目标只有 1.8 秒，可以再试一试。', 'warn'); }
      } else { this._inst('已记录 · 准备下一次'); this._fb(''); }
      await this.sleep(isPractice ? 680 : 260, 20);
      this._fb('');
      return { condition: planItem.condition, outcome, correct, responded: res.responded, rt: res.responded ? rt : null, omission: !res.responded, commissions: this._earlyClicks, extra: { delayMs: Math.round(delay), earlyClicks: this._earlyClicks, earlyClicksWithin300ms: earlyWithin300, earlyClickGapsMs: this._earlyTimes.map(function (t) { return Math.round(targetOnset - t); }).slice(-12), abandoned: false, targetShown: true } };
    }
  }

  V2.TaskClasses = V2.TaskClasses || {};
  V2.TaskClasses.simple_rt = SimpleRtTask;
  V2.TaskClasses.go_nogo = GoNogoTask;
  V2.TaskClasses.sart = SartTask;
  V2.TaskClasses.flanker = FlankerTask;
  V2.TaskClasses.visual_search = VisualSearchTask;
  V2.TaskClasses.time_estimation = TimeEstimationTask;
  V2.TaskClasses.working_memory = WorkingMemoryTask;
  V2.TaskClasses.task_switching = TaskSwitchingTask;
  V2.TaskClasses.delay_wait = DelayWaitTask;
})(typeof window !== 'undefined' ? window : globalThis);
