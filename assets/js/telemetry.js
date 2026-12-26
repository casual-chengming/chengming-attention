/* 澄明 v3 · 指针微行为遥测 + 统一任务会话基础引擎
 * 只采集指针移动 / 点击微结构与页面可见性事件；不采集键盘内容、摄像头、麦克风或生物识别数据。
 * v3：移动事件按约 55Hz（≥16ms 间隔）采样、记录采样统计；TaskBase 增加理解检查、练习门槛、
 * 中段注意力确认、短休息流程支撑、逐试次 timing 与协议字段。
 */
(function (global) {
  'use strict';
  const V2 = global.ADHDV2 = global.ADHDV2 || {};
  const Data = V2.Data;
  const Metrics = V2.Metrics;

  function abortError() { const e = new Error('TASK_ABORTED'); e.name = 'TaskAborted'; return e; }
  function isAbort(err) { return !!(err && err.name === 'TaskAborted'); }
  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function nowMs() { return performance.now(); }
  function toArray(v) { return Array.isArray(v) ? v : []; }

  class Telemetry {
    constructor(rootEl) {
      this.rootEl = rootEl;
      this.events = [];
      this.trialActive = false;
      this.t0 = 0;
      this.targetZone = null;
      this.targetZoneNorm = null;
      this.uiDown = false;
      this._lastMoveSampleT = null;
      this._sampleIntervals = [];
      this._bound = {
        move: this._onMove.bind(this), down: this._onDown.bind(this), up: this._onUp.bind(this), cancel: this._onUp.bind(this)
      };
      rootEl.addEventListener('pointermove', this._bound.move);
      rootEl.addEventListener('pointerdown', this._bound.down);
      rootEl.addEventListener('pointerup', this._bound.up);
      rootEl.addEventListener('pointercancel', this._bound.cancel);
    }
    destroy() {
      this.rootEl.removeEventListener('pointermove', this._bound.move);
      this.rootEl.removeEventListener('pointerdown', this._bound.down);
      this.rootEl.removeEventListener('pointerup', this._bound.up);
      this.rootEl.removeEventListener('pointercancel', this._bound.cancel);
    }
    _ignored(target) { return !!(target && target.closest && target.closest('[data-ui]')); }
    _norm(clientX, clientY, rect) {
      return [r3(clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1)), r3(clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1))];
    }
    _add(type, e, extra) {
      if (!this.trialActive) return;
      const rect = this.rootEl.getBoundingClientRect();
      const norm = this._norm(e.clientX, e.clientY, rect);
      this.events.push(Object.assign({
        type: type, t: r2(nowMs() - this.t0), x: e.clientX, y: e.clientY, nx: norm[0], ny: norm[1],
        pointerId: e.pointerId === undefined ? 1 : e.pointerId, pointerType: e.pointerType || 'mouse'
      }, extra || {}));
    }
    _onMove(e) {
      if (!this.trialActive || this._ignored(e.target)) return;
      // v3：约 55Hz 采样上限（16ms），down/up 关键事件不丢；保留采样间隔统计。
      const t = nowMs();
      if (this._lastMoveSampleT !== null && (t - this._lastMoveSampleT) < 16) return;
      if (this._lastMoveSampleT !== null) this._sampleIntervals.push(t - this._lastMoveSampleT);
      this._lastMoveSampleT = t;
      this._add('move', e);
    }
    _onDown(e) {
      if (!this.trialActive) return;
      if (this._ignored(e.target)) { this.uiDown = true; return; }
      this.uiDown = false;
      this._add('down', e);
    }
    _onUp(e) {
      if (!this.trialActive) return;
      if (this.uiDown) { this.uiDown = false; return; }
      if (this._ignored(e.target)) return;
      this._add('up', e);
    }
    beginTrial() {
      this.events = [];
      this.targetZone = null;
      this.targetZoneNorm = null;
      this.uiDown = false;
      this._lastMoveSampleT = null;
      this._sampleIntervals = [];
      this.t0 = nowMs();
      this.trialActive = true;
    }
    endTrial() { this.trialActive = false; }
    setTargetZone(rect) {
      if (!rect || !(rect.width > 0) || !(rect.height > 0)) { this.targetZone = null; this.targetZoneNorm = null; return; }
      this.targetZone = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
      const rr = this.rootEl.getBoundingClientRect();
      this.targetZoneNorm = { x: r3((rect.left - rr.left) / Math.max(1, rr.width)), y: r3((rect.top - rr.top) / Math.max(1, rr.height)), w: r3(rect.width / Math.max(1, rr.width)), h: r3(rect.height / Math.max(1, rr.height)) };
    }
    clearTargetZone() { this.targetZone = null; this.targetZoneNorm = null; }
    _inZone(x, y) { const z = this.targetZone; return !!(z && x >= z.left && x <= z.right && y >= z.top && y <= z.bottom); }
    summarize(options) {
      const opts = options || {};
      const ev = this.events.slice();
      const downs = ev.filter(function (e) { return e.type === 'down'; });
      const pts = ev.filter(function (e) { return e.type === 'move' || e.type === 'down' || e.type === 'up'; });
      const firstDown = downs[0] || null;
      let pointerType = 'none';
      if (downs.length) {
        const types = {};
        downs.forEach(function (d) { if (d.pointerType) types[d.pointerType] = 1; });
        const keys = Object.keys(types);
        pointerType = keys.length > 1 ? 'mixed' : (keys[0] || 'mouse');
      } else if (opts.keyboard) pointerType = 'keyboard';
      // 路径 / 速度 / 急停
      let pathLength = 0, straightDistance = 0, meanSpeed = null, maxSpeed = null, stops = 0, speedList = [];
      if (pts.length >= 2) {
        for (let i = 1; i < pts.length; i++) {
          const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y;
          pathLength += Math.sqrt(dx * dx + dy * dy);
          const dt = pts[i].t - pts[i - 1].t;
          if (dt > 0.5) {
            const v = Math.sqrt(dx * dx + dy * dy) / dt;
            if (v < 80) speedList.push(v); // 忽略异常跳点
          }
        }
        const f = pts[0], l = pts[pts.length - 1];
        straightDistance = Math.sqrt((l.x - f.x) * (l.x - f.x) + (l.y - f.y) * (l.y - f.y));
        if (speedList.length) {
          meanSpeed = r3(speedList.reduce(function (a, b) { return a + b; }, 0) / speedList.length);
          maxSpeed = r3(Math.max.apply(null, speedList));
          let armed = false;
          speedList.forEach(function (v) { if (v > 0.25) armed = true; else if (armed && v < 0.08) { stops += 1; armed = false; } });
        }
      }
      const pathRatio = straightDistance > 3 && pathLength > 3 ? r3(pathLength / straightDistance) : null;
      // 按下 / 抬起时长
      let pressSum = 0, pressN = 0;
      const activeDowns = {};
      ev.forEach(function (e) {
        if (e.type === 'down') activeDowns[e.pointerId] = e.t;
        else if (e.type === 'up' && activeDowns[e.pointerId] !== undefined) {
          const d = e.t - activeDowns[e.pointerId];
          if (d >= 0) { pressSum += d; pressN += 1; }
          delete activeDowns[e.pointerId];
        }
      });
      const pressMs = pressN ? r2(pressSum / pressN) : null;
      // 点击前微停顿：首次按下前最后一次移动
      let preClickPauseMs = null;
      if (firstDown) {
        let lastMove = null;
        for (let i = 0; i < ev.length; i++) {
          if (ev[i] === firstDown) break;
          if (ev[i].type === 'move') lastMove = ev[i];
        }
        preClickPauseMs = lastMove ? r2(Math.max(0, firstDown.t - lastMove.t)) : 0;
      }
      // 连点 / 双击
      let extraTaps = 0, doubleClicks = 0;
      for (let i = 1; i < downs.length; i++) {
        const dt = downs[i].t - downs[i - 1].t;
        const dist = Math.sqrt(Math.pow(downs[i].x - downs[i - 1].x, 2) + Math.pow(downs[i].y - downs[i - 1].y, 2));
        if (dt < 300) extraTaps += 1;
        if (dt < 300 && dist < 24) doubleClicks += 1;
      }
      // 目标区进入 / 离开 / 悬停
      let targetEntries = null, targetExits = null, hoverMs = null;
      if (this.targetZone) {
        targetEntries = 0; targetExits = 0; hoverMs = 0;
        let inside = false, enterT = 0;
        const endLimit = firstDown ? firstDown.t : (pts.length ? pts[pts.length - 1].t : 0);
        for (let i = 0; i < ev.length; i++) {
          const e = ev[i];
          if (e === firstDown) {
            if (this._inZone(e.x, e.y) && inside) hoverMs += Math.max(0, e.t - enterT);
            break;
          }
          if (e.type !== 'move' && e.type !== 'down') continue;
          const insideNow = this._inZone(e.x, e.y);
          if (insideNow && !inside) { targetEntries += 1; inside = true; enterT = e.t; }
          else if (!insideNow && inside) { targetExits += 1; inside = false; hoverMs += Math.max(0, e.t - enterT); }
        }
        if (inside && firstDown) hoverMs += Math.max(0, firstDown.t - enterT);
        if (firstDown && !this._inZone(firstDown.x, firstDown.y)) { /* 未进入目标区时直接点击，保持 hover=0 / 无条目 */ }
        targetEntries = r3(targetEntries); targetExits = r3(targetExits); hoverMs = r2(hoverMs);
      }
      const taps = downs.length;
      const moveCount = ev.filter(function (e) { return e.type === 'move'; }).length;
      const intervals = this._sampleIntervals.slice();
      const samplingIntervalMs = intervals.length ? Math.round((intervals.reduce(function (a, b) { return a + b; }, 0) / intervals.length) * 10) / 10 : (moveCount ? 16 : null);
      return {
        pointerType: pointerType,
        pathLength: r2(pathLength), straightDistance: r2(straightDistance), pathRatio: pathRatio,
        meanSpeed: meanSpeed, maxSpeed: maxSpeed, stops: stops,
        targetEntries: targetEntries, targetExits: targetExits, hoverMs: hoverMs,
        preClickPauseMs: preClickPauseMs, pressMs: pressMs,
        taps: taps, extraTaps: extraTaps, doubleClicks: doubleClicks, keyboardResponded: !!opts.keyboard,
        pointerSamples: moveCount, samplingIntervalMs: samplingIntervalMs
      };
    }
    getTrajectory() {
      if (!this.trialActive) return null;
      const ev = this.events.filter(function (e) { return e.type === 'move' || e.type === 'down' || e.type === 'up'; });
      if (ev.length < 2) return null;
      let samples = ev.map(function (e) { return [e.t, e.nx, e.ny]; });
      if (samples.length > 80) {
        const out = []; const step = (samples.length - 1) / 79;
        for (let i = 0; i < 80; i++) out.push(samples[Math.round(i * step)]);
        samples = out;
      }
      const rect = this.rootEl.getBoundingClientRect();
      return { aspect: r3(rect.width / Math.max(1, rect.height)), targetZone: this.targetZoneNorm, samples: samples };
    }
  }

  const scaledFloorDefault = 18;

  class TaskBase {
    constructor(rootEl, options) {
      this.root = rootEl;
      this.opts = options || {};
      this.key = this.opts.key;
      this.mode = this.opts.mode;
      this.meta = Data.taskMeta(this.key);
      this.cfg = Data.taskConfig(this.key, this.mode);
      this.e2e = !!this.opts.e2e;
      this.timeScale = this.e2e ? (this.opts.e2eSpeed || 0.06) : 1;
      this.startedAtMs = Date.now();
      this.startedAt = new Date(this.startedAtMs).toISOString();
      this.destroyed = false; this.left = false; this.leaving = false; this.phase = 'intro';
      this.pauseRequested = false; this.pauseReason = 'pause';
      this.timers = new Set(); this._responder = null; this._responderResolve = null;
      this._keyboard = false;
      this.afterSwitchLeft = 0; this._hiddenFlag = !!document.hidden; this._blurFlag = false; this._awayActive = !!document.hidden; this._awayStart = document.hidden ? nowMs() : null; this._activePerfStart = document.hidden ? null : nowMs(); this._blurTimer = null; this._limitTimer = null;
      this.context = { tabSwitches: 0, windowBlurs: 0, awayMs: 0, activeMs: 0, afterSwitchTrials: [] };
      this.trials = []; this.practiceTrials = []; this.trajectories = []; this.practiceCompleted = false;
      this.practiceAttempts = 0; this.practiceAccuracy = null; this.practiceGatePassed = false;
      this.ruleCheck = { passed: false, attempts: 0, failures: 0, questionCount: 0, passedAt: null };
      this.attentionChecks = []; this._quizIndex = 0; this._attentionCurrent = null; this._attentionResolve = null;
      this._trialTiming = {}; this._lastIti = null;
      this.currentIndex = 0; this.currentPlan = null; this.currentIsPractice = false;
      const resume = this.opts.resume && this.opts.resume.status === 'in_progress' ? this.opts.resume : null;
      if (resume) {
        this.seed = resume.seed;
        this.plan = toArray(resume.plan);
        this.startedAt = resume.startedAt || this.startedAt;
        this.trials = toArray(resume.trials).slice();
        this.trajectories = toArray(resume.trajectories).slice(0, 3);
        this.practiceCompleted = !!resume.practiceCompleted;
        this.practiceAttempts = isNum(resume.practiceAttempts) ? resume.practiceAttempts : 0;
        this.practiceAccuracy = isNum(resume.practiceAccuracy) ? resume.practiceAccuracy : null;
        this.practiceGatePassed = resume.practiceGatePassed === true;
        this.ruleCheck = Object.assign({ passed: false, attempts: 0, failures: 0, questionCount: 0, passedAt: null }, resume.ruleCheck || {});
        this.attentionChecks = toArray(resume.attentionChecks).slice();
        this.context = Object.assign({ tabSwitches: 0, windowBlurs: 0, awayMs: 0, activeMs: 0, afterSwitchTrials: [] }, resume.context || {});
        this.startedAtMs = Date.parse(this.startedAt) || Date.now();
      } else {
        this.seed = this.opts.seed || Math.floor(Math.random() * 1000000000);
        this.plan = [];
      }
      if (!this.plan.length) this.plan = Data.makePlan(this.key, this.mode, this.seed);
      this.context.activeMs = isNum(this.context.activeMs) ? Math.max(0, this.context.activeMs) : 0;
      this.context.awayMs = isNum(this.context.awayMs) ? Math.max(0, this.context.awayMs) : 0;
      this.earlyStop = null;
      this._renderShell();
      this.telemetry = new Telemetry(this.root);
      this._boundPointer = this._onPointerDown.bind(this);
      this._boundKey = this._onKeyDown.bind(this);
      this._boundClick = this._onClick.bind(this);
      this._boundVis = this._onVisibility.bind(this);
      this._boundBlur = this._onBlur.bind(this);
      this._boundFocus = this._onFocus.bind(this);
      this.root.addEventListener('pointerdown', this._boundPointer);
      this.root.addEventListener('click', this._boundClick);
      window.addEventListener('keydown', this._boundKey);
      document.addEventListener('visibilitychange', this._boundVis);
      window.addEventListener('blur', this._boundBlur);
      window.addEventListener('focus', this._boundFocus);
      const self = this;
      this._limitTimer = setInterval(function () { try { self._enforceTimingLimit(); } catch (e) { /* abort controlled */ } }, 1000);
      this.onMount && this.onMount();
      this.start().catch(this._handleAsyncError.bind(this));
    }

    /* ---------- 时间与中断 ---------- */
    _dur(ms, floor) {
      if (!this.e2e) return Math.max(0, ms);
      const f = floor === undefined ? scaledFloorDefault : floor;
      return Math.max(f, Math.round(ms * this.timeScale));
    }
    sleep(ms, floor) {
      return new Promise((resolve, reject) => {
        if (this.destroyed || this.left) { reject(abortError()); return; }
        const entry = { id: 0, reject: reject, kind: 'sleep' };
        entry.id = setTimeout(() => { this.timers.delete(entry); resolve(); }, this._dur(ms, floor));
        this.timers.add(entry);
      });
    }
    sleepActual(ms) {
      return new Promise((resolve, reject) => {
        if (this.destroyed || this.left) { reject(abortError()); return; }
        const entry = { id: 0, reject: reject, kind: 'sleep' };
        entry.id = setTimeout(() => { this.timers.delete(entry); resolve(); }, Math.max(0, ms));
        this.timers.add(entry);
      });
    }
    _rejectAllTimers() {
      const entries = Array.from(this.timers);
      this.timers.clear();
      entries.forEach(function (e) { try { clearTimeout(e.id); } catch (_) { /* noop */ } if (e.reject) { try { e.reject(abortError()); } catch (_) { /* noop */ } } });
      this._responder = null;
    }
    _handleAsyncError(err) {
      if (isAbort(err) || this.left || this.destroyed) return;
      console.error('[task]', this.key, err);
      if (this.opts.onError) this.opts.onError(err);
    }
    _cleanup() {
      if (this.destroyed) return;
      this.destroyed = true;
      this._rejectAllTimers();
      if (this._blurTimer) { clearTimeout(this._blurTimer); this._blurTimer = null; }
      if (this._limitTimer) { clearInterval(this._limitTimer); this._limitTimer = null; }
      this.root.removeEventListener('pointerdown', this._boundPointer);
      this.root.removeEventListener('click', this._boundClick);
      window.removeEventListener('keydown', this._boundKey);
      document.removeEventListener('visibilitychange', this._boundVis);
      window.removeEventListener('blur', this._boundBlur);
      window.removeEventListener('focus', this._boundFocus);
      if (this.telemetry) this.telemetry.destroy();
    }
    destroy() {
      if (this.destroyed) return;
      this.leaving = true; this._cleanup();
    }

    /* ---------- 计时（单调时钟）与注意力切换（away 取并集） ---------- */
    _timingActiveNow(now) { now = now === undefined ? nowMs() : now; return Math.max(0, this.context.activeMs || 0) + (this._activePerfStart !== null ? Math.max(0, now - this._activePerfStart) : 0); }
    _timingAwayNow(now) { now = now === undefined ? nowMs() : now; return Math.max(0, this.context.awayMs || 0) + (this._awayActive && this._awayStart !== null ? Math.max(0, now - this._awayStart) : 0); }
    _flushActive(now) { if (this._activePerfStart !== null) { this.context.activeMs = this._timingActiveNow(now); this._activePerfStart = null; } }
    _setAwayState(desired) {
      if (this.destroyed || this.leaving) return;
      desired = !!desired; const now = nowMs();
      if (desired && !this._awayActive) {
        this._flushActive(now); this._awayActive = true; this._awayStart = now;
      } else if (!desired && this._awayActive) {
        this.context.awayMs = this._timingAwayNow(now); this._awayActive = false; this._awayStart = null;
        this.afterSwitchLeft = 3;
        if (this.phase === 'main' || this.phase === 'practice') this._persistDraft();
        this._activePerfStart = now;
      }
    }
    _enforceTimingLimit() {
      if (this.destroyed || this.leaving) return;
      const now = nowMs(); const active = this._timingActiveNow(now); const lim = Data.TIMING_LIMITS || {};
      let code = null, reason = '';
      if (isNum(lim.taskActiveMs) && active > lim.taskActiveMs) {
        code = 'task_time_limit'; reason = '本任务有效作答时间已超过 ' + Math.round(lim.taskActiveMs / 60000) + ' 分钟，系统已中止并标记为需重测。请休息后再开始；不要长时间把任务页面挂在后台。';
      } else if (isNum(lim.sessionActiveMs) && (isNum(this.opts.sessionActiveBefore) ? this.opts.sessionActiveBefore : 0) + active > lim.sessionActiveMs) {
        code = 'session_time_limit'; reason = '本次会话的有效作答时间已超过 ' + Math.round(lim.sessionActiveMs / 60000) + ' 分钟，系统已中止当前任务并标记为需重测。请改天在状态较稳定时重新开始。';
      }
      if (!code) return;
      this.earlyStop = { code: code, reason: reason, atTrial: this.trials.length, at: new Date().toISOString() };
      this.phase = 'done'; this._complete(); throw abortError();
    }
    _onVisibility() {
      if (this.destroyed || this.phase === 'done') return;
      if (document.hidden) {
        if (this._blurTimer) { clearTimeout(this._blurTimer); this._blurTimer = null; }
        this._hiddenFlag = true; this._setAwayState(true);
      } else if (this._hiddenFlag) {
        this._hiddenFlag = false; this.context.tabSwitches += 1;
        this._setAwayState(this._blurFlag);
      }
    }
    _onBlur() {
      if (this.destroyed || this.phase === 'done') return;
      if (this._blurTimer) clearTimeout(this._blurTimer);
      this._blurTimer = setTimeout(() => {
        this._blurTimer = null;
        if (this.destroyed || document.hidden || this._blurFlag) return;
        this._blurFlag = true; this.context.windowBlurs += 1; this._setAwayState(true);
      }, 90);
    }
    _onFocus() {
      if (this.destroyed || this.phase === 'done') return;
      if (this._blurTimer) { clearTimeout(this._blurTimer); this._blurTimer = null; }
      if (this._blurFlag) { this._blurFlag = false; this._setAwayState(this._hiddenFlag); }
    }

    /* ---------- 渲染壳层 ---------- */
    _renderShell() {
      const m = this.meta;
      this.root.innerHTML = [
        '<div class="v2-task-card" data-task-key="' + this.key + '">',
        '  <div class="v2-task-head">',
        '    <div class="v2-task-title"><span class="eyebrow">' + m.index + ' / ' + m.en + '</span><h1>' + m.title + '</h1><p>' + m.desc + '</p></div>',
        '    <div class="v2-task-progress" data-ui>',
        '      <div class="progress-meta"><span data-phase-label>准备</span><strong data-counter>—</strong></div>',
        '      <div class="progress-track" aria-hidden="true"><span data-progress-bar></span></div>',
        '      <p class="progress-note" data-progress-note></p>',
        '    </div>',
        '  </div>',
        '  <div class="v2-arena v2-arena--' + this.key + '" data-arena>' + this.arenaTemplate() + '<div class="v2-overlay" data-overlay></div></div>',
        '  <div class="v2-task-foot" data-ui>',
        '    <div class="v2-task-hint">' + (this.footerHint ? this.footerHint() : '') + '</div>',
        '    <div class="v2-task-buttons"><button type="button" class="btn btn--ghost btn--sm" data-pause>暂停</button><button type="button" class="text-button" data-exit>保存并退出</button></div>',
        '  </div>',
        '</div>'
      ].join('');
      this.arenaEl = this.root.querySelector('[data-arena]');
      this.overlayEl = this.root.querySelector('[data-overlay]');
      this.counterEl = this.root.querySelector('[data-counter]');
      this.barEl = this.root.querySelector('[data-progress-bar]');
      this.phaseLabelEl = this.root.querySelector('[data-phase-label]');
      this.progressNoteEl = this.root.querySelector('[data-progress-note]');
      this.pauseBtn = this.root.querySelector('[data-pause]');
      this.exitBtn = this.root.querySelector('[data-exit]');
    }
    setArenaState(state, extra) { if (this.arenaEl) { this.arenaEl.setAttribute('data-test-state', state || ''); Object.keys(extra || {}).forEach(k => this.arenaEl.setAttribute(k, extra[k])); } }
    setTest(attrs) { if (!this.arenaEl) return; Object.keys(attrs || {}).forEach(k => { if (attrs[k] === null || attrs[k] === undefined) this.arenaEl.removeAttribute(k); else this.arenaEl.setAttribute(k, String(attrs[k])); }); }
    /** v3：逐试次实际计时元数据（由任务在 runTrial 中写入实际刺激 / 反应窗时长；Base 记录 ISI 与总时长）。 */
    setTrialTiming(patch) { this._trialTiming = Object.assign({}, this._trialTiming || {}, patch || {}); }
    updateProgress(phaseLabel, done, total, note) {
      if (this.phaseLabelEl) this.phaseLabelEl.textContent = phaseLabel;
      if (this.counterEl) this.counterEl.textContent = total ? done + ' / ' + total : '—';
      if (this.barEl) this.barEl.style.width = (total ? Math.min(100, done / total * 100) : 0) + '%';
      if (this.progressNoteEl && note !== undefined) this.progressNoteEl.textContent = note;
    }
    showOverlay(html, mode) {
      this.overlayEl.innerHTML = html;
      this.overlayEl.classList.add('is-visible');
      this.overlayEl.setAttribute('data-overlay-mode', mode || '');
      this.overlayEl.scrollTop = 0;
      this.setArenaState(mode === 'countdown' ? 'countdown' : mode || 'overlay');
    }
    hideOverlay() {
      this.overlayEl.classList.remove('is-visible');
      this.overlayEl.innerHTML = '';
      this.overlayEl.removeAttribute('data-overlay-mode');
    }
    overlayCard(o) {
      return [
        '<div class="v2-overlay-card ' + (o.wide ? 'is-wide' : '') + '">',
        '  <span class="v2-overlay-kicker">' + (o.kicker || '') + '</span>',
        o.title ? '<h2>' + o.title + '</h2>' : '',
        o.body ? '<p>' + o.body + '</p>' : '',
        o.extra || '',
        '  <div class="v2-overlay-actions">' + (o.actions || '') + '</div>',
        o.foot ? '<p class="v2-overlay-foot">' + o.foot + '</p>' : '',
        '</div>'
      ].join('');
    }
    actionButton(label, action, style) {
      return '<button type="button" class="btn ' + (style || 'btn--warm') + ' btn--lg" data-overlay-action="' + action + '">' + label + '</button>';
    }
    statBlock(n, label) { return '<div class="v2-practice-stat"><strong>' + n + '</strong><span>' + label + '</span></div>'; }
    practiceStatsHTML(trials) {
      const g = Metrics.groupStats(trials);
      return this.statBlock(g.correct + ' / ' + g.total, '练习正确') + this.statBlock(g.accuracy === null ? '—' : Metrics.pct(g.accuracy), '正确率') + this.statBlock(Metrics.pct(this._practiceThreshold()) + ' 以上', '进入正式要求');
    }
    resumeIntro() {
      const done = this.trials.length, total = this.plan.length;
      return this.overlayCard({
        kicker: '继续完成 ' + this.meta.title, title: '进度已保存，接着来吧。',
        body: '你已完成 <b>' + done + ' / ' + total + '</b> 个正式试次。已完成的部分会保留；从这里继续，不会从头开始。',
        extra: '<div class="v2-practice-stats">' + this.statBlock(done + ' / ' + total, '正式进度') + '</div>',
        actions: this.actionButton(done ? '继续正式测试' : '开始正式测试', 'main') + this.actionButton('返回流程概览', 'leave', 'btn--ghost-light'),
        foot: '练习与正式数据分开保存 · 暂停只会在当前试次结束后生效'
      });
    }

    /* ---------- 流 程 ---------- */
    async start() {
      this.updateProgress('准备', 0, this.cfg.practice, '先练习几次，熟悉节奏；练习不计入报告。');
      this._updatePauseButton();
      if (this.practiceCompleted) {
        if (!this.practiceGatePassed) { this._practiceGateFailed(); return; }
        if (!this.ruleCheck.passed) { this._startRuleCheck(); return; }
        this.showOverlay(this.resumeIntro(), 'resume');
        return;
      }
      this.showOverlay(this.introHTML(), 'intro');
    }
    _updatePauseButton() {
      if (!this.pauseBtn) return;
      if (this.phase === 'practice' || this.phase === 'main') {
        this.pauseBtn.disabled = false;
        this.pauseBtn.textContent = this.pauseRequested ? '本次试次后暂停…' : '暂停';
      } else {
        this.pauseBtn.disabled = false;
        this.pauseBtn.textContent = '暂停';
      }
    }
    requestPause(reason) {
      if (this.destroyed || this.leaving) return;
      if ((this.phase === 'practice' || this.phase === 'main') && !this._instantPause) {
        this.pauseRequested = true; this.pauseReason = reason || 'pause';
        this._updatePauseButton();
        if (this.opts.onPausePending) this.opts.onPausePending(this.key);
      } else {
        this._leave(reason || 'pause');
      }
    }
    _leave(reason) {
      if (this.leaving || this.destroyed) return;
      this.leaving = true;
      const draft = this.getDraft('in_progress');
      this._cleanup();
      if (this.opts.onPause) this.opts.onPause(draft, reason || 'pause');
    }
    _persistDraft() {
      if (this.leaving || this.destroyed) return;
      if (this.opts.onProgress) this.opts.onProgress(this.getDraft('in_progress'));
    }
    getDraft(status) {
      return {
        seed: this.seed, plan: this.plan, status: status || 'in_progress', startedAt: this.startedAt,
        updatedAt: new Date().toISOString(), practiceCompleted: this.practiceCompleted,
        practiceAttempts: this.practiceAttempts, practiceAccuracy: this.practiceAccuracy, practiceGatePassed: this.practiceGatePassed,
        ruleCheck: Object.assign({}, this.ruleCheck), attentionChecks: this.attentionChecks.map(function (x) { return Object.assign({}, x); }),
        protocolVersion: Data.PROTOCOL_VERSION || 'v3-validity-3.0.1',
        trials: this.trials.slice(), trajectories: this.trajectories.slice(0, 3),
        context: Object.assign({}, this.context, {
          activeMs: Math.round(this._timingActiveNow()), awayMs: Math.round(this._timingAwayNow()), spanMs: Math.round(Math.max(0, Date.now() - this.startedAtMs)), pausedMs: Math.round(Math.max(0, Math.max(0, Date.now() - this.startedAtMs) - this._timingActiveNow() - this._timingAwayNow())),
          afterSwitchTrials: this.trials.map(function (t, i) { return t.afterSwitch ? i + 1 : null; }).filter(function (v) { return v !== null; })
        }),
        earlyStop: this.earlyStop ? Object.assign({}, this.earlyStop) : null,
        durationMs: Math.max(0, Date.now() - this.startedAtMs)
      };
    }
    _onClick(e) {
      const pause = e.target.closest('[data-pause]');
      if (pause && this.root.contains(pause)) { e.preventDefault(); this.requestPause('pause'); return; }
      const exit = e.target.closest('[data-exit]');
      if (exit && this.root.contains(exit)) { e.preventDefault(); this.requestPause('exit'); return; }
      const ovMode = this.overlayEl ? this.overlayEl.getAttribute('data-overlay-mode') : null;
      const qo = e.target.closest('[data-quiz-option]');
      if (qo && this.root.contains(qo) && this.overlayEl.classList.contains('is-visible') && (ovMode === 'quiz' || ovMode === 'quiz-feedback')) {
        e.preventDefault(); this._answerQuiz(Number(qo.getAttribute('data-quiz-option'))); return;
      }
      const ao = e.target.closest('[data-attention-option]');
      if (ao && this.root.contains(ao) && this.overlayEl.classList.contains('is-visible') && this._attentionCurrent) {
        e.preventDefault(); this._answerAttention(Number(ao.getAttribute('data-attention-option'))); return;
      }
      const ov = e.target.closest('[data-overlay-action]');
      if (ov && this.root.contains(ov) && this.overlayEl.classList.contains('is-visible')) {
        e.preventDefault();
        const action = ov.getAttribute('data-overlay-action');
        Promise.resolve(this.onOverlayAction(action)).catch(this._handleAsyncError.bind(this));
      }
    }
    _onPointerDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (this.destroyed || this.leaving) return;
      if (e.target.closest && e.target.closest('[data-ui], [data-overlay]')) return;
      this.handlePointerDown && this.handlePointerDown(e);
    }
    _onKeyDown(e) {
      if (this.destroyed || this.leaving) return;
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, [data-ui]')) return;
      this.handleKey && this.handleKey(e);
    }
    async onOverlayAction(action) {
      if (action === 'fail-exit') {
        this.earlyStop = { code: 'practice_gate_failed', reason: 'SART 练习连续 4 轮未达到进入正式的门槛（至少 8/10 正确、2 个 No-Go 至少正确抑制 1 次、连续 4 次正确且含正确抑制）。没有进入正式测试；本次任务标记为无效 / 需重测。', atTrial: this.trials.length, at: new Date().toISOString() };
        this.phase = 'done'; this._complete(); return;
      }
      if (action === 'leave') { this._leave('exit'); return; }
      if (action === 'practice') { await this.runPractice(); return; }
      if (action === 'main') {
        // 只有练习通过门槛 + 理解检查通过后，main 才能开始。
        if (!this.practiceCompleted || !this.practiceGatePassed || !this.ruleCheck.passed) { this._afterPractice(); return; }
        await this.runMain(); return;
      }
      if (action === 'quiz-retry') { this._startRuleCheck(); return; }
      if (action === 'skip') { if (this.opts.onSkip) { this._cleanup(); this.opts.onSkip(this.key); } return; }
    }
    _showPracticeDone() {
      this.phase = 'practiceDone';
      this.updateProgress('练习', this.practiceTrials.length, this.cfg.practice, '正式测试的数据才会进入报告。');
      const actions = this.actionButton('再练一遍', 'practice', 'btn--ghost-light') + this.actionButton('开始正式测试', 'main');
      this.showOverlay(this.overlayCard({
        kicker: '练习完成 + 理解检查通过', title: '找到节奏了吗？',
        body: '练习不计入最终报告；理解检查已通过。如果已经熟悉规则，就可以开始正式测试；也可以再练一遍。',
        extra: '<div class="v2-practice-stats">' + this.practiceStatsHTML(this.practiceTrials) + '</div>',
        actions: actions, foot: '正式测试约 ' + this.plan.length + ' 个试次 · 数据会自动保存在本机'
      }), 'practice-done');
      this._updatePauseButton();
    }

    /* ---------- v3：练习门槛 / 理解检查 / 注意力确认 ---------- */
    _practiceThreshold() { return isNum(this.cfg && this.cfg.practiceGate) ? this.cfg.practiceGate : 0.6; }
    _refreshPracticeSummary() {
      const g = Metrics.groupStats(this.practiceTrials);
      this.practiceAccuracy = g.accuracy;
      this.practiceGatePassed = isNum(g.accuracy) && g.accuracy >= this._practiceThreshold();
    }
    _practiceGateFailed() {
      this.phase = 'practice-gate';
      this.updateProgress('练习门槛', this.practiceTrials.length, this.cfg.practice, '练习正确率未达到进入正式测试的要求；请再练一遍。');
      this.showOverlay(this.overlayCard({
        kicker: '练习门槛未通过',
        title: '再熟悉一下规则，然后进入正式测试。',
        body: '你的练习正确率是 <b>' + (this.practiceAccuracy === null ? '—' : Metrics.pct(this.practiceAccuracy)) + '</b>，本模拟要求至少 <b>' + Metrics.pct(this._practiceThreshold()) + '</b>。练习不计分，多练一遍没有惩罚。',
        extra: '<div class="v2-practice-stats">' + this.practiceStatsHTML(this.practiceTrials) + '</div><p class="v2-quiz-note">如果多次练习仍不能达到，请先暂停并确认是否理解了规则；不要在未理解的情况下进入正式测试。</p>',
        actions: this.actionButton('再练一遍', 'practice') + this.actionButton('返回流程概览', 'leave', 'btn--ghost-light'),
        foot: '通过练习门槛后才会进入理解检查与正式测试'
      }), 'practice-gate');
      this._updatePauseButton();
    }
    _afterPractice() {
      if (!this.practiceCompleted) { this.showOverlay(this.introHTML(), 'intro'); return; }
      if (!this.practiceGatePassed) { this._practiceGateFailed(); return; }
      if (!this.ruleCheck.passed) { this._startRuleCheck(); return; }
      this._showPracticeDone();
    }
    _startRuleCheck() {
      if (this.ruleCheck.passed) { this._showPracticeDone(); return; }
      const quiz = Data.TASK_QUIZ && Data.TASK_QUIZ[this.key] ? Data.TASK_QUIZ[this.key] : [];
      this.ruleCheck.questionCount = quiz.length;
      this._quizIndex = 0;
      if (!quiz.length) { this.ruleCheck.passed = true; this.ruleCheck.passedAt = new Date().toISOString(); this._persistDraft(); this._showPracticeDone(); return; }
      this._showQuizQuestion();
    }
    _quizOptionsHTML(question, attr) {
      return (question.options || []).map(function (opt, i) {
        return '<button type="button" class="v2-choice-card v2-quiz-option" ' + attr + '="' + i + '"><b>' + String.fromCharCode(65 + i) + '.</b><span>' + opt + '</span></button>';
      }).join('');
    }
    _showQuizQuestion() {
      const quiz = Data.TASK_QUIZ[this.key] || []; const q = quiz[this._quizIndex]; if (!q) { this.ruleCheck.passed = true; this.ruleCheck.passedAt = new Date().toISOString(); this._persistDraft(); this._showPracticeDone(); return; }
      this.phase = 'quiz';
      this.showOverlay(this.overlayCard({
        kicker: '理解检查 ' + (this._quizIndex + 1) + ' / ' + quiz.length,
        title: q.question,
        body: '先别进入正式测试：请确认你真的理解规则。答错会给出解释，可以重新作答。',
        extra: '<div class="v2-quiz-options">' + this._quizOptionsHTML(q, 'data-quiz-option') + '</div>' + (this.ruleCheck.failures ? '<p class="v2-quiz-note">已答错 ' + this.ruleCheck.failures + ' 次，请再仔细确认。</p>' : ''),
        actions: '',
        foot: '练习正确率 ' + (this.practiceAccuracy === null ? '—' : Metrics.pct(this.practiceAccuracy)) + ' · 理解检查必须全对才能进入正式测试'
      }), 'quiz');
      this.setTest({ 'data-test-quiz-index': String(this._quizIndex) });
      this._updatePauseButton();
    }
    _answerQuiz(opt) {
      const quiz = Data.TASK_QUIZ[this.key] || []; const q = quiz[this._quizIndex]; if (!q) return;
      this.ruleCheck.attempts = (this.ruleCheck.attempts || 0) + 1;
      if (opt === q.answer) {
        this._quizIndex += 1;
        if (this._quizIndex >= quiz.length) {
          this.ruleCheck.passed = true; this.ruleCheck.passedAt = new Date().toISOString(); this._persistDraft(); this._showPracticeDone();
        } else { this._persistDraft(); this._showQuizQuestion(); }
      } else {
        this.ruleCheck.failures = (this.ruleCheck.failures || 0) + 1; this._persistDraft();
        this.phase = 'quiz';
        this.showOverlay(this.overlayCard({
          kicker: '理解检查 · 需要再确认',
          title: '这题还不对。',
          body: '正确答案：<b>' + q.options[q.answer] + '</b>。',
          extra: '<div class="v2-quiz-explain"><p>' + q.explain + '</p></div><div class="v2-quiz-options">' + this._quizOptionsHTML(q, 'data-quiz-option') + '</div>',
          actions: '', foot: '已记录一次理解检查错误；答对才能继续。'
        }), 'quiz-feedback');
      }
    }
    _attentionQuestion() { const quiz = Data.TASK_QUIZ && Data.TASK_QUIZ[this.key] ? Data.TASK_QUIZ[this.key] : []; return quiz[1] || quiz[0] || null; }
    _showAttentionCheck(record) {
      const q = this._attentionCurrent && this._attentionCurrent.q; if (!q) return;
      this.showOverlay(this.overlayCard({
        kicker: '注意力确认 · 中段一次', title: '请确认当前规则',
        body: q.question,
        extra: '<div class="v2-quiz-options">' + this._quizOptionsHTML(q, 'data-attention-option') + '</div>' + (record.failures ? '<p class="v2-quiz-note">已答错 ' + record.failures + ' 次；再试一次，答对后继续。</p>' : ''),
        actions: '', foot: '这是中段规则确认，不是新的正式试次；答对后继续原任务。'
      }), 'attention-check');
      this.setTest({ 'data-test-attention-trial': String(record.afterTrial) });
    }
    _runAttentionCheck(afterTrial) {
      return new Promise((resolve) => {
        const q = this._attentionQuestion(); if (!q) { resolve(); return; }
        const record = { afterTrial: afterTrial, attempts: 0, failures: 0, passed: false };
        this.attentionChecks.push(record);
        this._attentionCurrent = { q: q, record: record };
        this._attentionResolve = resolve;
        this._showAttentionCheck(record);
        this._updatePauseButton();
      });
    }
    _answerAttention(opt) {
      const c = this._attentionCurrent; if (!c) return;
      c.record.attempts = (c.record.attempts || 0) + 1;
      if (opt === c.q.answer) {
        c.record.passed = true; this._persistDraft();
        this.hideOverlay(); this.setTest({ 'data-test-attention-trial': null });
        const resolve = this._attentionResolve; this._attentionResolve = null; this._attentionCurrent = null;
        if (resolve) resolve();
      } else {
        c.record.failures = (c.record.failures || 0) + 1; this._persistDraft(); this._showAttentionCheck(c.record);
      }
    }
    _attentionPending(afterTrial) { return !this.attentionChecks.some(function (c) { return c && c.afterTrial === afterTrial; }); }

    async runPractice() {
      if (this.leaving) return;
      this.phase = 'practice'; this.practiceTrials = []; this.hideOverlay(); this.pauseRequested = false;
      this._lastIti = null;
      this.updateProgress('练习', 0, this.cfg.practice, '练习不计分，用来熟悉节奏。');
      this._updatePauseButton();
      this._practicePlan = Data.makePracticePlan(this.key, this.mode, this.seed);
      if (this.onPracticeStart) this.onPracticeStart();
      try {
        await this._runLoop(this._practicePlan, true);
        if (this.pauseRequested) { this._leave(this.pauseReason); return; }
        this.practiceCompleted = true;
        this.practiceAttempts = (this.practiceAttempts || 0) + 1;
        this._refreshPracticeSummary();
        this._persistDraft();
        this._afterPractice();
      } catch (err) { if (!isAbort(err)) throw err; }
    }
    async runMain() {
      if (this.leaving) return;
      if (!this.practiceCompleted || !this.practiceGatePassed || !this.ruleCheck.passed) { this._afterPractice(); return; }
      if (this.practiceCompleted && this.trials.length >= this.plan.length) { this._complete(); return; }
      this.phase = 'main'; this.hideOverlay(); this.pauseRequested = false;
      this.updateProgress('正式测试', this.trials.length, this.plan.length, '按照规则自然作答，数据会自动保存。');
      this._updatePauseButton();
      if (this.onMainStart) this.onMainStart();
      try {
        await this._runLoop(this.plan, false);
        if (this.leaving || this.destroyed) return;
        if (this.phase === 'done' || this.trials.length >= this.plan.length) { this._complete(); return; }
        if (this.pauseRequested) { this._leave(this.pauseReason); return; }
        this._complete();
      } catch (err) {
        if (!isAbort(err)) throw err;
        if (this.earlyStop) { this.phase = 'done'; this._complete(); }
      }
    }
    async _runLoop(plan, isPractice) {
      let start = isPractice ? 0 : this.trials.length;
      const checkAt = (!isPractice && plan.length >= 12) ? Math.floor(plan.length / 2) : -1;
      if (checkAt >= 0 && start > checkAt && this._attentionPending(checkAt)) {
        await this._runAttentionCheck(checkAt);
        if (this.leaving || this.destroyed) throw abortError();
        if (this.pauseRequested) { this._leave(this.pauseReason); throw abortError(); }
      }
      for (let i = start; i < plan.length; i++) {
        if (this.leaving || this.destroyed) throw abortError();
        if (this.pauseRequested) { this._leave(this.pauseReason); throw abortError(); }
        if (!isPractice && i === checkAt && this._attentionPending(checkAt)) {
          await this._runAttentionCheck(checkAt);
          if (this.leaving || this.destroyed) throw abortError();
          if (this.pauseRequested) { this._leave(this.pauseReason); throw abortError(); }
        }
        this.currentIndex = i; this.currentPlan = plan[i]; this.currentIsPractice = isPractice;
        this._keyboard = false;
        this.telemetry.beginTrial();
        const trialStart = nowMs();
        this._trialTiming = { isiPlannedMs: this._lastIti ? this._lastIti.plannedMs : null, isiActualMs: this._lastIti ? this._lastIti.actualMs : null, trialStartedAtPerfMs: Math.round(trialStart * 10) / 10 };
        this._lastIti = null;
        this.setTest({ 'data-test-trial': String(i + 1), 'data-test-phase': isPractice ? 'practice' : 'main' });
        if (this.onBeforeTrial) this.onBeforeTrial(plan[i], i, isPractice);
        let record = null;
        record = await this.runTrial(plan[i], i, isPractice);
        const trial = Object.assign({ index: i + 1, task: this.key, condition: plan[i].condition || 'trial' }, record);
        trial.afterSwitch = !isPractice && this.afterSwitchLeft > 0;
        trial.micro = this.telemetry.summarize({ keyboard: this._keyboard || record._keyboard === true });
        trial.timing = Object.assign({ trialDurationMs: Math.round((nowMs() - trialStart) * 10) / 10 }, this._trialTiming || {});
        delete trial._keyboard;
        const trajectory = this.telemetry.getTrajectory();
        if (isPractice) {
          this.practiceTrials.push(trial);
          this.updateProgress('练习', this.practiceTrials.length, plan.length, '练习不计分，用来熟悉节奏。');
        } else {
          if (trial.afterSwitch) this.afterSwitchLeft = Math.max(0, this.afterSwitchLeft - 1);
          this.trials.push(trial);
          if (trajectory && trajectory.samples && trajectory.samples.length >= 2 && this.trajectories.length < 4) {
            this.trajectories.push({ trialIndex: i + 1, condition: plan[i].condition || '', outcome: trial.outcome, rt: trial.rt, aspect: trajectory.aspect, targetZone: trajectory.targetZone, samples: trajectory.samples });
          }
          this._persistDraft();
          this.updateProgress('正式测试', this.trials.length, plan.length, this.progressNote ? this.progressNote() : '已完成 ' + this.trials.length + ' / ' + plan.length + ' 个正式试次。');
        }
        if (!isPractice && typeof this.checkEarlyStop === 'function') {
          const early = this.checkEarlyStop();
          if (early) { this.earlyStop = early; this._persistDraft(); throw abortError(); }
        }
        if (this.pauseRequested && !(!isPractice && i === plan.length - 1)) { this._leave(this.pauseReason); throw abortError(); }
        if (i < plan.length - 1) {
          const iti = this.itiRange ? this.itiRange(isPractice) : (isPractice ? [180, 320] : [420, 760]);
          const waitMs = iti[0] + Math.random() * Math.max(0, iti[1] - iti[0]);
          const itiStart = nowMs();
          if (waitMs > 0) await this.sleep(waitMs, 8);
          this._lastIti = { plannedMs: Math.round(waitMs * 10) / 10, actualMs: Math.round((nowMs() - itiStart) * 10) / 10 };
        }
      }
      if (!isPractice) this.phase = 'done';
    }
    _complete() {
      if (this.leaving || this.destroyed) return;
      this.phase = 'done'; this.leaving = true;
      const draft = this.getDraft('done');
      this._cleanup();
      if (this.opts.onComplete) this.opts.onComplete(draft);
    }
    /** 公共单次反应等待器：返回 {responded, payload, t}；超时返回 responded=false。 */
    waitForResponse(timeoutMs, floor) {
      return new Promise((resolve, reject) => {
        if (this.destroyed) { reject(abortError()); return; }
        let settled = false;
        this._responder = (payload) => {
          if (settled) return; settled = true; this._responder = null;
          resolve({ responded: true, payload: payload || {}, t: nowMs() });
        };
        const entry = { id: 0, reject: reject, kind: 'response' };
        entry.id = setTimeout(() => {
          this.timers.delete(entry);
          if (settled) return;
          settled = true; this._responder = null;
          resolve({ responded: false, payload: null, t: nowMs() });
        }, this._dur(timeoutMs, floor === undefined ? 450 : floor));
        this.timers.add(entry);
      });
    }
    waitForResponseActual(actualMs) {
      return new Promise((resolve, reject) => {
        if (this.destroyed) { reject(abortError()); return; }
        let settled = false;
        this._responder = (payload) => {
          if (settled) return; settled = true; this._responder = null;
          resolve({ responded: true, payload: payload || {}, t: nowMs() });
        };
        const entry = { id: 0, reject: reject, kind: 'response' };
        entry.id = setTimeout(() => {
          this.timers.delete(entry);
          if (settled) return;
          settled = true; this._responder = null;
          resolve({ responded: false, payload: null, t: nowMs() });
        }, Math.max(0, actualMs));
        this.timers.add(entry);
      });
    }
    respond(payload) {
      if (this._responder) { const r = this._responder; r(payload || {}); return true; }
      return false;
    }
    _clearResponseWait() { this._responder = null; }
  }

  V2.Telemetry = Telemetry;
  V2.TaskBase = TaskBase;
  V2.isAbort = isAbort;
  V2.abortError = abortError;
})(typeof window !== 'undefined' ? window : globalThis);
