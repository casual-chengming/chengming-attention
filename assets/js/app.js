/* 澄明 v3 · 应用状态、视图、设置、自评、报告控制、AI 可选层与本地档案 */
(function () {
  'use strict';
  const V2 = window.ADHDV2 || {};
  const Data = V2.Data, Metrics = V2.Metrics, Report = V2.Report, TaskClasses = V2.TaskClasses;
  const KEYS = Data.STORAGE;
  const E2E = /(?:[?&])e2e=1(?:&|$)/.test(window.location.search);
  const STATIC_BUILD = window.__CHENGMING_STATIC__ === true;
  const TOY_BUILD = window.__CHENGMING_TOY__ === true;
  const $ = function (sel, root) { return (root || document).querySelector(sel); };
  function isEmbeddedFrame() { try { return window.self !== window.top; } catch (e) { return true; } }

  let active = null, history = [], settings = {};
  let currentTask = null, modalState = null, modalPrevFocus = null, toastTimer = null, restTimer = null;
  const ui = {
    view: 'home', setup: null, reportRecord: null, reportMode: null, taskKey: null,
    srSection: 'symptoms', srIndex: 0, rest: null,
    aiForm: { enabled: false, baseUrl: '', model: '', key: '' },
    aiError: null, aiLoading: false, aiConfig: null, aiConfigLoading: false
  };

  /* --------------------------------- 图标与基础 ------------------------------ */
  const ICONS = {
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>', arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>', check: '<path d="m5 12.5 4.4 4.4L19 6.8"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', lock: '<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v2.5"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 2.9 8.2 7 10 4.1-1.8 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 3.5-6 8-6s7.2 2 8 6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>', printer: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.1"/><path d="M20 4v7h-7"/>',
    history: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>', heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    mouse: '<rect x="7" y="2.5" width="10" height="19" rx="5"/><path d="M12 2.5V9M7 9h10"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    chat: '<path d="M21 12a8.5 8.5 0 0 1-12.3 7.5L3 21l1.6-5.4A8.5 8.5 0 1 1 21 12Z"/><path d="M8 11h8M8 14.5h5"/>', pulse: '<path d="M2 12h4l2.5-7 4.5 14 2.5-7H22"/>',
    arrows: '<path d="M4 8h9M9 4l4 4-4 4M20 16h-9M15 12l-4 4 4 4"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    hourglass: '<path d="M6 3h12M6 21h12M7 3c0 6 10 7 10 12v6H7v-6c0-5 10-6 10-12"/><path d="M9 17h6"/>', memory: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 7h6M9 11h6M9 15h3"/>',
    switch: '<path d="M4 7h14l-4-4M20 7l-4 4M20 17H6l4-4M4 17l4 4"/>', wait: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>', alert: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17v.5"/>', play: '<path d="M8 5v14l11-7L8 5Z"/>', file: '<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'
  };
  function icon(name, size) {
    const s = size || 20;
    return '<svg class="icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>';
  }
  function logoMark(size) {
    const s = size || 40;
    return '<svg class="brand-mark" width="' + s + '" height="' + s + '" viewBox="0 0 44 44" role="img" aria-label="澄明注意力"><rect width="44" height="44" rx="14" fill="#0f5c54"/><g fill="#d8ece4"><ellipse cx="22" cy="13.2" rx="4.4" ry="7.1"/><ellipse cx="22" cy="30.8" rx="4.4" ry="7.1"/><ellipse cx="13.2" cy="22" rx="7.1" ry="4.4"/><ellipse cx="30.8" cy="22" rx="7.1" ry="4.4"/></g><circle cx="22" cy="22" r="3.6" fill="#f6b26e"/></svg>';
  }
  function esc(v) { return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(iso) { const d = new Date(iso); return isNaN(d) ? '—' : d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function fmtDateTime(iso) { const d = new Date(iso); if (isNaN(d)) return '—'; return fmtDate(iso) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function fmtCompactDate(iso) { const d = new Date(iso); return isNaN(d) ? '' : '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }
  function exportShortCode() { const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let out = ''; try { const b = new Uint8Array(4); window.crypto.getRandomValues(b); for (let i = 0; i < b.length; i++) out += abc[b[i] % abc.length]; } catch (e) { for (let i = 0; i < 4; i++) out += abc[Math.floor(Math.random() * abc.length)]; } return out; }
  function exportStamp(rec) { return fmtCompactDate((rec && (rec.completedAt || rec.createdAt)) || Date.now()) + '_' + exportShortCode(); }
  function exportableRecord(rec) { const x = clone(rec); delete x.id; delete x.profileKey; if (x.report && x.report.trends && Array.isArray(x.report.trends.attempts)) x.report.trends.attempts.forEach(function (a) { delete a.id; }); return x; }
  function pill(label, tone) { return '<span class="pill pill--' + tone + '"><i></i>' + esc(label) + '</span>'; }
  function toast(message, tone) {
    const root = document.getElementById('toast-root'); if (!root) return;
    if (toastTimer) clearTimeout(toastTimer);
    root.innerHTML = '<div class="toast toast--' + (tone || 'info') + '">' + icon(tone === 'warn' ? 'info' : tone === 'success' ? 'check' : 'info', 17) + '<span>' + esc(message) + '</span></div>';
    const t = root.firstElementChild; requestAnimationFrame(function () { if (t) t.classList.add('is-visible'); });
    toastTimer = setTimeout(function () { if (t) t.classList.remove('is-visible'); toastTimer = setTimeout(function () { if (root.firstElementChild === t) root.innerHTML = ''; }, 250); }, 3300);
  }

  /* --------------------------------- 存储 ---------------------------------- */
  const storageIssues = new Map();
  function storageNotice(key, message) {
    if (!message && !storageIssues.has(key)) return;
    if (message) storageIssues.set(key, message);
    else storageIssues.delete(key);
    const el = document.getElementById('storage-notice');
    if (el) el.textContent = Array.from(storageIssues.values()).join(' ');
  }
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      if (key !== KEYS.settings) storageNotice(key, '无法读取本机记录，请检查浏览器的存储权限。');
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (err) { return false; }
  }
  function usableRecord(r) {
    return r && r.profile && r.tasks && r.preState && r.selfReport && Data.MODES[r.mode] &&
      (!r.taskOrder || (Array.isArray(r.taskOrder) && r.taskOrder.every(function (k) { return !!Data.TASK_MAP[k]; })));
  }
  function usableReport(rep) {
    return rep && rep.validity && Array.isArray(rep.validity.flags) && rep.tasks && rep.selfReport;
  }
  function loadLocal() {
    active = readJSON(KEYS.active, null);
    if (active && (active.schemaVersion !== Data.VERSION || !usableRecord(active) ||
        (active.completedAt && !usableReport(active.report)))) {
      storageNotice(KEYS.active, '上次进度不完整或版本不兼容，无法续做。新建记录会替换该进度。');
      active = null;
    }
    if (active && !active.completedAt && active.status === 'completed') active.status = 'in_progress';
    const stored = readJSON(KEYS.history, []);
    // 旧记录保留原版本，是否计入趋势仍由 buildTrends 决定。
    history = (Array.isArray(stored) ? stored : []).filter(function (r) {
      return usableRecord(r) && (r.schemaVersion === Data.VERSION || r.schemaVersion === '3.0.0') && usableReport(r.report);
    });
    if (!Array.isArray(stored) || stored.length !== history.length) {
      storageNotice(KEYS.history, '部分历史记录不完整或版本不兼容，未能显示。');
    }
    settings = readJSON(KEYS.settings, {});
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = {};
  }
  function persistActive() {
    if (!active) return false;
    active.updatedAt = new Date().toISOString();
    const saved = writeJSON(KEYS.active, active);
    storageNotice(KEYS.active, saved ? '' : '本次进度未能写入浏览器，刷新或关闭可能会丢失进度。请检查存储空间或权限。');
    return saved;
  }
  function persistHistory(next) {
    // 单次写入。配额不足时保留原有记录，不逐条删除后重试。
    const saved = writeJSON(KEYS.history, next);
    storageNotice(KEYS.history, saved ? '' : '历史记录保存失败。请先导出需要的报告，再检查浏览器存储空间或权限。');
    if (saved) history = next;
    return saved;
  }
  function persistSettings() { writeJSON(KEYS.settings, settings); }
  function clearActive() {
    try { localStorage.removeItem(KEYS.active); }
    catch (err) { storageNotice(KEYS.active, '无法清除本机进度，请检查浏览器的存储权限。'); return false; }
    storageNotice(KEYS.active, '');
    active = null;
    return true;
  }
  function prepareSnapshot(session) {
    const snap = clone(session); snap.isDemo = false;
    Object.keys(snap.tasks || {}).forEach(function (k) { delete snap.tasks[k].plan; delete snap.tasks[k].seed; });
    if (snap.report) delete snap.report.deidentifiedPayload;
    return snap;
  }
  function upsertHistory(session) {
    const snap = prepareSnapshot(session);
    const next = [snap].concat(history.filter(function (h) { return h.id !== snap.id; }));
    const saved = persistHistory(next.slice(0, 12));
    if (!saved) history = next; // 本页中仍可重新打开、导出，刷新前明确提示。
    return saved;
  }
  function newId() {
    const d = new Date(); const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = '';
    if (window.crypto && window.crypto.getRandomValues) { const b = new Uint8Array(4); window.crypto.getRandomValues(b); for (let i = 0; i < 4; i++) code += alphabet[b[i] % alphabet.length]; }
    else { for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)]; }
    return 'CM3-' + String(d.getFullYear()).slice(-2) + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + code;
  }

  /* ------------------------------- 页头、页脚、流程 ------------------------- */
  function header(navKey) {
    return '<header class="site-header"><div class="container header__inner">' +
      '<button type="button" class="brand" data-action="go-home" aria-label="澄明注意力，返回首页">' + logoMark(40) + '<span class="brand__text"><strong>澄明</strong><small>注意力与执行功能 · 自我观察</small></span></button>' +
      '<nav class="main-nav" aria-label="主导航"><button type="button" class="nav-link ' + (navKey === 'home' ? 'is-active' : '') + '" data-action="go-home">首页</button><button type="button" class="nav-link ' + (navKey === 'history' ? 'is-active' : '') + '" data-action="go-history">我的记录' + (history.length ? '<span class="nav-count">' + history.length + '</span>' : '') + '</button></nav>' +
      '<div class="header__right"><span class="local-pill" title="默认本地、默认不上传；仅在你明确同意启用 AI 时，才会发送白名单脱敏摘要">' + icon('lock', 14) + ' 默认本地 · 默认不上传</span><button type="button" class="btn btn--ghost btn--sm" data-action="open-demo">示例报告</button></div>' +
      '</div></header>';
  }
  function footer() {
    return '<footer class="site-footer"><div class="container footer__inner"><div class="footer__top"><div class="footer__brand">' + logoMark(36) + '<div><strong>澄明注意力与执行功能自我观察工具</strong><span>v' + Data.VERSION + ' · 行为任务 · 任务内操作记录 · 生态自评 · 本地规则</span></div></div><p class="footer__mini"><span class="footer-dot"></span> 默认本地、默认不上传 &nbsp;·&nbsp; 仅在你明确同意启用 AI 时发送白名单脱敏摘要 &nbsp;·&nbsp; 非临床诊断</p></div><p class="footer__legal">' + esc(Data.LEGAL.long) + '</p><div class="footer__bottom"><span>© ' + new Date().getFullYear() + ' 澄明注意力自我观察工具 · v' + Data.VERSION + '</span><span>演示性阈值未经临床常模验证</span></div></div></footer>';
  }
  function lightPage(navKey, body) { return header(navKey) + '<main id="main" tabindex="-1">' + body + '</main>' + footer(); }
  const FLOW_STEPS = [{ key: 'setup', label: '准备与状态' }, { key: 'tasks', label: '行为任务' }, { key: 'selfreport', label: '自评与生态' }, { key: 'report', label: '评估报告' }];
  function renderFlow(activeKey) {
    const idx = Math.max(0, FLOW_STEPS.findIndex(function (s) { return s.key === activeKey; }));
    return '<nav class="flow-strip" aria-label="测评流程"><ol>' + FLOW_STEPS.map(function (s, i) {
      const state = i < idx ? 'is-done' : i === idx ? 'is-active' : 'is-todo';
      return '<li class="flow-step ' + state + '"' + (i === idx ? ' aria-current="step"' : '') + '><span class="flow-dot">' + (i < idx ? icon('check', 14) : pad2(i + 1)) + '</span><span class="flow-label">' + s.label + '</span></li>';
    }).join('') + '</ol></nav>';
  }
  function flowKeyForOverview() {
    if (!active) return 'setup';
    if (!allTasksResolved()) return 'tasks';
    if (!srComplete()) return 'selfreport';
    return 'report';
  }
  function progressRing(percent, main, sub) {
    const p = Math.max(0, Math.min(100, Number(percent) || 0)); const r = 42, c = 2 * Math.PI * r, off = c * (1 - p / 100);
    return '<div class="progress-ring"><svg viewBox="0 0 100 100" role="img" aria-label="进度 ' + p + '%"><circle class="ring-bg" cx="50" cy="50" r="' + r + '"/><circle class="ring-fg" cx="50" cy="50" r="' + r + '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 50 50)"/></svg><div class="progress-ring__center"><strong>' + main + '</strong><small>' + sub + '</small></div></div>';
  }

  /* --------------------------------- 首页 ---------------------------------- */
  function defaultSetup() {
    const mode = settings.lastMode && Data.MODES[settings.lastMode] ? settings.lastMode : 'quick';
    return Object.assign({ name: '探索者', age: '', mode: mode, orderMode: 'fixed', consent: false }, Data.PRESTATE_DEFAULTS);
  }
  function setupScaleField(key) {
    const scale = Data.PRE_STATE_SCALES[key]; const idx = Data.stateScaleIndex(ui.setup[key]);
    const opts = scale.options.map(function (label, i) {
      const value = Data.STATE_SCALE_VALUES[i];
      return '<label class="v3-scale-option"><input type="radio" name="setup-' + key + '" value="' + value + '" data-setup="' + key + '"' + (idx === i ? ' checked' : '') + '><span class="v3-scale-option__body"><span class="v3-scale-option__dot" aria-hidden="true"></span><span>' + esc(label) + '</span></span></label>';
    }).join('');
    return '<div class="v2-range v3-scale" data-field="' + key + '"><div class="v2-range__head"><span class="v3-scale-title" id="v2-' + key + '-label">' + esc(scale.label) + ' <em>*</em></span></div><p class="v3-scale-hint">' + esc(scale.hint) + '</p><div class="v3-scale-options" role="radiogroup" aria-labelledby="v2-' + key + '-label">' + opts + '</div><p class="field-error" data-error-for="' + key + '"></p></div>';
  }
  function modeCardHTML(modeKey) {
    const m = Data.MODES[modeKey]; const selected = ui.setup.mode === modeKey;
    const tasks = m.tasks.map(function (k) { return Data.TASK_MAP[k].title.replace('（可选）', ''); }).join(' · ');
    return '<label class="v2-mode-card' + (selected ? ' is-selected' : '') + '" data-mode-card="' + modeKey + '"><input type="radio" name="setup-mode" value="' + modeKey + '"' + (selected ? ' checked' : '') + '><span class="v2-mode-check">' + icon('check', 14) + '</span><span class="v2-mode-body"><strong>' + m.label + '<em>' + m.time + '</em></strong><p>' + m.summary + '</p><small>' + tasks + '</small></span></label>';
  }
  function setupFormHTML() {
    const s = ui.setup;
    const caffeineOpts = Data.CAFFEINE_LABELS.map(function (l, i) { return { value: i, label: l }; });
    const cOpts = '<option value="">请选择…</option>' + caffeineOpts.map(function (o) { return '<option value="' + o.value + '"' + (String(s.caffeine) === String(o.value) ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
    const envOpts = '<option value="">请选择…</option>' + Data.ENV_OPTIONS.map(function (o) { return '<option value="' + esc(o.value) + '"' + (s.environment === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
    const medOpts = '<option value="">请选择…</option>' + Data.MEDICATION_OPTIONS.map(function (o) { return '<option value="' + esc(o.value) + '"' + (s.medication === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
    const inOpts = '<option value="">请选择…</option>' + Data.INPUT_METHODS.map(function (o) { return '<option value="' + esc(o.value) + '"' + (s.inputMethod === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
    const orderOpts = Data.ORDER_MODES.map(function (o) { return '<option value="' + esc(o.value) + '"' + ((s.orderMode || 'fixed') === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
    function withErr(id, inner) { return '<div data-field="' + id + '">' + inner + '<p class="field-error" data-error-for="' + id + '"></p></div>'; }
    return '<form id="v2-setup-form" novalidate autocomplete="off">' +
      '<div class="v2-setup-card__head"><div><h2>开始前，记录今天的状态</h2><p>带 <b>*</b> 的项目都要填写。状态信息用于理解这次记录和判断它能否作为重测基线。</p></div></div>' +
      '<div class="field-row"><div class="field" data-field="name"><label for="v2-name">化名（请不要填真实姓名） <em>*</em></label><input id="v2-name" type="text" maxlength="20" placeholder="例如：探索者（可用化名）" value="' + esc(s.name || '') + '"><p class="field-error" data-error-for="name"></p></div><div class="field" data-field="age"><label for="v2-age">年龄 <em>*</em></label><div class="input-suffix"><input id="v2-age" type="number" inputmode="numeric" min="12" max="75" step="1" placeholder="例如 28" value="' + esc(s.age === undefined ? '' : s.age) + '"><span>岁</span></div><p class="field-error" data-error-for="age"></p></div></div>' +
      '<div class="v2-setup-divider"><span>测试前状态</span><small>请按今天的实际情况填写。</small></div>' +
      '<div class="v2-state-grid">' +
      '<div class="field" data-field="sleepHours"><label for="v2-sleep">前一晚睡眠时长 <em>*</em></label><div class="input-suffix"><input id="v2-sleep" type="number" inputmode="decimal" min="0" max="14" step="0.5" placeholder="例如 7" value="' + esc(s.sleepHours === undefined ? '' : s.sleepHours) + '"><span>小时</span></div><p class="field-error" data-error-for="sleepHours"></p></div>' +
      withErr('caffeine', '<label for="v2-caffeine">咖啡 / 茶 / 能量饮料 <em>*</em></label><select id="v2-caffeine" data-setup="caffeine">' + cOpts + '</select>') +
      withErr('environment', '<label for="v2-environment">作答环境 <em>*</em></label><select id="v2-environment" data-setup="environment">' + envOpts + '</select>') +
      '</div>' +
      '<div class="v2-range-grid">' + setupScaleField('fatigue') + setupScaleField('stress') + setupScaleField('distraction') + '</div>' +
      '<div class="v2-state-grid">' +
      withErr('medication', '<label for="v2-medication">是否服药 <em>*</em></label><select id="v2-medication" data-setup="medication">' + medOpts + '</select><small class="field-hint">不要求停药，也不填药名；仅影响解释。</small>') +
      withErr('inputMethod', '<label for="v2-input-method">主要输入方式 <em>*</em></label><select id="v2-input-method" data-setup="inputMethod">' + inOpts + '</select><small class="field-hint">设备与刷新率会自动记录。</small>') +
      withErr('orderMode', '<label for="v2-order-mode">任务顺序 <em>*</em></label><select id="v2-order-mode" data-setup="orderMode">' + orderOpts + '</select><small class="field-hint">重测建议用固定顺序。</small>') +
      '</div>' +
      '<div class="v2-setup-divider"><span>选择探索版本</span><small>每项任务结束后可以休息或暂停。</small></div>' +
      '<div class="v2-mode-grid" role="radiogroup" aria-label="探索版本">' + modeCardHTML('quick') + modeCardHTML('standard') + '</div>' +
      '<label class="consent-row v2-consent" data-field="consent"><input id="v2-consent" type="checkbox"' + (s.consent ? ' checked' : '') + '><span class="custom-check">' + icon('check', 14) + '</span><span class="consent-text">我已知悉：<b>这是健康教育与自我观察工具，不是医疗器械，不构成诊断或用药建议。</b>v3 只呈现带分子 / 分母的原始指标、演示性描述带与重测趋势，不再生成七维综合分；所有阈值未经临床常模验证，不能替代专业人员面诊。</span></label><p class="field-error" data-error-for="consent"></p>' +
      '<p class="form-privacy">' + icon('lock', 14) + ' 默认只保存在本机浏览器、默认不上传；仅当你明确同意启用 AI 时，才会将白名单脱敏摘要发送给你选择的模型服务商（脱敏摘要仍可能包含健康相关信息）。AI 默认关闭；v3 不与 v2 档案自动混合。</p>' +
      '<div class="v2-setup-extra"><button type="button" class="text-button" data-action="open-demo">' + icon('file', 15) + ' 先看看示例报告</button><button type="button" class="btn btn--primary btn--lg" id="v2-setup-submit" data-action="submit-setup">保存状态，开始探索 ' + icon('arrowRight', 18) + '</button></div>' +
      '</form>';
  }
  function capabilityTiles() {
    const items = [
      ['pulse', '扩样行为任务', '标准版 9 个任务（短版 4 个）；正式 40 至 100 次扩样；练习 → 理解检查 → 正式 → 短休息；工作记忆自适应 3–10 个。'],
      ['mouse', '任务内操作记录', '约 55Hz 指针 / 触摸轨迹、急停、悬停、点击前微停顿、按压时长、切屏与错误后行为；按鼠标 / 触摸分开统计；不采集摄像头或麦克风。'],
      ['layers', '生态化自评', '5 个自评维度、12 岁前旁证、7 天生态日志、5 个功能场景、优势与保护因素，以及测试后努力 / 动机 / 分心 / 猜题。'],
      ['shield', '有效性优先 · 可选 AI', '先看三档有效性（有效 / 部分有效 / 无效）与唯一分母；只用原始指标 + 描述带 + 趋势，不做七维合成分。AI 默认关闭、失败自动回落。']
    ];
    return '<div class="v2-cap-grid">' + items.map(function (it) { return '<div class="v2-cap"><span class="v2-cap__icon">' + icon(it[0], 22) + '</span><h3>' + it[1] + '</h3><p>' + it[2] + '</p></div>'; }).join('') + '</div>';
  }
  function taskPreviewHTML() {
    const quick = Data.MODES.quick.tasks;
    return '<div class="v2-task-preview-grid">' + Data.TASK_META.map(function (t) {
      return '<article class="v2-task-preview tone-' + t.tone + '"><span class="v2-task-preview__index">' + t.index + '</span><span class="v2-task-preview__icon">' + icon(t.icon, 22) + '</span><h3>' + t.title.replace('（可选）', '') + '</h3><p>' + t.short + '</p><div class="v2-task-preview__meta"><span>' + (quick.indexOf(t.key) !== -1 ? '探索性短版 + 标准版' : '标准版') + '</span><span>' + t.domains.join(' · ') + '</span></div></article>';
    }).join('') + '</div>';
  }
  function activeTaskCounts() {
    if (!active) return { done: 0, total: 0, srDone: 0 };
    const tasks = taskOrderOf(active);
    return { done: tasks.filter(function (k) { return taskResolved(k); }).length, total: tasks.length, srDone: Data.SELF_REPORT_SECTIONS.filter(function (s) { return srSectionDone(s.key); }).length };
  }
  function validityFirstBanner() {
    return '<section class="container v3-validity-banner"><div class="v3-validity-banner__copy"><h2>先别急着给自己下结论。</h2><p>同样的表现，可能受睡眠、设备、练习或环境影响。结果分 <b>有效 / 部分有效 / 无效</b> 三档；无效的任务只保留原始记录，不进入解释。</p></div><div class="v3-validity-levels"><span class="is-valid"><b>有效</b><small>规则全部通过，可作有限描述</small></span><span class="is-partial"><b>部分有效</b><small>有可用数据，但有限制</small></span><span class="is-invalid"><b>无效</b><small>不解释表现，只保留原始</small></span></div></section>';
  }
  function whyThis() {
    return '<section class="container v3-why"><h2>为什么做这个</h2><p>也许你被说过“不够努力”“想太多”，也见过把 ADHD 当潮流标签、或靠焦虑卖课的生意。这里不卖焦虑，也不替你下结论。</p></section>';
  }
  function renderHome() {
    const incomplete = active && !active.completedAt;
    const counts = activeTaskCounts();
    const resume = incomplete ? '<div class="resume-banner"><span class="resume-banner__icon">' + icon('history', 20) + '</span><div class="resume-banner__text"><small>上次测评尚未完成</small><strong>' + esc(active.profile.name) + ' · 任务 ' + counts.done + ' / ' + counts.total + ' · 自评 ' + counts.srDone + ' / ' + Data.SELF_REPORT_SECTIONS.length + ' 部分</strong></div><button type="button" class="btn btn--soft btn--sm" data-action="continue-active">继续测评 ' + icon('arrowRight', 15) + '</button></div>' : '';
    const wave = '<span class="wave" aria-hidden="true">' + [8, 15, 10, 22, 17, 29, 18, 12, 24, 14, 9, 5].map(function (h) { return '<i style="height:' + h + 'px"></i>'; }).join('') + '</span>';
    const hero = [
      '<section class="hero container v2-hero">',
      '  <div class="hero__copy">',
      '    <span class="eyebrow hero__eyebrow"><i class="live-dot"></i> 不贴标签的注意力自我观察</span>',
      '    <h1>注意力，<br>值得被<span class="hero__accent">认真看见<svg class="hero__underline" viewBox="0 0 260 16" preserveAspectRatio="none" aria-hidden="true"><path d="M4 11C58 2 157 2 256 8"/></svg></span>。</h1>',
      '    <p class="hero__lead">用 8–12 分钟的小任务，看看你的注意力在什么条件下更稳、什么时候更容易耗竭。结果只作自我观察和就医沟通，不替你下诊断。</p>',
      '    <div class="hero__actions"><button type="button" class="btn btn--primary btn--xl" data-action="' + (incomplete ? 'continue-active' : 'scroll-setup') + '"><span>' + (incomplete ? '继续上次探索' : '开始探索') + '</span>' + icon('arrowRight', 20) + '</button><button type="button" class="btn btn--quiet btn--lg" data-action="open-demo">先看示例报告 ' + icon('play', 16) + '</button></div>',
      '    <div class="hero__meta"><span>' + icon('clock', 17) + ' 短版含准备 / 练习约 8–12 分钟</span><span>' + icon('layers', 17) + ' 标准版约 25–40 分钟</span></div>',
      '    <p class="hero__boundary">不诊断 · 不卖课卖药 · 无广告 · 免费开源 · 数据默认留在本机 · AI 默认关闭，需你同意 · 可随时退出，或只做自评</p>',
      resume,
      '  </div>',
      '  <div class="hero__visual">',
      '    <div class="room-card"><div class="room-card__header"><span class="room-label"><i></i> 03 号观察室</span></div><div class="room-card__art"><img src="assets/clinic-room.svg" alt="晨光里的注意力观察室插画" draggable="false"></div><div class="room-card__footer"><div><small>此刻，只做一件事</small><strong>把注意力，放在眼前。</strong></div>' + wave + '</div></div>',
      '  </div>',
      '</section>'
    ].join('');
    const setup = '<section id="setup" class="container section v2-setup-section"><div class="v2-setup-layout"><div class="v2-setup-intro"><h2>开始前的准备</h2><p>同样的你，在睡够和没睡够、安静和嘈杂的环境里，表现可能很不一样。测试前状态全部必填；睡眠 &lt;5 小时，或选择了『很疲惫』或『几乎撑不住』时，系统会在开始时弹出状态闸门：只做自评、改做探索性短版，或继续但标记非基线。</p><div class="v2-setup-note">' + icon('shield', 20) + '<div><b>不必把自己“调整到最好状态”再来。</b><span>服药、输入方式与设备都会影响表现。按平时的情况填写即可，本系统不要求停药。</span></div></div><ul class="v2-setup-points"><li>' + icon('check', 15) + ' 选择版本：探索性短版含准备 / 练习约 8–12 分钟；标准版约 25–40 分钟（建议桌面端，可暂停续做，每任务后短休息）</li><li>' + icon('check', 15) + ' 规则页 → 练习（有门槛）→ 理解检查（1–2 题）→ 正式试次 → 短休息；任务按记录顺序进行，不能跳序或重做</li><li>' + icon('check', 15) + ' 准备鼠标、触摸屏或键盘即可；不需要摄像头 / 麦克风；12–75 岁可用，未成年人请在监护人陪同下完成</li></ul><button type="button" class="btn btn--ghost btn--lg v2-setup-demo" data-action="open-demo">' + icon('file', 17) + ' 一键查看完整示例报告</button></div>' + '<div class="v2-setup-card">' + setupFormHTML() + '</div></div></section>';
    const tasks = '<section class="container section v2-task-section"><div class="section-heading"><span class="eyebrow">评估内容</span><div class="section-heading__row"><h2>少一点“花哨指数”，<br>多一点可复核的原始证据。</h2><p>每个任务输出带唯一分子 / 分母的原始指标、Wilson 95% 区间（探索性）、RT 均值 / 中位 / SD / CV、慢反应尾、分窗趋势与错误后行为。<br>描述带只在任务有效时生成；没有常模，所以不把七维合成分数伪装成临床分数。所有任务都是简化行为范式，不是诊断工具。</p></div></div>' + taskPreviewHTML() + '</section>';
    const about = '<section id="about-v2" class="container section about-section"><div class="about-panel"><div class="about-heading"><span class="eyebrow">先了解边界</span><h2>认真对待结果，<br>也认真对待它的边界。</h2></div><div class="about-grid"><div class="about-item"><span class="about-icon">' + icon('layers', 24) + '</span><h3>它是什么</h3><p>一个不贴标签的注意力与执行功能自我观察工具：用扩样的行为任务、约 55Hz 的指针 / 触摸操作记录、结构化自评、测试前后状态与过去 7 天的生态信息，生成带唯一分母的原始指标、三档有效性、描述带与重测趋势，帮助你自我观察，并在需要时与专业人员沟通。</p></div><div class="about-item"><span class="about-icon">' + icon('heart', 24) + '</span><h3>它不能做什么</h3><p>不做诊断，不是标准化临床测验，也不能替代精神科 / 临床心理科的面诊、发育史采集和鉴别诊断。状态、设备、练习、规则理解和主观努力都会影响结果；不要用它决定用药、入学、就业或保险。</p></div><div class="about-item"><span class="about-icon">' + icon('shield', 24) + '</span><h3>数据与可选 AI</h3><p>不要求注册或账户，不加载在线字体；<b>默认本地、默认不上传</b>。只有你明确勾选同意并配置后，本机运行的本地后端才会把白名单脱敏摘要发给你选择的模型服务商；摘要仍可能包含健康相关信息，请只选择你信任的服务商。姓名、自由文本备注、原始轨迹采样与逐试次数据不会发送；API Key 不落盘。JSON / CSV 原始导出让你可以复核每个指标。</p></div></div><div class="about-disclaimer">' + icon('info', 20) + '<p><strong>重要说明</strong><span>' + esc(Data.LEGAL.short) + '。所有演示性阈值、描述带与 AI 假设都未经临床常模验证。</span></p></div></div></section>';
    return lightPage('home', hero + whyThis() + validityFirstBanner() + capabilitySection() + setup + tasks + about);
  }
  function capabilitySection() { return '<section class="container v2-cap-section">' + capabilityTiles() + '</section>'; }

  /* ------------------------------ 设置同步与校验 --------------------------- */
  function updateSetupUI() {
    const form = document.getElementById('v2-setup-form'); if (!form) return;
    document.querySelectorAll('[data-mode-card]').forEach(function (card) { const inp = card.querySelector('input[type=radio]'); card.classList.toggle('is-selected', !!(inp && inp.checked)); });
  }
  function syncSetupFromForm() {
    const f = document.getElementById('v2-setup-form'); if (!f) return;
    const get = function (id) { const el = f.querySelector('#' + id); return el ? el.value : ''; };
    const getScale = function (k) { const el = f.querySelector('input[type="radio"][data-setup="' + k + '"]:checked'); return el ? Number(el.value) : ''; };
    const numOrBlank = function (v) { const t = String(v === undefined || v === null ? '' : v).trim(); return t === '' ? '' : Number(t); };
    const mode = f.querySelector('input[name="setup-mode"]:checked');
    ui.setup.name = get('v2-name'); ui.setup.age = get('v2-age'); ui.setup.sleepHours = numOrBlank(get('v2-sleep'));
    ui.setup.fatigue = getScale('fatigue'); ui.setup.stress = getScale('stress'); ui.setup.distraction = getScale('distraction');
    ui.setup.caffeine = numOrBlank(get('v2-caffeine')); ui.setup.environment = get('v2-environment');
    ui.setup.medication = get('v2-medication'); ui.setup.inputMethod = get('v2-input-method'); ui.setup.orderMode = get('v2-order-mode') || 'fixed';
    ui.setup.mode = mode ? mode.value : 'quick'; ui.setup.consent = !!(f.querySelector('#v2-consent') && f.querySelector('#v2-consent').checked);
    updateSetupUI();
  }
  function setSetupError(key, msg) {
    const form = document.getElementById('v2-setup-form');
    const wrap = form.querySelector('[data-field="' + key + '"]');
    const error = form.querySelector('[data-error-for="' + key + '"]');
    if (!wrap || !error) return;
    wrap.classList.toggle('has-error', !!msg);
    error.id = 'setup-error-' + key;
    error.textContent = msg || '';
    wrap.querySelectorAll('input, select').forEach(function (control) {
      if (msg) {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', error.id);
      } else {
        control.removeAttribute('aria-invalid');
        control.removeAttribute('aria-describedby');
      }
    });
  }
  function validateSetup() {
    const s = ui.setup; const errors = {};
    const name = String(s.name || '').trim(); const ageStr = String(s.age === undefined || s.age === null ? '' : s.age).trim();
    if (!name) errors.name = '请填写称呼，可以使用化名。'; else if (name.length > 20) errors.name = '称呼请控制在 20 个字以内。';
    if (!/^\d+$/.test(ageStr)) errors.age = ageStr ? '年龄需要填写整数。' : '请填写年龄。'; else if (Number(ageStr) < 12 || Number(ageStr) > 75) errors.age = '本模拟适用于 12–75 岁，请填写范围内的年龄。';
    if (!isNum(s.sleepHours) || s.sleepHours < 0 || s.sleepHours > 14) errors.sleepHours = '请填写 0–14 小时之间的睡眠时长。';
    ['fatigue', 'stress', 'distraction'].forEach(function (k) { if (Data.STATE_SCALE_VALUES.indexOf(s[k]) === -1) errors[k] = '请选择最接近的文字选项。'; });
    if (!isNum(s.caffeine) || s.caffeine < 0 || s.caffeine > 3) errors.caffeine = '请选择咖啡因 / 能量饮料摄入量。';
    if (!Data.ENV_OPTIONS.some(function (o) { return o.value === s.environment; })) errors.environment = '请选择作答环境。';
    if (!Data.MEDICATION_OPTIONS.some(function (o) { return o.value === s.medication; })) errors.medication = '请选择是否服药。';
    if (!Data.INPUT_METHODS.some(function (o) { return o.value === s.inputMethod; })) errors.inputMethod = '请选择主要输入方式。';
    if (!Data.ORDER_MODES.some(function (o) { return o.value === s.orderMode; })) errors.orderMode = '请选择任务顺序。';
    if (!s.consent) errors.consent = '请阅读并勾选知情同意后再继续。';
    return errors;
  }
  function stateGateReasons(setup) {
    const out = [];
    if (isNum(setup.sleepHours) && setup.sleepHours < 5) out.push('睡眠约 ' + setup.sleepHours + ' 小时（<5 小时）');
    if (isNum(setup.fatigue) && setup.fatigue >= 7) out.push('疲劳：选择了『很疲惫』或『几乎撑不住』');
    return out;
  }
  function openStateGate(setup) {
    const reasons = stateGateReasons(setup); if (!reasons.length) { createSessionFromSetup(setup, 'none'); return; }
    modalPrevFocus = document.activeElement; modalState = { type: 'stateGate', setup: setup, tone: 'primary' };
    const root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card modal-card--state" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-icon modal-icon--primary">' + icon('info', 24) + '</div><h2 id="modal-title">先停一下：本次状态不适合作为基线</h2><p>检测到 <b>' + esc(reasons.join('、')) + '</b>。按本模拟 v3 规则：睡眠 &lt;5 小时，或选择了『很疲惫』或『几乎撑不住』时，本次仅作探索性记录，不建议作为基线。你仍然可以选择怎么做：</p><div class="state-gate-options"><button type="button" class="btn btn--quiet state-gate-choice" data-modal-choice="selfonly"><b>只做自评</b><span>不做行为任务；没有行为数据，仅记录自评与状态（部分有效，不能作行为基线）。</span></button><button type="button" class="btn btn--quiet state-gate-choice" data-modal-choice="short"><b>改做探索性短版</b><span>切换到探索性短版（含准备 / 练习约 8–12 分钟）；仍标记为探索性记录。</span></button><button type="button" class="btn btn--primary state-gate-choice" data-modal-choice="continue"><b>仍按原计划继续（标记非基线）</b><span>按你选择的版本继续；本次不可作为基线，报告顶部会显示状态提醒。</span></button></div><div class="modal-actions"><button type="button" class="btn btn--ghost" data-modal-choice="cancel">返回修改状态</button></div></div></div>';
    focusDialog(root, '[data-modal-choice="cancel"]');
  }
  function handleStateGateChoice(choice) {
    if (!modalState || modalState.type !== 'stateGate') return;
    const setup = modalState.setup;
    if (choice === 'cancel' || choice === 'backdrop') { closeModal(false); return; }
    closeModal(false);
    createSessionFromSetup(setup, choice);
  }
  function captureEnvironment() {
    const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
    return {
      userAgent: String(navigator.userAgent || ''), language: String(navigator.language || ''), timezone: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })(),
      screen: { width: (window.screen && window.screen.width) || window.innerWidth, height: (window.screen && window.screen.height) || window.innerHeight, dpr: window.devicePixelRatio || 1 },
      refreshHz: ui.deviceRefreshHz === undefined ? null : ui.deviceRefreshHz, refreshSamples: ui.deviceRefreshSamples || 0,
      inputMethod: ui.setup ? ui.setup.inputMethod : null, capturedAt: new Date().toISOString(),
      device: { primaryPointer: coarse ? 'touch' : 'mouse', touchCapable: ('ontouchstart' in window) || navigator.maxTouchPoints > 0, viewport: window.innerWidth <= 700 ? 'mobile' : window.innerWidth <= 1024 ? 'tablet' : 'desktop' }
    };
  }
  function measureRefreshRate() {
    if (typeof requestAnimationFrame !== 'function') return;
    const times = []; let prev = 0; let frames = 0;
    function tick(t) { if (prev) times.push(t - prev); prev = t; frames += 1; if (frames < 16) { requestAnimationFrame(tick); return; } const valid = times.filter(function (d) { return d > 2 && d < 80; }); if (valid.length >= 5) { ui.deviceRefreshHz = Math.round(1000 / (valid.slice().sort(function (a, b) { return a - b; })[Math.floor(valid.length / 2)])); ui.deviceRefreshSamples = valid.length; } else { ui.deviceRefreshHz = null; ui.deviceRefreshSamples = 0; } }
    requestAnimationFrame(tick);
  }
  function taskSeedFor(sessionSeed, key) { let h = 2166136261; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } return ((Number(sessionSeed) || 0) + (h >>> 0)) % 2147483647; }
  function createSessionFromSetup(setup, gateChoice) {
    const s = clone(setup); s.name = String(s.name).trim(); s.age = Number(s.age); s.sleepHours = Number(s.sleepHours);
    const sleepLow = isNum(s.sleepHours) && s.sleepHours < 5; const fatigueHigh = isNum(s.fatigue) && s.fatigue >= 7; const triggered = sleepLow || fatigueHigh;
    const choice = triggered ? gateChoice : 'none';
    const selfReportOnly = choice === 'selfonly';
    let mode = s.mode; if (choice === 'short') mode = 'quick';
    const now = new Date().toISOString();
    const orderMode = s.orderMode === 'random' ? 'random' : 'fixed';
    let orderSeed = null, order;
    if (selfReportOnly) order = [];
    else if (orderMode === 'random') { orderSeed = Math.floor(Math.random() * 1000000000); order = Data.shuffle(Data.activeTaskKeys(mode), Data.mulberry32(orderSeed)); }
    else order = Data.activeTaskKeys(mode).slice();
    const env = captureEnvironment(); env.inputMethod = s.inputMethod; env.device = Object.assign({}, env.device, { primaryPointer: env.device.primaryPointer, touchCapable: env.device.touchCapable, viewport: env.device.viewport });
    const stateGateChoice = triggered ? choice : 'none';
    active = {
      schemaVersion: Data.VERSION, appVersion: Data.VERSION, id: newId(), createdAt: now, updatedAt: now, completedAt: null, status: 'in_progress', consent: true, isDemo: false,
      protocol: { id: Data.PROTOCOL_VERSION, rulesVersion: Data.RULES_VERSION, appVersion: Data.VERSION, taskOrderMode: orderMode, taskOrderNote: orderMode === 'random' ? '随机任务顺序；seed 已记录，首试次顺序见 taskOrder。' : '固定标准任务顺序（v3）' },
      seed: Math.floor(Math.random() * 1000000000), taskOrderMode: orderMode, taskOrderSeed: orderSeed, taskOrder: order, actualTaskOrder: [],
      setupFlags: { selfReportOnly: selfReportOnly, exploratoryOnly: mode === 'quick' || choice === 'short', stateNonBaseline: triggered && (choice === 'short' || choice === 'continue'), stateGateChoice: stateGateChoice, stateGateTriggered: triggered, stateGateReason: triggered ? stateGateReasons(s).join('、') : '' },
      protocolDeviations: [], profile: { name: s.name, age: s.age }, profileKey: Data.normalizeName(s.name) + '|' + s.age, mode: mode,
      preState: { sleepHours: s.sleepHours, fatigue: s.fatigue, caffeine: s.caffeine, stress: s.stress, distraction: s.distraction, environment: s.environment, medication: s.medication, inputMethod: s.inputMethod, device: env.device },
      environment: env, postState: null, tasks: {},
      selfReport: { symptomAnswers: {}, impact: {}, ecology: {}, strengths: [], strengthNotes: '', collateralNote: '', onset: null, sectionDone: {} }
    };
    ui.setup = defaultSetup(); settings.lastMode = s.mode; persistSettings(); persistActive();
    ui.reportRecord = null; ui.reportMode = null; ui.aiError = null; ui.aiLoading = false; ui.aiForm.enabled = false; ui.view = 'overview';
    render(); window.scrollTo(0, 0);
    const msg = choice === 'selfonly' ? '已保存仅自评记录：没有行为数据，本次不可作行为基线' : choice === 'short' ? '已切换为探索性短版并开始记录（非基线）' : (choice === 'continue' ? '已保存状态；因状态闸门本次标记为非基线' : '状态已保存，请按任务顺序开始');
    if (!storageIssues.has(KEYS.active)) toast(msg, choice === 'continue' || triggered ? 'warn' : 'success');
  }
  function submitSetup() {
    syncSetupFromForm();
    const errors = validateSetup();
    const form = document.getElementById('v2-setup-form');
    form.querySelectorAll('[data-error-for]').forEach(function (node) {
      const key = node.dataset.errorFor;
      setSetupError(key, errors[key]);
    });
    const first = form.querySelector('[aria-invalid="true"]');
    if (first) { first.focus(); return; }
    const setup = clone(ui.setup);
    const proceed = function () { if (stateGateReasons(setup).length) openStateGate(setup); else createSessionFromSetup(setup, 'none'); };
    if (active && !active.completedAt) openConfirm({ title: '开始一次新的探索？', body: '上一次探索还没有完成。开始新的探索会替换当前进度；已经保存在“我的记录”中的报告不会受影响。', confirmText: '开始新的探索', cancelText: '保留当前进度', tone: 'primary', onConfirm: proceed });
    else proceed();
  }
  /* ------------------------------ 任务与自评状态 ---------------------------- */
  function isTaskOptional(key) { return !!(Data.TASK_MAP[key] && Data.TASK_MAP[key].optional); }
  function taskResolved(key) { const r = active && active.tasks[key]; return !!(r && (r.status === 'done' || (r.status === 'skipped' && isTaskOptional(key)))); }
  function taskOrderOf(rec) {
    if (!rec) return [];
    if (rec.setupFlags && rec.setupFlags.selfReportOnly) return [];
    if (Array.isArray(rec.taskOrder) && rec.taskOrder.length) return rec.taskOrder.slice();
    return Data.activeTaskKeys(rec.mode);
  }
  function allTasksResolved() { return !!active && taskOrderOf(active).every(taskResolved); }
  function srSectionDone(key) { return !!(active && active.selfReport && active.selfReport.sectionDone && active.selfReport.sectionDone[key] === true); }
  function srComplete() { return !!active && Data.SELF_REPORT_SECTIONS.every(function (s) { return srSectionDone(s.key); }); }
  function reportReady() { return allTasksResolved() && srComplete(); }
  function firstIncompleteTask() { if (!active) return null; return taskOrderOf(active).find(function (k) { return !taskResolved(k); }) || null; }
  function firstIncompleteSection(startAfter) {
    const order = Data.SELF_REPORT_SECTIONS.map(function (s) { return s.key; });
    const start = startAfter ? order.indexOf(startAfter) + 1 : 0;
    for (let i = 0; i < order.length; i++) { const key = order[(start + i) % order.length]; if (!srSectionDone(key)) return key; }
    return null;
  }
  function symptomIds() { return Data.MODES[active.mode].symptomIds.slice(); }
  function firstUnansweredSymptomIndex() { const ids = symptomIds(); const ans = active.selfReport.symptomAnswers || {}; for (let i = 0; i < ids.length; i++) if (!isNum(ans[ids[i]])) return i; return Math.max(0, ids.length - 1); }
  function invalidateReport() { if (active) { active.report = null; active.completedAt = null; active.status = 'in_progress'; } }
  function continueNextStep() {
    if (!active) return;
    const nextTask = firstIncompleteTask();
    if (nextTask) { startTask(nextTask); return; }
    if (!srComplete()) { const sec = firstIncompleteSection(null) || 'symptoms'; openSelfReport(sec); return; }
    generateReport();
  }
  function openSelfReport(section) {
    if (!active) return;
    let key = section || firstIncompleteSection(null) || 'symptoms';
    if (Data.SELF_REPORT_SECTIONS.every(function (s) { return s.key !== key; })) key = 'symptoms';
    ui.srSection = key;
    if (key === 'symptoms') ui.srIndex = firstUnansweredSymptomIndex();
    ui.view = 'selfreport'; render(); window.scrollTo(0, 0);
  }
  function startTask(key) {
    if (!active) return;
    if (active.setupFlags && active.setupFlags.selfReportOnly) { toast('本次选择只做自评，没有行为任务。', 'info'); return; }
    if (!TaskClasses[key]) { toast('任务模块未能加载，请刷新重试', 'warn'); return; }
    const nextKey = firstIncompleteTask();
    if (nextKey !== key) { toast(nextKey ? '按本次任务顺序，请先完成「' + Data.TASK_MAP[nextKey].title.replace('（可选）', '') + '」；可暂停但不能跳序或重做。' : '所有必做任务已完成。', 'warn'); return; }
    let prev = active.tasks[key];
    if (prev && prev.status === 'skipped') { toast('已跳过的任务不能在同一档案中重新开始；如需做请清空本次进度。', 'info'); return; }
    if (prev && prev.status === 'done') { toast('已完成任务不能在本档案中重做；如需重来，请清空本次进度后新建。', 'warn'); return; }
    if (prev && prev.status === 'in_progress') {
      const cfg = Data.taskConfig(key, active.mode);
      const okPlan = Array.isArray(prev.plan) && prev.plan.length === (cfg ? cfg.main : 0) && isNum(prev.seed) && Array.isArray(prev.trials);
      if (!okPlan) { delete active.tasks[key]; prev = null; persistActive(); toast('保存的草稿与当前任务计划不一致，已清空该任务草稿，请重新开始。', 'warn'); }
    }
    const resume = prev && prev.status === 'in_progress' ? prev : null;
    if (!Array.isArray(active.actualTaskOrder)) active.actualTaskOrder = [];
    if (active.actualTaskOrder.indexOf(key) === -1) active.actualTaskOrder.push(key);
    ui.taskKey = key; ui.view = 'task'; currentTask = null; render();
    const mount = document.getElementById('task-mount'); if (!mount) return;
    const Cls = TaskClasses[key];
    const seed = (resume && resume.seed) || (isNum(active.seed) ? taskSeedFor(active.seed, key) : undefined);
    const sessionActiveBefore = Object.keys(active.tasks || {}).filter(function (k) { return k !== key; }).reduce(function (sum, k) { const c = active.tasks[k] && active.tasks[k].context; return sum + (isNum(c && c.activeMs) ? c.activeMs : 0); }, 0);
    currentTask = new Cls(mount, {
      key: key, mode: active.mode, e2e: E2E, e2eSpeed: 0.05, resume: resume, seed: seed, sessionActiveBefore: sessionActiveBefore,
      onProgress: function (draft) { if (!active) return; active.tasks[key] = draft; invalidateReport(); persistActive(); },
      onPause: function (draft, reason) {
        if (!active) return;
        if (draft.trials.length === 0 && !draft.practiceCompleted) delete active.tasks[key]; else active.tasks[key] = draft;
        invalidateReport(); persistActive(); currentTask = null; ui.taskKey = null; ui.view = 'overview'; render(); window.scrollTo(0, 0);
        if (!storageIssues.has(KEYS.active)) toast(reason === 'exit' ? '已保存并退出任务，可稍后继续' : '已暂停并保存当前进度', 'success');
      },
      onComplete: function (draft) {
        if (!active) return;
        delete draft.plan;
        active.tasks[key] = draft; invalidateReport(); persistActive(); currentTask = null; ui.taskKey = null;
        const done = taskOrderOf(active).filter(taskResolved).length; const total = taskOrderOf(active).length;
        toast('「' + Data.TASK_MAP[key].title.replace('（可选）', '') + '」已完成 · 任务进度 ' + done + ' / ' + total + ' · 先短休息', 'success');
        startRestAfterTask(key);
      },
      onSkip: function () {
        if (!active) return;
        active.tasks[key] = { status: 'skipped', startedAt: new Date().toISOString(), completedAt: null, trials: [], trajectories: [], context: {}, skippedAt: new Date().toISOString() };
        invalidateReport(); persistActive(); currentTask = null; ui.taskKey = null; ui.view = 'overview'; render(); window.scrollTo(0, 0); toast('已跳过延迟等待（可选任务）；报告会显示该任务未测 / 已跳过', 'info');
      },
      onError: function (err) {
        try { window.__V3_TASK_ERROR__ = String((err && err.stack) || err); if (window.console && console.error) console.error('TASK_ERROR', err); } catch (e) { /* noop */ }
        currentTask = null; ui.taskKey = null; ui.view = 'overview'; render(); toast('任务运行出现异常，已返回流程概览。可以再试一次。', 'warn');
      }
    });
  }
  function startRestAfterTask(completedKey) {
    const ms = E2E ? 600 : 15000;
    ui.rest = { completedKey: completedKey, nextKey: firstIncompleteTask(), until: Date.now() + ms, ms: ms };
    currentTask = null; ui.taskKey = null; ui.view = 'rest'; render(); window.scrollTo(0, 0);
  }
  function startRestTimer() {
    if (restTimer) { clearInterval(restTimer); restTimer = null; }
    if (!ui.rest) return;
    function tick() {
      if (!ui.rest || ui.view !== 'rest') { if (restTimer) { clearInterval(restTimer); restTimer = null; } return; }
      const left = Math.max(0, ui.rest.until - Date.now());
      const cd = document.querySelector('[data-rest-countdown]'); if (cd) cd.textContent = String(Math.ceil(left / 1000));
      const btn = document.querySelector('[data-action="rest-continue"]'); if (btn) { btn.disabled = left > 0; btn.classList.toggle('is-ready', left <= 0); }
    }
    tick(); restTimer = setInterval(tick, 200);
  }
  function renderRestPage() {
    const r = ui.rest || { completedKey: null, nextKey: firstIncompleteTask() }; const doneMeta = r.completedKey && Data.TASK_MAP[r.completedKey] ? Data.TASK_MAP[r.completedKey] : null;
    const next = r.nextKey && Data.TASK_MAP[r.nextKey] ? Data.TASK_MAP[r.nextKey] : null;
    return lightPage('', '<div class="container subpage v3-rest-page"><div class="v3-rest-card"><span class="eyebrow">流程可靠性</span><h1>短休息 <span>先不要马上开始下一项</span></h1><p>' + (doneMeta ? '你已完成「' + doneMeta.title.replace('（可选）', '') + '」。' : '') + '请起身、放松眼睛、喝口水，尽量不要查看消息或切换到其他任务。短暂离开屏幕有助于减少疲劳与练习效应对下一项的影响。</p><div class="v3-rest-countdown"><span data-rest-countdown>15</span><small>秒</small></div><p class="v3-rest-next">' + (next ? '下一项：<b>' + next.title.replace('（可选）', '') + '</b>（返回流程概览后开始）' : '所有行为任务已完成；休息后可以继续完成自评 / 测试后状态。') + '</p><div class="v3-rest-actions"><button type="button" class="btn btn--primary btn--lg" data-action="rest-continue" disabled>休息结束，继续流程 ' + icon('arrowRight', 18) + '</button><button type="button" class="text-button" data-action="rest-skip">跳过休息（记为流程偏差）</button></div><p class="v2-sr-side__note" style="justify-content:center">' + icon('info', 14) + ' 默认 15 秒；跳过会让本次不可作为基线。仅用于减少疲劳与顺序效应，不是医疗建议。</p></div></div>');
  }
  function restContinue() { ui.rest = null; if (restTimer) { clearInterval(restTimer); restTimer = null; } ui.view = 'overview'; render(); window.scrollTo(0, 0); toast('休息结束，继续流程', 'success'); }
  function restSkip() {
    if (!active || !ui.rest) return;
    active.protocolDeviations = active.protocolDeviations || [];
    active.protocolDeviations.push({ code: 'skipped_rest', at: new Date().toISOString(), task: ui.rest.completedKey });
    persistActive(); ui.rest = null; if (restTimer) { clearInterval(restTimer); restTimer = null; }
    ui.view = 'overview'; render(); window.scrollTo(0, 0); toast('已跳过短休息：记录为流程偏差，本次不可作为基线', 'warn');
  }
  function reviewSelfReport() { openSelfReport(null); }
  function resetActiveProgress() {
    if (!active) return;
    openConfirm({ title: '清空本次测评进度？', body: '当前档案中的全部任务、自评与未导出的报告草稿会被清空（已保存到「测评记录」中的历史报告不受影响）。', confirmText: '清空本次进度', cancelText: '保留', tone: 'danger', onConfirm: function () { if (!clearActive()) return; ui.setup = defaultSetup(); ui.reportRecord = null; ui.reportMode = null; ui.view = 'home'; render(); toast('已清空本次进度', 'info'); } });
  }

  /* -------------------------------- 流程概览 ------------------------------- */
  function validityPill(status, label) { const tone = status === 'valid' ? 'stable' : status === 'partial' ? 'watch' : 'attention'; return pill(label || (Metrics.VALIDITY_META[status] || {}).label || status, tone); }
  function labelFrom(list, value) { const x = (list || []).find(function (o) { return String(o.value) === String(value); }); return x ? x.label : (value === '' || value === null || value === undefined ? '未填' : String(value)); }
  function taskOverviewCard(key) {
    const m = Data.TASK_MAP[key], cfg = Data.taskConfig(key, active.mode), rec = active.tasks[key], total = cfg ? cfg.main : 0;
    const isNext = key === firstIncompleteTask();
    let state = 'todo', stats = '', actions = '';
    if (rec && rec.status === 'done') {
      const s = Metrics.summarizeTask(key, rec, active.mode); state = 'done';
      const badge = validityPill(s.validity.status, s.validity.label);
      stats = '<div class="v2-task-summary"><span>' + badge + '</span>';
      if (s.validity.status !== 'invalid') {
        const rows = (s.denominators && s.denominators.rows) || [];
        (s.validity.status === 'valid' && s.bands && s.bands[0] ? [s.bands[0]] : rows.slice(0, 2)).forEach(function (r) {
          const num = isNum(r.numerator) && isNum(r.denominator) ? ' ' + r.numerator + ' / ' + r.denominator + (isNum(r.rate) ? '（' + Metrics.pct(r.rate) + '）' : '') : '';
          stats += '<span>' + esc(r.label) + (r.band ? '：' + esc(r.band) : num) + '</span>';
        });
      } else { stats += '<span>不进入解释，只保留原始记录</span>'; }
      if (s.validity.status === 'partial') stats += '<span>只作有限解释（描述带关闭）</span>';
      stats += '</div>';
      actions = '<span class="ov-done">已完成 · 不可重做</span>';
    } else if (rec && rec.status === 'skipped') {
      state = 'skipped'; stats = '<div class="v2-task-summary"><span>已跳过（可选任务）· 未测</span></div>'; actions = '<span class="ov-done">已跳过</span>';
    } else if (rec && rec.status === 'in_progress' && (rec.trials.length > 0 || rec.practiceCompleted || rec.ruleCheck)) {
      state = 'partial'; const pctDone = total ? Math.round(rec.trials.length / total * 100) : 0;
      stats = '<div class="v2-task-partial"><div class="progress-track"><span style="width:' + pctDone + '%"></span></div><small>正式 ' + rec.trials.length + ' / ' + total + ' 次' + (rec.practiceCompleted ? ' · 练习已完成' + (rec.practiceGatePassed ? '（已通过门槛）' : '（门槛未通过）') : '') + (rec.ruleCheck && rec.ruleCheck.passed ? ' · 理解检查已通过' : '') + '</small></div>';
      actions = isNext ? '<button type="button" class="btn btn--primary btn--sm" data-action="start-task" data-task="' + key + '">继续（' + rec.trials.length + ' / ' + total + '）' + icon('arrowRight', 15) + '</button>' : '<button type="button" class="btn btn--ghost btn--sm" disabled>待按顺序</button>';
    } else {
      state = 'todo';
      actions = isNext ? '<button type="button" class="btn btn--primary btn--sm" data-action="start-task" data-task="' + key + '">开始' + (m.optional ? '（可选）' : '') + icon('arrowRight', 15) + '</button>' : '<button type="button" class="btn btn--ghost btn--sm" disabled>待按顺序</button>';
    }
    return '<article class="v2-overview-task tone-' + m.tone + ' is-' + state + '" data-task-card="' + key + '"><div class="v2-overview-task__index">' + m.index + '</div><div class="v2-overview-task__icon">' + icon(m.icon, 23) + '</div><div class="v2-overview-task__body"><div class="v2-ov-meta"><span>正式 ' + total + ' 次' + (m.optional ? ' · 可选' : '') + '</span></div><h3>' + m.title + '</h3><p>' + m.short + '</p>' + stats + '</div><div class="v2-overview-task__actions">' + actions + '</div></article>';
  }
  function overviewSelfCard() {
    const totalSections = Data.SELF_REPORT_SECTIONS.length;
    const done = Data.SELF_REPORT_SECTIONS.filter(function (s) { return srSectionDone(s.key); }).length;
    const state = srComplete() ? 'done' : done > 0 ? 'partial' : 'todo';
    return '<article class="v2-overview-task tone-plum is-' + state + '" data-self-card="1"><div class="v2-overview-task__index">10</div><div class="v2-overview-task__icon">' + icon('chat', 23) + '</div><div class="v2-overview-task__body"><div class="v2-ov-meta"><span>自评与生态</span><span>约 ' + (active.mode === 'quick' ? '2–3' : '4–5') + ' 分钟</span></div><h3>自评、生态与测试后状态</h3><p>5 个自评维度、成长旁证、7 天生态日志、优势与保护因素、5 个功能场景、测试后努力 / 动机 / 分心 / 猜题。</p><div class="v2-task-partial"><div class="progress-track"><span style="width:' + (done / totalSections * 100) + '%"></span></div><small>' + done + ' / ' + totalSections + ' 个部分已完成' + (srComplete() ? ' · 已完成' : '') + '</small></div></div><div class="v2-overview-task__actions"><button type="button" class="btn ' + (srComplete() ? 'btn--ghost' : 'btn--primary') + ' btn--sm" data-action="' + (done > 0 ? 'review-self' : 'start-self') + '">' + (srComplete() ? '查看 / 修改自评' : done > 0 ? '继续自评' : '开始自评') + icon('arrowRight', 15) + '</button></div></article>';
  }
  function validityPreview() {
    const tasks = {};
    taskOrderOf(active).forEach(function (k) { const rec = active.tasks[k]; if (rec && rec.status === 'done') tasks[k] = Metrics.summarizeTask(k, rec, active.mode); });
    try { return Metrics.buildValidity(active, tasks, taskOrderOf(active)); } catch (e) { return null; }
  }
  function overviewChips(pre) {
    const flag = active.setupFlags || {};
    const cs = [
      ['睡眠', isNum(pre.sleepHours) ? pre.sleepHours + ' 小时' : '—'], ['疲劳', Data.stateScaleLabel('pre', 'fatigue', pre.fatigue)],
      ['咖啡因', labelFrom(Data.CAFFEINE_LABELS.map(function (l, i) { return { value: i, label: l }; }), pre.caffeine)], ['压力', Data.stateScaleLabel('pre', 'stress', pre.stress)],
      ['分心', Data.stateScaleLabel('pre', 'distraction', pre.distraction)], ['环境', labelFrom(Data.ENV_OPTIONS, pre.environment)],
      ['服药', labelFrom(Data.MEDICATION_OPTIONS, pre.medication)], ['输入', labelFrom(Data.INPUT_METHODS, pre.inputMethod)], ['任务顺序', active.taskOrderMode === 'random' ? '随机（seed ' + active.taskOrderSeed + '）' : '固定顺序']
    ];
    let html = '<div class="v2-prestate-row">' + cs.map(function (c) { return '<span>' + icon('clock', 14) + ' ' + esc(c[0]) + ' ' + esc(c[1]) + '</span>'; }).join('') + '</div>';
    const warns = [];
    if (flag.stateGateTriggered) warns.push('状态闸门：本次为探索性 / 非基线（' + esc(flag.stateGateReason || '睡眠<5，或选择了『很疲惫』或『几乎撑不住』') + '；选择：' + esc(flag.stateGateChoice === 'selfonly' ? '只做自评' : flag.stateGateChoice === 'short' ? '探索性短版' : '继续但标记非基线') + '）');
    if (active.mode === 'quick') warns.push('探索性短版：不作基线，不与标准版直接比较。');
    if (flag.selfReportOnly) warns.push('仅自评：没有行为任务数据，不能解释任务表现。');
    if (warns.length) html += '<div class="v3-state-warning">' + icon('info', 16) + '<div>' + warns.join('<br>') + '</div></div>';
    return html;
  }
  function renderOverview() {
    if (!active) return renderHome();
    const activeTasks = taskOrderOf(active);
    const selfOnly = !!(active.setupFlags && active.setupFlags.selfReportOnly);
    const resolved = activeTasks.filter(taskResolved).length;
    const srDone = Data.SELF_REPORT_SECTIONS.filter(function (s) { return srSectionDone(s.key); }).length;
    const totalUnits = activeTasks.length + 1, doneUnits = resolved + (srComplete() ? 1 : 0);
    const pctDone = totalUnits ? Math.round(doneUnits / totalUnits * 100) : 0;
    const ready = reportReady();
    const preview = (allTasksResolved() && srComplete()) ? validityPreview() : null;
    const tierStatus = preview ? preview.status : 'pending';
    const tierLabel = preview ? preview.label : '尚未定级（完成全部项目后生成）';
    const tierNote = preview ? preview.note : (selfOnly ? '本次选择只做自评：无行为任务数据；完成自评后可生成部分有效报告。' : '进行中：完成必做任务、自评和测试后状态后生成报告与三档有效性。');
    const pre = active.preState || {};
    const stateFlags = Metrics.stateFlagList(pre, active.postState);
    const primary = ready ? '<button type="button" class="btn btn--primary btn--lg" data-action="generate-report">生成结构化报告 ' + icon('arrowRight', 18) + '</button>' : '<button type="button" class="btn btn--primary btn--lg" data-action="continue-next-step">继续下一项 ' + icon('arrowRight', 18) + '</button>';
    const cards = activeTasks.map(taskOverviewCard).join('') + overviewSelfCard();
    const nextTask = firstIncompleteTask();
    const nextLabel = selfOnly ? '完成自评与测试后状态' : nextTask ? Data.TASK_MAP[nextTask].title.replace('（可选）', '') : (!srComplete() ? '自评 / 测试后状态' : '生成报告');
    const statusBanner = '<section class="v3-status-banner v3-status-banner--' + tierStatus + '" data-validity-preview="' + esc(tierStatus) + '"><div class="v3-status-banner__main"><span class="eyebrow">有效性优先</span><h2>数据有效性：<span class="v3-status-tier">' + esc(tierLabel) + '</span></h2><p>' + esc(tierNote) + '</p><p class="v3-nondx">非临床诊断 · 所有阈值、描述带只是演示性规则；不提供诊断或用药建议。</p></div><div class="v3-status-banner__side"><span>' + (active.mode === 'quick' ? '探索性短版' : '标准版') + '</span><span>' + (active.taskOrderMode === 'random' ? '随机顺序' : '固定顺序') + '</span><span>任务顺序已记录</span></div></section>';
    const body = '<div class="container subpage overview-page">' + renderFlow(flowKeyForOverview()) +
      '<section class="overview-head"><div class="overview-head__copy"><span class="eyebrow">本次观察</span><h1>' + esc(active.profile.name) + '，按计划顺序逐项完成。</h1><p>' + (Data.MODES[active.mode] || {}).label + ' · 任务按本次固定 / 随机计划顺序完成（不能跳序或重做）；自评可提前填；每个正式试次自动保存，可暂停、退出后续做；每个任务后需短休息。</p><div class="overview-tags"><span>' + icon('user', 15) + esc(active.profile.age) + ' 岁</span><span>' + icon('layers', 15) + (Data.MODES[active.mode] || {}).label + '</span><span>' + icon('calendar', 15) + fmtDate(active.createdAt) + '</span></div>' + overviewChips(pre) + '</div><div class="overview-ring">' + progressRing(pctDone, doneUnits + '<small>/ ' + totalUnits + '</small>', '已完成单元') + '</div></section>' +
      statusBanner +
      (stateFlags.length ? '<ul class="rpt-flags v3-session-flags">' + stateFlags.map(function (f) { return '<li class="is-info"><b>' + esc(f.label) + '</b><span>' + esc(f.detail) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<div class="v2-overview-cta ' + (ready ? 'is-ready' : '') + '"><div><b>' + (ready ? '所有必做项目已完成，可以生成报告了。' : '下一步：' + esc(nextLabel)) + '</b><span>' + (ready ? '生成的报告会明确列出有效 / 部分有效 / 无效；不含七维合成指数。' : '练习 / 理解检查 / 注意力确认 / 休息均记录在案；正式试次和流程自动保存。') + '</span></div><div class="v2-overview-cta__buttons">' + primary + (ready ? '<button type="button" class="btn btn--ghost btn--sm" data-action="open-self-report">修改自评 / 后状态</button>' : '') + '</div></div>' +
      (selfOnly ? '<div class="v3-selfonly-note">' + icon('info', 16) + ' 本次只做自评：没有行为任务数据。报告只会解释自评、生态与状态，并标记为部分有效（无行为数据），不会伪造任务表现。</div>' : '<div class="v2-ov-list">' + cards + '</div>') +
      '<div class="v2-overview-bottom"><span>' + icon('shield', 15) + ' 本测评只用于健康教育与自我观察，不构成诊断；所有描述带非常模。</span><button type="button" class="text-button danger-text" data-action="reset-active">清空本次进度</button></div></div>';
    return lightPage('', body);
  }
  /* ------------------------------- 任务页面壳层 ---------------------------- */
  function renderTaskPage() {
    return '<div class="task-page"><header class="task-header"><div class="container task-header__inner"><div class="task-header__brand">' + logoMark(36) + '<span><strong>澄明注意力</strong><i>/</i><span>v3 · 自我观察进行中</span></span></div><div class="task-header__badge">' + icon('target', 16) + ' 保持专注 · 进度每个正式试次自动保存</div></div></header><main id="main" class="v2-task-main" tabindex="-1"><div class="container v2-task-container"><div id="task-mount"></div></div></main><footer class="task-page__footer"><div class="container">' + esc(Data.LEGAL.short) + '</div></footer></div>';
  }

  /* -------------------------------- 自评与生态 ----------------------------- */
  function ensureImpact(key) { const s = active.selfReport; if (!s.impact[key]) s.impact[key] = { severity: undefined, example: '' }; return s.impact[key]; }
  function nextSectionLabel(key) { const order = Data.SELF_REPORT_SECTIONS.map(function (s) { return s.key; }); const i = order.indexOf(key); return i >= 0 && i < order.length - 1 ? Data.SELF_REPORT_SECTIONS[i + 1].label : null; }
  function postStateLocked() { return !!(active && !(active.setupFlags && active.setupFlags.selfReportOnly) && !allTasksResolved()); }
  function renderSRSidebar() {
    const totalSections = Data.SELF_REPORT_SECTIONS.length;
    const items = Data.SELF_REPORT_SECTIONS.map(function (s, i) {
      const done = srSectionDone(s.key), cur = ui.srSection === s.key, locked = s.key === 'poststate' && postStateLocked();
      return '<button type="button" class="v2-sr-nav-item' + (cur ? ' is-active' : '') + (done ? ' is-done' : '') + '" data-action="sr-goto" data-section="' + s.key + '"' + (locked ? ' disabled title="完成行为任务后解锁"' : '') + '><span class="v2-sr-nav-num">' + (done ? icon('check', 14) : i + 1) + '</span><span><b>' + s.label + '</b><small>' + (locked ? '完成行为任务后解锁' : s.hint) + '</small></span></button>';
    }).join('');
    const done = Data.SELF_REPORT_SECTIONS.filter(function (s) { return srSectionDone(s.key); }).length;
    return '<aside class="v2-sr-side"><div class="v2-sr-side__head"><h2>自评与生态信息</h2><div class="v2-sr-progress"><div class="progress-track"><span style="width:' + (done / totalSections * 100) + '%"></span></div><small>' + done + ' / ' + totalSections + ' 个部分已完成 · 浏览器自动保存</small></div></div><nav class="v2-sr-nav" aria-label="自评部分">' + items + '</nav><button type="button" class="btn btn--ghost btn--sm v2-sr-back" data-action="go-overview">' + icon('arrowLeft', 15) + ' 返回流程概览</button><p class="v2-sr-side__note">' + icon('lock', 14) + ' 自评仅用于自我观察。' + (STATIC_BUILD || TOY_BUILD ? '本页只在浏览器保存记录。' : '同意启用 AI 后，摘要会包含自评汇总和测试后状态，不含你写的例子和备注。') + '</p></aside>';
  }
  function renderSRSymptoms() {
    const ids = symptomIds(), idx = Math.max(0, Math.min(ids.length - 1, ui.srIndex)); const q = Data.QUESTION_MAP[ids[idx]]; const dom = Data.DOMAIN_MAP[q.domain]; const ans = active.selfReport.symptomAnswers || {}; const selected = ans[q.id]; const answered = ids.filter(function (id) { return isNum(ans[id]); }).length; const nextSec = nextSectionLabel('symptoms');
    const opts = q.options.map(function (o, i) {
      const sel = selected === o.value;
      return '<button type="button" class="answer-option v2-sr-option' + (sel ? ' is-selected' : '') + '" data-action="sr-answer" data-value="' + o.value + '" data-number="' + (i + 1) + '" aria-pressed="' + (sel ? 'true' : 'false') + '"><kbd>' + (i + 1) + '</kbd><span class="answer-option__label">' + o.label + '</span><span class="answer-option__hint">' + o.hint + '</span><span class="answer-option__radio" aria-hidden="true"></span></button>';
    }).join('');
    return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--' + (dom.tone === 'plum' ? 'sand' : dom.tone) + '">' + dom.label + ' · 过去 6 个月</span><span class="v2-sr-count">第 ' + (idx + 1) + ' / ' + ids.length + ' 问 · 已答 ' + answered + '</span></div><div class="interview-progress"><span style="width:' + Math.round((idx + (isNum(selected) ? 1 : 0)) / ids.length * 100) + '%"></span></div><p class="v2-sr-hint">回想过去 6 个月，在多数场合下的情况；没有对错，也不用挑“看起来更好”的答案。</p><h2 class="v2-sr-question">' + esc(q.text) + '</h2><div class="answer-list v2-sr-options" role="group" aria-label="回答选项">' + opts + '</div><div class="v2-sr-controls"><button type="button" class="text-button" data-action="sr-prev"' + (idx === 0 ? ' disabled' : '') + '>' + icon('arrowLeft', 15) + ' 上一题</button><span>可按数字键 1–5 快速选择</span><button type="button" class="text-button" data-action="sr-goto" data-section="' + (nextSec ? Data.SELF_REPORT_SECTIONS.find(function (s) { return s.label === nextSec; }).key : 'growth') + '">先去下一部分 ' + icon('arrowRight', 15) + '</button></div></div>';
  }
  function renderSRGrowth() {
    const sr = active.selfReport; const sel = sr.onset;
    const opts = Data.ONSET_OPTIONS.map(function (o) { return '<button type="button" class="v2-choice-card' + (sel === o.value ? ' is-selected' : '') + '" data-action="sr-onset" aria-pressed="' + (sel === o.value) + '" data-value="' + o.value + '"><b>' + o.label + '</b><small>' + o.hint + '</small></button>'; }).join('');
    const next = nextSectionLabel('growth');
    return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--sand">成长回顾 · 12 岁以前</span><span class="v2-sr-count">可请家人或旧友协助回忆</span></div><h2 class="v2-sr-question">回想童年时期，12 岁以前，你是否已经表现出注意力不集中、多动或容易冲动的情况？</h2><div class="v2-choice-cards">' + opts + '</div><label class="field v2-sr-textarea"><span>父母 / 旧同学 / 家人的旁证备注（选填）</span><textarea data-sr-text="collateralNote" maxlength="1000" rows="4" placeholder="例如：妈妈说小学时老师常反映我上课走神；旧同学记得我总忘带作业。">' + esc(sr.collateralNote || '') + '</textarea><small>自由文本只保存在本机，不会发送给 AI；童年期信息来自回忆，可能有偏差。</small></label><div class="v2-sr-save-row"><button type="button" class="btn btn--primary btn--lg" data-action="sr-save-section" data-section="growth">保存并继续：' + (next || '功能影响') + icon('arrowRight', 18) + '</button></div></div>';
  }
  function renderSREcology() {
    const fields = Data.MODES[active.mode].ecologyIds.map(function (k) { return Data.ECOLOGY_MAP[k]; });
    const vals = active.selfReport.ecology || {};
    const cards = fields.map(function (f) {
      const scale = Data.ECOLOGY_SCALES[f.key]; const idx = Data.ecologyScaleIndex(f.key, vals[f.key]);
      const opts = scale.values.map(function (value, i) {
        return '<label class="v3-scale-option"><input type="radio" name="ecology-' + f.key + '" value="' + value + '" data-sr-eco="' + f.key + '"' + (idx === i ? ' checked' : '') + '><span class="v3-scale-option__body"><span class="v3-scale-option__dot" aria-hidden="true"></span><span>' + esc(scale.labels[i]) + '</span></span></label>';
      }).join('');
      return '<div class="v3-eco-field" data-ecology-field="' + f.key + '"><div class="v3-eco-field__head"><b>' + esc(f.question) + '</b><small>' + esc(f.hint) + '</small></div><div class="v3-scale-options" role="radiogroup" aria-label="' + esc(f.question) + '">' + opts + '</div></div>';
    }).join('');
    return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--sand">过去 7 天 · 生态日志</span><span class="v2-sr-count">8 项中的 ' + fields.length + ' 项</span></div><h2 class="v2-sr-question">过去 7 天，凭印象选最接近的一档</h2><p class="v2-sr-hint">想不起来就选最接近的一档，不需要精确，也不是道德评分。</p><div class="v3-eco-form">' + cards + '</div><div class="v2-sr-save-row"><button type="button" class="btn btn--primary btn--lg" data-action="sr-save-section" data-section="ecology">保存并继续：' + (nextSectionLabel('ecology') || '优势与保护因素') + icon('arrowRight', 18) + '</button></div></div>';
  }
  function renderSRStrengths() {
    const sr = active.selfReport; const chosen = sr.strengths || [];
    return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--mint">优势与保护因素</span><span class="v2-sr-count">可多选 · 不选也可以继续</span></div><h2 class="v2-sr-question">哪些资源、优势或保护因素，在你身上是真实存在的？</h2><p class="v2-sr-hint">报告会专门留一页呈现优势，避免只看到困难。请选择你认可的（可以说“我还在发现”），也可以写下自己的补充。</p><div class="v2-strength-grid">' + Data.STRENGTH_OPTIONS.map(function (o) { const on = chosen.indexOf(o.label) !== -1; return '<button type="button" class="v2-strength-chip' + (on ? ' is-selected' : '') + '" data-action="sr-strength" data-value="' + esc(o.label) + '" aria-pressed="' + on + '"><span class="v2-strength-check">' + icon('check', 13) + '</span><b>' + esc(o.label) + '</b><small>' + esc(o.hint) + '</small></button>'; }).join('') + '</div><label class="field v2-sr-textarea"><span>补充你的优势 / 保护因素（选填）</span><textarea data-sr-text="strengthNotes" maxlength="500" rows="3" placeholder="例如：遇到喜欢的事情能研究很久；朋友愿意找我帮忙组织活动。">' + esc(sr.strengthNotes || '') + '</textarea></label><div class="v2-sr-save-row"><button type="button" class="btn btn--primary btn--lg" data-action="sr-save-section" data-section="strengths">保存并继续：' + (nextSectionLabel('strengths') || '功能影响') + icon('arrowRight', 18) + '</button></div></div>';
  }
  function renderSRImpact() {
    const sr = active.selfReport; const impact = sr.impact || {};
    return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--amber">功能影响 · 5 个生活场景</span><span class="v2-sr-count">每项都需选择影响程度</span></div><h2 class="v2-sr-question">过去 6 个月，这些注意力或行为上的困扰，在不同场景中影响有多大？</h2><p class="v2-sr-hint">影响程度：0 几乎没有 / 1 有一点 / 2 比较明显 / 3 非常明显。例子可选填，写一句具体的情境会帮助沟通。</p><div class="v2-impact-list">' + Data.IMPACT_SCENARIOS.map(function (sc) { const it = impact[sc.key] || {}; const sev = it.severity; return '<div class="v2-impact-card" data-impact-card="' + sc.key + '"><div class="v2-impact-head"><div><b>' + sc.label + '</b><small>' + sc.hint + '</small></div><div class="v2-impact-opts" role="group" aria-label="' + esc(sc.label) + '的影响程度">' + Data.IMPACT_OPTIONS.map(function (o) { return '<button type="button" class="' + (sev === o.value ? 'is-selected' : '') + '" data-action="sr-impact" aria-pressed="' + (sev === o.value) + '" data-scenario="' + sc.key + '" data-value="' + o.value + '" title="' + o.hint + '">' + o.value + ' · ' + o.label + '</button>'; }).join('') + '</div></div><textarea aria-label="' + esc(sc.label) + '的例子（选填）" data-sr-impact-example="' + sc.key + '" maxlength="260" rows="2" placeholder="' + esc(sc.placeholder) + '">' + esc(it.example || '') + '</textarea></div>'; }).join('') + '</div><div class="v2-sr-save-row"><button type="button" class="btn btn--primary btn--lg" data-action="sr-save-section" data-section="impact">保存并完成自评 ' + icon('check', 18) + '</button></div></div>';
  }
  function renderSRPostState() {
    if (postStateLocked()) {
      return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--mint">测试后状态</span><span class="v2-sr-count">完成行为任务后解锁</span></div><h2 class="v2-sr-question">先完成行为任务，再填写测试后状态。</h2><p class="v2-sr-hint">测试后状态（努力程度、动机、分心、是否猜题）必须在你刚完成任务的实际体验之后填写，才能帮助解释表现。请先返回流程概览完成任务。</p><div class="v2-sr-save-row"><button type="button" class="btn btn--primary btn--lg" data-action="go-overview">' + icon('arrowLeft', 18) + ' 返回流程概览</button></div></div>';
    }
    const p = active.postState || {};
    const fields = Data.POST_STATE_FIELDS.map(function (f) {
      const scale = Data.POST_STATE_SCALES[f.key]; const idx = Data.stateScaleIndex(p[f.key]);
      const opts = scale.options.map(function (label, i) {
        const value = Data.STATE_SCALE_VALUES[i];
        return '<label class="v3-scale-option"><input type="radio" name="post-' + f.key + '" value="' + value + '" data-post-field="' + f.key + '"' + (idx === i ? ' checked' : '') + '><span class="v3-scale-option__body"><span class="v3-scale-option__dot" aria-hidden="true"></span><span>' + esc(label) + '</span></span></label>';
      }).join('');
      return '<div class="v2-eco-field v3-post-field v3-post-field--scale"><span class="v3-post-field__title"><b>' + esc(scale.label) + '</b><small>' + esc(scale.hint) + '</small></span><div class="v3-scale-options" role="radiogroup" aria-label="' + esc(scale.label) + '">' + opts + '</div></div>';
    }).join('');
    let guessOpts = '<option value="">请选择…</option>' + Data.GUESSING_OPTIONS.map(function (o) { return '<option value="' + esc(o.value) + '"' + (p.guessing === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
    return '<div class="v2-sr-card"><div class="v2-sr-card__top"><span class="domain-chip domain-chip--mint">测试后状态 · 必填</span><span class="v2-sr-count">完成后才能生成报告</span></div><h2 class="v2-sr-question">回想刚才完成任务时的实际感受，如实选择。</h2><p class="v2-sr-hint">这里的努力、动机、分心与猜题只用于解释本次数据，不是能力或品格的评价。请凭第一感觉选择最接近的，而不是“看起来更好”的答案。</p><div class="v3-post-grid">' + fields + '<div class="v2-eco-field v3-post-field"><span><b>是否猜题</b><small>正式试次中有多少时候靠猜而不是按规则作答？</small></span><span class="v2-eco-input"><select data-post-field="guessing">' + guessOpts + '</select></span></div></div><div class="v2-sr-save-row"><button type="button" class="btn btn--primary btn--lg" data-action="sr-save-section" data-section="poststate">保存并完成自评 ' + icon('check', 18) + '</button></div></div>';
  }
  function renderSelfReport() {
    if (!active) return renderHome();
    let bodyHTML = '';
    if (ui.srSection === 'symptoms') bodyHTML = renderSRSymptoms();
    else if (ui.srSection === 'growth') bodyHTML = renderSRGrowth();
    else if (ui.srSection === 'ecology') bodyHTML = renderSREcology();
    else if (ui.srSection === 'strengths') bodyHTML = renderSRStrengths();
    else if (ui.srSection === 'impact') bodyHTML = renderSRImpact();
    else bodyHTML = renderSRPostState();
    return lightPage('', '<div class="container subpage v2-sr-page">' + renderFlow('selfreport') + '<div class="v2-sr-layout">' + renderSRSidebar() + '<section class="v2-sr-main" data-sr-section="' + ui.srSection + '">' + bodyHTML + '</section></div></div>');
  }
  function srMarkAndAdvance(section) {
    const sr = active.selfReport; sr.sectionDone = sr.sectionDone || {}; sr.sectionDone[section] = true; persistActive();
    const next = firstIncompleteSection(section);
    if (next === 'poststate' && postStateLocked()) { ui.view = 'overview'; render(); window.scrollTo(0, 0); if (!storageIssues.has(KEYS.active)) toast('自评部分已保存；请先按顺序完成行为任务，再填写测试后状态', 'success'); return; }
    if (next) { ui.srSection = next; if (next === 'symptoms') ui.srIndex = firstUnansweredSymptomIndex(); render(); window.scrollTo(0, 0); const sec = Data.SELF_REPORT_SECTIONS.find(function (s) { return s.key === next; }); if (!storageIssues.has(KEYS.active)) toast('已保存，继续「' + (sec ? sec.label : '') + '」', 'success'); }
    else { ui.view = 'overview'; render(); window.scrollTo(0, 0); if (!storageIssues.has(KEYS.active)) toast(reportReady() ? '自评与生态信息已完成，可以生成报告了' : '已保存自评与生态信息', 'success'); }
  }
  function srAnswer(index, value) {
    if (ui.view !== 'selfreport' || ui.srSection !== 'symptoms' || !active) return;
    const ids = symptomIds(); const id = ids[index]; if (!id) return;
    const sr = active.selfReport; sr.symptomAnswers[id] = value; sr.sectionDone = sr.sectionDone || {};
    const all = ids.every(function (qid) { return isNum(sr.symptomAnswers[qid]); });
    if (all) sr.sectionDone.symptoms = true;
    persistActive();
    if (!all) { ui.srIndex = Math.min(ids.length - 1, index + 1); render(); window.scrollTo(0, 0); }
    else { srMarkAndAdvance('symptoms'); }
  }
  function srGoto(section) { if (!active) return; if (section === 'poststate' && postStateLocked()) { toast('完成行为任务后才能填写测试后状态', 'warn'); return; } ui.srSection = section; if (section === 'symptoms') ui.srIndex = firstUnansweredSymptomIndex(); render(); window.scrollTo(0, 0); }
  function srSaveSection(section) {
    const sr = active.selfReport;
    if (section === 'growth') { if (!sr.onset) { toast('请先选择 12 岁以前的情况', 'warn'); return; } srMarkAndAdvance('growth'); return; }
    if (section === 'ecology') { const ids = Data.MODES[active.mode].ecologyIds; const bad = ids.find(function (k) { const f = Data.ECOLOGY_MAP[k]; const v = sr.ecology[k]; return !isNum(v) || v < 0 || v > f.max; }); if (bad) { toast('请完整填写生态日志（没有请填 0，数值不要超过范围）', 'warn'); return; } srMarkAndAdvance('ecology'); return; }
    if (section === 'strengths') { srMarkAndAdvance('strengths'); return; }
    if (section === 'impact') { const missing = Data.IMPACT_SCENARIOS.filter(function (sc) { const it = sr.impact[sc.key]; return !it || !isNum(it.severity); }); if (missing.length) { toast('请为 5 个生活场景都选择影响程度', 'warn'); return; } srMarkAndAdvance('impact'); return; }
    if (section === 'poststate') {
      if (postStateLocked()) { toast('请先完成行为任务，再填写测试后状态', 'warn'); return; }
      const vals = {};
      for (let k = 0; k < Data.POST_STATE_FIELDS.length; k++) { const f = Data.POST_STATE_FIELDS[k]; const el = document.querySelector('input[type="radio"][data-post-field="' + f.key + '"]:checked'); const v = el ? Number(el.value) : NaN; if (!el || Data.STATE_SCALE_VALUES.indexOf(v) === -1) { toast('请选择最接近的文字选项：' + Data.POST_STATE_SCALES[f.key].label, 'warn'); return; } vals[f.key] = v; }
      const gEl = document.querySelector('[data-post-field="guessing"]'); const g = gEl ? gEl.value : '';
      if (!Data.GUESSING_OPTIONS.some(function (o) { return o.value === g; })) { toast('请选择测试后是否猜题', 'warn'); return; }
      vals.guessing = g; vals.completedAt = new Date().toISOString();
      active.postState = vals; persistActive(); srMarkAndAdvance('poststate'); return;
    }
  }

  /* --------------------------------- 报告与 AI ----------------------------- */
  function reportHasLegacyScaleText(rep) {
    try {
      const hay = JSON.stringify([rep.validity && rep.validity.flags, rep.alternativeExplanations, rep.baseline && rep.baseline.reasons, rep.overall, rep.technical, rep.trends]);
      return /\/10|0–100|疲劳≥7|疲劳 ≥7/.test(hay || '');
    } catch (e) { return false; }
  }
  function refreshLegacyReportLabels(record) {
    if (!record || !record.report || record.schemaVersion !== Data.VERSION || !reportHasLegacyScaleText(record.report)) return;
    try {
      const old = record.report; const generatedAt = old.generatedAt; const ai = old.ai;
      const fresh = Metrics.buildReport(record, history || []);
      if (generatedAt) fresh.generatedAt = generatedAt;
      if (ai) fresh.ai = ai;
      record.report = fresh;
    } catch (e) { /* 保留旧报告可读；只在新规则文案可重建时刷新展示 */ }
  }
  function getPayload(record) { return record.report.deidentifiedPayload || Metrics.buildDeidentifiedPayload(record, record.report); }
  function generateReport() {
    if (!active) return;
    if (!reportReady()) { toast('请先完成所有必做任务、自评 (含测试后状态)', 'warn'); return; }
    active.completedAt = new Date().toISOString(); active.status = 'completed';
    const newReport = Metrics.buildReport(active, history);
    active.report = newReport; persistActive(); const saved = upsertHistory(active);
    ui.reportRecord = active; ui.reportMode = 'active'; ui.aiError = null; ui.aiLoading = false; ui.view = 'report'; render(); window.scrollTo(0, 0); if (saved) toast('观察报告已生成，可在本机查看、打印或导出', 'success');
    else toast('报告已生成，但未写入历史记录。请在关闭页面前导出。', 'warn');
  }
  function aiConsoleHTML(record) {
    if (STATIC_BUILD) {
      return '<section class="v2-ai-console no-print" id="ai-console"><div class="v2-ai-console__head"><div><span class="eyebrow">可选 · 仅本地</span><h2>AI 深度解读 <small>在线静态版不含 AI 后端</small></h2><p>本页不会加载或调用 AI，也不需要填写 API Key。在线静态版可完整使用本地规则报告与导出；AI 需本地运行 <code>python server.py</code>，并只在你明确同意时把白名单脱敏摘要发送给你选择的模型服务商。</p></div><span class="v2-ai-badge">在线版 · 无 AI 后端</span></div></section>';
    }
    const ai = record.report && record.report.ai;
    const f = ui.aiForm;
    const hasAI = ai && ai.status === 'ok';
    return '<section class="v2-ai-console no-print" id="ai-console"><div class="v2-ai-console__head"><div><span class="eyebrow">可选 · 默认关闭</span><h2>AI 深度解读 <small>可选 · 默认关闭</small></h2><p>本地规则报告已经生成，AI 默认关闭。只有你明确勾选同意并点击按钮后，才会把<b>白名单脱敏摘要 JSON</b> 发送到你选择的大模型接口。摘要仍可能包含健康相关信息，请只选择你信任的模型服务商。姓名、旁证 / 例子等自由文本、逐试次原始数据、轨迹采样点与内部编号不包含在其中；AI 输出只提供行为假设与讨论问题，不是诊断或用药建议。</p></div><span class="v2-ai-badge">默认关闭 · 可选 AI</span></div>' +
      (hasAI ? '<div class="v2-ai-done">' + icon('check', 15) + ' 本报告已有 AI 解读（见上方报告中的 “AI 深度解读” 一节）。可以重新生成；若请求失败，原本地报告不受影响。</div>' : '') +
      '<div class="v2-ai-config"><div class="v2-ai-config__status" data-ai-config-status>正在读取本地后端 AI 配置…</div><div class="v2-ai-form"><label class="v2-ai-check"><input type="checkbox" id="ai-enable"' + (f.enabled ? ' checked' : '') + '><span>我已知悉并同意：启用 AI 深度解读，将白名单脱敏摘要发送到下方配置的外部模型接口。脱敏摘要仍可能包含健康相关信息，请只选择你信任的模型服务商。</span></label><div class="v2-ai-fields"><label>Base URL（OpenAI-compatible）<input id="ai-base-url" type="url" value="' + esc(f.baseUrl) + '" placeholder="https://api.openai.com/v1" autocomplete="off"></label><label>模型<input id="ai-model" type="text" value="' + esc(f.model) + '" placeholder="gpt-4o-mini / deepseek-chat" autocomplete="off"></label><label>API Key（仅本次页面内存，不写入本地存储）<input id="ai-api-key" type="password" value="' + esc(f.key) + '" placeholder="如果服务端已配置可留空" autocomplete="off" spellcheck="false"></label></div><div class="v2-ai-actions"><button type="button" class="btn btn--primary" data-action="run-ai">' + (ui.aiLoading ? '正在生成…' : (hasAI ? '重新生成 AI 解读' : '生成 AI 深度解读')) + ' ' + icon('spark', 16) + '</button><span>' + icon('lock', 13) + ' API Key 不写入源码、localStorage、报告或日志；只经本地后端转发。配置方式见 README / .env.example。</span></div><p class="v2-ai-error' + (ui.aiError ? ' is-visible' : '') + '" id="ai-error" role="alert">' + esc(ui.aiError || '') + '</p></div></div></section>';
  }
  function updateAiConsoleStatus() {
    const el = document.querySelector('[data-ai-config-status]'); if (!el) return;
    const cfg = ui.aiConfig;
    if (ui.aiConfigLoading) { el.textContent = '正在读取本地后端 AI 配置…'; return; }
    if (!cfg) { el.textContent = '未连接到本地后端（或通过 file:// 打开），暂时不能使用 AI；本地报告仍完整可用。'; return; }
    if (cfg.offline) { el.textContent = '未检测到本地 AI 后端：请通过 python server.py 启动后使用；当前本地报告不受影响。'; return; }
    if (cfg.configured) {
      el.innerHTML = '<b>服务端已配置</b> ' + esc(cfg.provider || 'OpenAI-compatible') + ' / ' + esc(cfg.model || '—') + '（' + esc(cfg.baseUrl || '—') + '）。勾选同意后可直接生成；如果你填写自己的 Key / Base URL / 模型，将优先使用你填写的配置。';
      const base = document.getElementById('ai-base-url'), model = document.getElementById('ai-model');
      if (base && !base.value) { base.value = cfg.baseUrl || ''; ui.aiForm.baseUrl = base.value; }
      if (model && !model.value) { model.value = cfg.model || ''; ui.aiForm.model = model.value; }
    } else {
      el.innerHTML = '<b>服务端未配置 API Key。</b>你可以在下方临时填写 Key、Base URL 与模型（仅本次页面内存），或在服务端设置环境变量 <code>ADHD_LLM_API_KEY</code> 等（见 .env.example）。不配置也完全不影响使用本地报告。';
    }
  }
  function loadAiConfig() {
    if (STATIC_BUILD) { ui.aiConfig = { offline: true, configured: false, static: true }; ui.aiConfigLoading = false; return; }
    if (ui.aiConfig || ui.aiConfigLoading) { updateAiConsoleStatus(); return; }
    if (window.location.protocol === 'file:') { ui.aiConfig = { offline: true, configured: false }; updateAiConsoleStatus(); return; }
    ui.aiConfigLoading = true; updateAiConsoleStatus();
    fetch('/api/ai/config', { headers: { 'Accept': 'application/json' } }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (cfg) { ui.aiConfig = cfg || { configured: false }; ui.aiConfigLoading = false; updateAiConsoleStatus(); }).catch(function () { ui.aiConfig = { offline: true, configured: false }; ui.aiConfigLoading = false; updateAiConsoleStatus(); });
  }
  function showAiError(message) { ui.aiError = message; const el = document.getElementById('ai-error'); if (el) { el.textContent = message; el.classList.add('is-visible'); } }
  async function runAI() {
    if (STATIC_BUILD) { showAiError('在线静态版不含 AI 后端；AI 需本地运行 python server.py。'); return; }
    if (!ui.reportRecord || !ui.reportRecord.report || ui.aiLoading) return;
    if (!ui.aiForm.enabled) { showAiError('请先勾选“我已知悉并同意：启用 AI 深度解读…”。未勾选时不会发起任何外部请求。'); return; }
    const f = ui.aiForm; const base = (f.baseUrl || '').trim(); const model = (f.model || '').trim(); const key = (f.key || '').trim();
    if (!base && !model && !key && !(ui.aiConfig && ui.aiConfig.configured)) { showAiError('还没有可用的 AI 配置。请填写 Base URL、模型与 API Key，或在服务端设置环境变量后重试。'); return; }
    if (base && !/^https?:\/\//i.test(base)) { showAiError('Base URL 需要以 http:// 或 https:// 开头。'); return; }
    if (window.location.protocol === 'file:') { showAiError('当前通过 file:// 打开，无法调用本地 AI 代理。请使用 启动测评.bat 或 python server.py 启动；本地报告仍可正常使用。'); return; }
    const record = ui.reportRecord; ui.aiError = null; ui.aiLoading = true;
    const btn = document.querySelector('[data-action="run-ai"]'); if (btn) { btn.disabled = true; btn.textContent = '正在生成 AI 解读…'; }
    const errEl = document.getElementById('ai-error'); if (errEl) { errEl.textContent = ''; errEl.classList.remove('is-visible'); }
    try {
      const payload = getPayload(record);
      const res = await fetch('/api/ai/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ apiKey: key || undefined, baseUrl: base || undefined, model: model || undefined, payload: payload }) });
      let data = null; try { data = await res.json(); } catch (e) { data = null; }
      if (f !== ui.aiForm) return;
      if (!res.ok || !data || data.ok !== true || !data.analysis) { throw new Error((data && data.error && data.error.message) || ('AI 代理返回错误（HTTP ' + res.status + '）')); }
      record.report.ai = { status: 'ok', generatedAt: new Date().toISOString(), model: (data.meta && data.meta.model) || model || (ui.aiConfig && ui.aiConfig.model) || 'AI', provider: (data.meta && data.meta.provider) || '', analysis: data.analysis, fallbackUsed: false };
      if (ui.reportMode === 'active' && active === record) { persistActive(); upsertHistory(active); }
      else if (ui.reportMode === 'history') { persistHistory(history); }
      ui.aiLoading = false; render(); const target = document.getElementById('rpt-ai-section') || document.getElementById('rpt-ai'); if (target) target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); else window.scrollTo(0, 0); toast('AI 深度解读已生成 · 请作为行为假设与医生沟通素材核实', 'success');
    } catch (err) {
      if (f !== ui.aiForm) return;
      ui.aiLoading = false;
      const msg = String((err && err.message) || err || '未知错误');
      ui.aiError = 'AI 解读未生成：' + msg + '。已自动保留本地报告，你可以继续查看、打印或导出；检查配置后可重试。';
      render(); const target = document.getElementById('ai-console'); if (target) target.scrollIntoView({ block: 'center' }); toast('AI 解读失败，已保留本地报告', 'warn');
    }
  }
  function renderReportView() {
    refreshLegacyReportLabels(ui.reportRecord);
    const record = ui.reportRecord; if (!record || !record.report) { ui.view = 'overview'; return renderOverview(); }
    const rep = record.report; const isHistory = ui.reportMode === 'history', isDemo = ui.reportMode === 'demo';
    const backAction = isHistory ? 'go-history' : 'go-home';
    const banner = isDemo ? '<div class="history-banner rpt-source-banner is-demo no-print">' + icon('spark', 17) + '<span>演示数据 · 由内置示例生成，不是真实用户测评</span></div>' : isHistory ? '<div class="history-banner rpt-source-banner no-print">' + icon('history', 17) + '<span>正在查看一份已保存的历史报告</span><span class="history-banner__date">' + fmtDateTime(rep.generatedAt) + '</span></div>' : renderFlow('report');
    const embeddedRestricted = TOY_BUILD && isEmbeddedFrame();
    const exportActions = '<button type="button" class="btn btn--ghost btn--sm" data-action="export-json">' + icon('download', 16) + ' 导出 JSON 原始数据</button><button type="button" class="btn btn--ghost btn--sm" data-action="export-csv">' + icon('download', 16) + ' 导出 CSV 原始试次</button><button type="button" class="btn btn--ghost btn--sm" data-action="export-html">' + icon('file', 16) + ' 导出离线 HTML</button><button type="button" class="btn btn--primary btn--sm" data-action="print-report">' + icon('printer', 16) + ' 打印 / 保存 PDF</button>';
    const actions = embeddedRestricted ? '<span class="rpt-export-note no-print">' + icon('info', 14) + ' 此嵌入环境不提供导出或打印；完整导出请使用桌面完整版。</span>' : exportActions;
    const legacyNote = isHistory && record.schemaVersion !== Data.VERSION ? '<div class="history-banner rpt-source-banner"><span>v' + esc(record.schemaVersion || '旧版') + ' 旧记录 · 原样显示，不自动迁移，不计入 v3.0.1 趋势</span></div>' : '';
    const body = '<div class="container report-page v2-report-page"><div class="report-toolbar no-print"><button type="button" class="back-link" data-action="' + backAction + '">' + icon('arrowLeft', 17) + ' ' + (isHistory ? '返回我的记录' : '返回首页') + '</button><div class="report-actions">' + actions + '</div></div>' + banner + legacyNote + Report.renderArticle(record) + aiConsoleHTML(record) + '<p class="v2-report-note no-print">' + icon('info', 14) + ' 本报告由本地规则生成，不含真实医疗记录。若使用 AI 解读，页面会明确标出；请把它当作与专业人员沟通时的讨论材料，而不是结论。</p></div>';
    return lightPage(isHistory ? 'history' : 'home', body);
  }
  function currentReportForExport() { return ui.reportRecord; }
  function runExportAction(kind) {
    if (kind === 'json') exportJSON();
    else if (kind === 'csv') exportCSV();
    else if (kind === 'html') exportOfflineHTML();
    else if (kind === 'print') printReport();
  }
  function openExportPrivacy(kind) {
    if (!ui.reportRecord) return;
    modalPrevFocus = document.activeElement;
    modalState = { type: 'exportConfirm', kind: kind, confirmed: false, onConfirm: function () { runExportAction(kind); } };
    const root = document.getElementById('modal-root');
    const title = kind === 'print' ? '打印 / 保存 PDF 前，请检查隐私' : kind === 'html' ? '导出离线 HTML 前，请检查隐私' : '导出前，请检查隐私';
    root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-icon modal-icon--primary">' + icon('lock', 24) + '</div><h2 id="modal-title">' + esc(title) + '</h2><p>这份导出将包含<b>化名、年龄、自评、自由文本（备注、例子、旁证）、报告内容</b>；JSON / CSV 还会包含<b>原始试次、操作轨迹和设备信息</b>。请先检查是否包含真实姓名或你不想分享的细节。</p><p>只有你确认后才会继续；文件生成在你自己的设备上，导出操作不调用网络。</p><label class="export-privacy-check"><input type="checkbox" id="export-privacy-check"><span>我已检查，并确认愿意导出这些内容。</span></label><button type="button" class="btn btn--primary" data-modal-action="confirm" disabled>我已了解，继续导出</button><div class="modal-actions"><button type="button" class="btn btn--quiet" data-modal-action="cancel">取消</button></div></div></div>';
    focusDialog(root, '#export-privacy-check');
  }
  function printReport() { const rec = ui.reportRecord; if (!rec) return; const old = document.title; document.title = '澄明注意力与执行功能自我观察报告_' + exportStamp(rec); window.print(); setTimeout(function () { document.title = old; syncTitle(); }, 500); }
  function exportJSON() {
    const rec = currentReportForExport(); if (!rec) return;
    const payload = { app: '澄明注意力与执行功能自我观察工具', schemaVersion: Data.VERSION, appVersion: Data.VERSION, exportedAt: new Date().toISOString(), record: exportableRecord(rec) };
    downloadBlob(JSON.stringify(payload, null, 2), 'application/json;charset=utf-8', '澄明观察_v' + Data.VERSION + '_' + exportStamp(rec) + '.json');
    toast('已导出 JSON 原始数据包（含逐试次、微行为与报告数据）', 'success');
  }
  async function exportOfflineHTML() {
    const rec = currentReportForExport(); if (!rec) return; const paper = document.getElementById('report-paper'); if (!paper) return;
    try {
      const [a, b] = await Promise.all([fetch('assets/styles.css').then(function (r) { if (!r.ok) throw new Error('styles'); return r.text(); }), fetch('assets/v2.css').then(function (r) { if (!r.ok) throw new Error('v2.css'); return r.text(); })]);
      const html = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>澄明注意力与执行功能自我观察报告</title><style>' + a + '\n' + b + '\nbody{background:#f3f0e8;margin:0;padding:26px 0 44px}.offline-report{display:block}.offline-report .report-paper{max-width:1180px;margin:0 auto}@media print{body{background:#fff!important;padding:0!important}.offline-report .report-paper{max-width:none!important;margin:0!important}}</style></head><body class="offline-report"><div class="report-page"><div class="container">' + paper.outerHTML + '</div></div></body></html>';
      downloadBlob(html, 'text/html;charset=utf-8', '澄明报告_v' + Data.VERSION + '_' + exportStamp(rec) + '.html');
      toast('已导出可离线打开的 HTML 报告', 'success');
    } catch (err) { toast('离线 HTML 导出需要读取本地样式文件，请通过本地服务器打开后重试', 'warn'); }
  }
  function downloadBlob(content, mime, filename) {
    const blob = new Blob([content], { type: mime }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1800);
  }
  function csvEscape(v) {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportCSV() {
    const rec = currentReportForExport(); if (!rec || !rec.report) return;
    const exportedAt = new Date().toISOString(); const env = rec.environment || {}; const pre = rec.preState || {}; const post = rec.postState || {};
    const meta = [rec.schemaVersion || Data.VERSION, rec.report.rulesVersion || Data.RULES_VERSION, rec.report.protocolVersion || Data.PROTOCOL_VERSION || '', exportedAt, rec.mode,
      rec.profile ? rec.profile.name : '', rec.profile ? rec.profile.age : '', env.userAgent || '', env.language || '', env.timezone || '', pre.inputMethod || '', env.refreshHz === null || env.refreshHz === undefined ? '' : env.refreshHz,
      env.screen ? env.screen.width : '', env.screen ? env.screen.height : '', env.screen ? env.screen.dpr : '',
      isNum(pre.sleepHours) ? pre.sleepHours : '', isNum(pre.fatigue) ? pre.fatigue : '', isNum(pre.caffeine) ? pre.caffeine : '', isNum(pre.stress) ? pre.stress : '', isNum(pre.distraction) ? pre.distraction : '', pre.environment || '', pre.medication || '',
      post && isNum(post.effort) ? post.effort : '', post && isNum(post.motivation) ? post.motivation : '', post && isNum(post.distraction) ? post.distraction : '', post && post.guessing || ''];
    const header = ['appVersion', 'rulesVersion', 'protocolVersion', 'exportedAt', 'mode', 'profileName', 'profileAge', 'userAgent', 'language', 'timezone', 'inputMethod', 'refreshHz', 'screenWidth', 'screenHeight', 'dpr',
      'preSleepHours', 'preFatigue', 'preCaffeine', 'preStress', 'preDistraction', 'preEnvironment', 'preMedication', 'postEffort', 'postMotivation', 'postDistraction', 'postGuessing',
      'taskKey', 'taskLabel', 'taskValidity', 'trialIndex', 'condition', 'correct', 'outcome', 'responded', 'rt', 'omission', 'commissions', 'afterSwitch', 'warmup', 'earlyClicks', 'earlyClicksWithin300ms',
      'pointerType', 'pathLength', 'straightDistance', 'pathRatio', 'meanSpeed', 'maxSpeed', 'stops', 'targetEntries', 'targetExits', 'hoverMs', 'preClickPauseMs', 'pressMs', 'taps', 'extraTaps', 'doubleClicks', 'keyboardResponded', 'pointerSamples', 'samplingIntervalMs',
      'isiPlannedMs', 'isiActualMs', 'stimulusDurationMs', 'responseWindowMs', 'trialDurationMs', 'trialStartedAtPerfMs', 'extraJson', 'timingJson'];
    const rows = [header.join(',')];
    taskOrderOf(rec).forEach(function (k) {
      const taskRec = rec.tasks && rec.tasks[k]; if (!taskRec || taskRec.status !== 'done') return;
      const summary = rec.report.tasks && rec.report.tasks[k]; const validity = summary ? summary.validity.status : '';
      (taskRec.trials || []).forEach(function (t) {
        const m = t.micro || {}; const tm = t.timing || {}; const e = t.extra || {};
        const vals = meta.concat([k, summary ? summary.label : ((Data.TASK_MAP[k] || {}).title || k), validity, t.index, t.condition, t.correct === true, t.outcome, t.responded === true, isNum(t.rt) ? t.rt : '', t.omission === true, t.commissions, t.afterSwitch === true, e.warmup === true,
          isNum(e.earlyClicks) ? e.earlyClicks : 0, isNum(e.earlyClicksWithin300ms) ? e.earlyClicksWithin300ms : 0,
          m.pointerType || '', m.pathLength, m.straightDistance, m.pathRatio, m.meanSpeed, m.maxSpeed, m.stops, m.targetEntries, m.targetExits, m.hoverMs, m.preClickPauseMs, m.pressMs, m.taps, m.extraTaps, m.doubleClicks, m.keyboardResponded === true, m.pointerSamples, m.samplingIntervalMs,
          tm.isiPlannedMs, tm.isiActualMs, tm.stimulusDurationMs, tm.responseWindowMs, tm.trialDurationMs, tm.trialStartedAtPerfMs, JSON.stringify(e), JSON.stringify(tm)]);
        rows.push(vals.map(csvEscape).join(','));
      });
    });
    downloadBlob('\ufeff' + rows.join('\r\n'), 'text/csv;charset=utf-8', '澄明原始试次_v' + Data.VERSION + '_' + exportStamp(rec) + '.csv');
    toast('已导出 CSV 原始试次（正式试次逐行，含 micro、timing、跳过/适应标记）', 'success');
  }
  function openDemo() {
    if (!window.ADHDV2.makeDemoSession) { toast('演示数据模块未加载', 'warn'); return; }
    const demo = V2.makeDemoSession();
    ui.reportRecord = demo; ui.reportMode = 'demo'; ui.aiError = null; ui.aiLoading = false; ui.aiConfig = null; ui.view = 'report'; render(); window.scrollTo(0, 0);
  }

  /* --------------------------------- 历史记录 ------------------------------ */
  function openRecord(id) { const rec = history.find(function (r) { return r.id === id; }); if (!rec) return; ui.reportRecord = rec; ui.reportMode = 'history'; ui.aiError = null; ui.aiLoading = false; ui.view = 'report'; render(); window.scrollTo(0, 0); }
  function deleteRecord(id) {
    const rec = history.find(function (r) { return r.id === id; }); if (!rec) return;
    openConfirm({ title: '删除这份测评记录？', body: '将永久删除「' + rec.profile.name + '」在 ' + fmtDateTime(rec.completedAt) + ' 的这份本地报告。删除后无法恢复；如已导出文件请自行保留。', confirmText: '删除记录', cancelText: '保留', tone: 'danger', onConfirm: function () { if (active && active.id === id && !clearActive()) return; if (!persistHistory(history.filter(function (r) { return r.id !== id; }))) return; if (ui.reportRecord && ui.reportRecord.id === id) { ui.reportRecord = null; ui.reportMode = null; ui.view = 'history'; } render(); toast('记录已删除', 'info'); } });
  }
  function clearAllHistory() {
    if (!history.length) return;
    openConfirm({ title: '清除全部测评记录？', body: '这会永久删除本机上的 ' + history.length + ' 份测评报告，且无法恢复。未完成测评的当前进度不会被删除。', confirmText: '全部清除', cancelText: '取消', tone: 'danger', onConfirm: function () { if (active && active.completedAt && !clearActive()) return; if (!persistHistory([])) return; ui.reportRecord = null; ui.reportMode = null; render(); toast('本机测评记录已清空', 'info'); } });
  }
  function renderHistory() {
    const cards = history.map(function (r) {
      const d = new Date(r.completedAt || r.report.generatedAt || r.createdAt); const rep = r.report;
      const vTone = rep.validity.status === 'valid' ? 'stable' : rep.validity.status === 'partial' ? 'watch' : 'attention';
      const baseline = rep.baseline || { eligible: false, label: '不可作为基线' };
      const usable = (rep.validity.usableTaskKeys || []).length; const total = (rep.validity.counts && rep.validity.counts.total) || Object.keys(rep.tasks || {}).length;
      const flags = (rep.validity.flags || []).filter(function (f) { return f.severity !== 'info'; });
      return '<article class="history-card v2-history-card"><div class="history-date"><strong>' + pad2(d.getDate()) + '</strong><span>' + (d.getMonth() + 1) + ' 月</span><small>' + d.getFullYear() + ' · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + '</small></div><div class="history-main"><div class="history-title"><h2>' + esc(r.profile.name) + '<span>· ' + esc(r.profile.age) + ' 岁</span></h2>' + pill((Data.MODES[r.mode] || {}).label || r.mode, 'stable') + pill('有效性：' + rep.validity.label, vTone) + pill(baseline.eligible ? '可作个人探索性基线' : '不可作基线', baseline.eligible ? 'stable' : 'watch') + (r.setupFlags && r.setupFlags.selfReportOnly ? pill('仅自评 · 无行为数据', 'watch') : '') + (r.schemaVersion !== Data.VERSION ? pill('v' + esc(r.schemaVersion || '旧版') + ' 旧记录 · 不进入 v3.0.1 趋势', 'watch') : '') + '</div><p class="history-id">v' + esc(rep.version) + ' （' + esc(rep.rulesVersion || '') + '）· ' + fmtDateTime(r.completedAt) + '</p><div class="history-metrics"><span>有效性 <b>' + esc(rep.validity.label) + '</b></span><span>可用任务 <b>' + usable + ' / ' + total + '</b></span><span>限制标记 <b>' + (flags.length ? flags.length + ' 条' : '无') + '</b></span><span>任务顺序 <b>' + esc(r.taskOrderMode === 'random' ? '随机' : '固定') + '</b></span><span>优势项 <b>' + (rep.strengths || []).length + ' 条</b></span></div><p class="history-hist-line">' + esc((rep.overall && rep.overall.summary || '').slice(0, 110)) + (rep.overall && rep.overall.summary && rep.overall.summary.length > 110 ? '…' : '') + '</p></div><div class="history-actions"><button type="button" class="btn btn--soft btn--sm" data-action="open-record" data-id="' + esc(r.id) + '">查看报告 ' + icon('arrowRight', 15) + '</button><button type="button" class="icon-button" data-action="delete-record" data-id="' + esc(r.id) + '" aria-label="删除记录" title="删除记录">' + icon('trash', 17) + '</button></div></article>';
    }).join('');
    const content = history.length ? '<div class="history-list">' + cards + '</div>' : '<div class="empty-state"><div class="empty-illustration">' + logoMark(56) + '</div><h2>还没有保存的测评记录</h2><p>完成全部必做任务、自评与测试后状态并生成报告后，记录会保存在这里。v3 记录含三档有效性、基线资格、唯一分母与原始数据导出；v2 旧记录不混合进 v3 趋势。<br>同一化名 + 年龄 + 同一模式才会进入 v3 重测趋势。</p><div class="v2-empty-actions"><button type="button" class="btn btn--primary" data-action="go-home">去开始一次探索 ' + icon('arrowRight', 17) + '</button><button type="button" class="btn btn--quiet" data-action="open-demo">先看示例报告</button></div></div>';
    const body = '<div class="container subpage history-page"><div class="page-heading page-heading--with-action"><div><span class="eyebrow">本地记录</span><h1>测评记录</h1><p>先看 <b>有效性</b> 与 <b>基线资格</b>，再看原始指标的变化方向。v3 只比较同一档案、同一模式、同一规则版本的记录，优先同时段观察；不做因果或临床推断。不同模式 / 不同版本不直接比较。</p></div>' + (history.length ? '<button type="button" class="btn btn--quiet btn--sm danger-text" data-action="clear-history">' + icon('trash', 15) + ' 清除全部记录</button>' : '') + '</div>' + content + '<p class="history-privacy">' + icon('shield', 16) + ' 没有云端账户或同步；默认只保存在本机浏览器、默认不上传。仅当你明确同意启用 AI 时，才会将白名单脱敏摘要发送给你选择的模型服务商（仍可能包含健康相关信息）。清除浏览器站点数据、更换设备或清除浏览器配置后，这些记录将无法找回；建议定期导出 JSON / CSV / 离线 HTML / PDF。v2 旧档案在旧 localStorage 键中原样保留，不会自动迁移或进入 v3 趋势。</p></div>';
    return lightPage('history', body);
  }
  /* --------------------------------- 渲染与路由 ---------------------------- */
  function syncTitle() { const t = { home: '澄明注意力 · 不贴标签的自我观察', overview: '探索流程 · 澄明注意力', task: '探索进行中 · 澄明注意力', selfreport: '自评与生态信息 · 澄明注意力', report: '注意力与执行功能自我观察报告 · 澄明', history: '我的记录 · 澄明注意力', rest: '短休息 · 澄明注意力' }; document.title = t[ui.view] || t.home; }
  function render() {
    const app = document.getElementById('app'); if (!app) return;
    let html = '';
    // 同意只对当前打开的报告有效。离开后，旧请求也不能再修改页面或记录。
    if (ui.aiRecord !== ui.reportRecord || ui.view !== 'report') {
      ui.aiRecord = ui.view === 'report' ? ui.reportRecord : null;
      ui.aiForm = { enabled: false, baseUrl: '', model: '', key: '' };
      ui.aiError = null;
      ui.aiLoading = false;
    }
    if (ui.view === 'home') html = renderHome();
    else if (ui.view === 'overview') html = active ? renderOverview() : renderHome();
    else if (ui.view === 'task') html = renderTaskPage();
    else if (ui.view === 'selfreport') html = renderSelfReport();
    else if (ui.view === 'report') html = renderReportView();
    else if (ui.view === 'history') html = renderHistory();
    else if (ui.view === 'rest') html = renderRestPage();
    else { ui.view = 'home'; html = renderHome(); }
    app.innerHTML = html;
    document.body.setAttribute('data-view', ui.view); syncTitle();
    if (ui.view === 'report') loadAiConfig();
    if (ui.view === 'rest') startRestTimer(); else if (restTimer) { clearInterval(restTimer); restTimer = null; }
    window.scrollTo(0, 0);
    if (ui.view !== 'task') {
      const notice = document.createElement('div');
      notice.id = 'storage-notice';
      notice.className = 'container no-print';
      notice.setAttribute('role', 'alert');
      if (storageIssues.size) notice.textContent = Array.from(storageIssues.values()).join(' ');
      app.prepend(notice);
    }
    const question = ui.view === 'selfreport' && app.querySelector('.v2-sr-question');
    if (question) question.tabIndex = -1;
    const main = question || document.getElementById('main'); if (main) { try { main.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
    if (E2E) window.__V2_STATE__ = function () { return { view: ui.view, taskKey: ui.taskKey, active: active ? clone(active) : null, history: clone(history), reportMode: ui.reportMode, currentReportId: ui.reportRecord ? ui.reportRecord.id : null, rest: ui.rest ? clone(ui.rest) : null }; };
  }
  function goHome() {
    if (ui.view === 'task' && currentTask) return;
    if (active && active.completedAt && !storageIssues.has(KEYS.history)) clearActive();
    ui.rest = null; if (restTimer) { clearInterval(restTimer); restTimer = null; }
    ui.reportRecord = null; ui.reportMode = null; ui.aiError = null; ui.aiLoading = false; ui.aiConfig = null; ui.view = 'home'; render(); window.scrollTo(0, 0);
  }
  function goHistory() { if (ui.view === 'task' && currentTask) return; ui.rest = null; if (restTimer) { clearInterval(restTimer); restTimer = null; } ui.reportRecord = null; ui.reportMode = null; ui.aiError = null; ui.aiLoading = false; ui.view = 'history'; render(); window.scrollTo(0, 0); }
  function goOverview() { if (!active) return goHome(); ui.rest = null; if (restTimer) { clearInterval(restTimer); restTimer = null; } ui.reportRecord = null; ui.reportMode = null; ui.aiError = null; ui.aiLoading = false; ui.view = 'overview'; render(); window.scrollTo(0, 0); }
  function continueActive() { if (!active) return; if (active.completedAt && active.report) { ui.reportRecord = active; ui.reportMode = 'active'; ui.view = 'report'; } else ui.view = 'overview'; render(); }

  function onDocumentInput(e) {
    const t = e.target; if (!t) return;
    if (t.closest && t.closest('#v2-setup-form')) {
      syncSetupFromForm();
      const field = t.closest('[data-field].has-error');
      if (field) setSetupError(field.dataset.field, validateSetup()[field.dataset.field]);
      return;
    }
    if (t.id === 'export-privacy-check' && modalState && modalState.type === 'exportConfirm') { modalState.confirmed = !!t.checked; const eb = document.querySelector('#modal-root [data-modal-action="confirm"]'); if (eb) eb.disabled = !t.checked; return; }
    if (ui.view === 'selfreport' && active) {
      if (t.matches('[data-sr-text]')) { active.selfReport[t.getAttribute('data-sr-text')] = t.value; persistActive(); return; }
      if (t.matches('[data-sr-eco]')) {
        const key = t.getAttribute('data-sr-eco'); const val = t.value.trim();
        if (val === '') delete active.selfReport.ecology[key]; else { const n = Number(val); if (Number.isFinite(n)) active.selfReport.ecology[key] = n; }
        persistActive(); return;
      }
      if (t.matches('[data-sr-impact-example]')) { const key = t.getAttribute('data-sr-impact-example'); ensureImpact(key).example = t.value; persistActive(); return; }
    }
    if (ui.view === 'report') {
      if (t.id === 'ai-enable') ui.aiForm.enabled = !!t.checked;
      else if (t.id === 'ai-base-url') ui.aiForm.baseUrl = t.value;
      else if (t.id === 'ai-model') ui.aiForm.model = t.value;
      else if (t.id === 'ai-api-key') ui.aiForm.key = t.value;
    }
  }
  function scrollBehavior() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'; }
  function onDocClick(e) {
    if (modalState) return;
    const target = e.target.closest('[data-action]'); if (!target) return;
    const app = document.getElementById('app'); if (!app || !app.contains(target)) return;
    const action = target.getAttribute('data-action');
    if (TOY_BUILD && isEmbeddedFrame() && (action === 'export-json' || action === 'export-csv' || action === 'export-html' || action === 'print-report')) { toast('此嵌入环境不提供导出或打印；完整导出请使用桌面完整版。', 'info'); return; }
    if (action === 'sr-answer' || action === 'sr-onset' || action === 'sr-strength' || action === 'sr-impact' || action === 'run-ai') e.preventDefault();
    switch (action) {
      case 'submit-setup': submitSetup(); break;
      case 'go-home': goHome(); break;
      case 'go-history': goHistory(); break;
      case 'go-overview': goOverview(); break;
      case 'scroll-setup': {
        const form = document.getElementById('v2-setup-form');
        if (form) {
          const heading = form.querySelector('h2');
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
          form.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
        }
        break;
      }
      case 'continue-active': continueActive(); break;
      case 'open-demo': openDemo(); break;
      case 'start-task': startTask(target.getAttribute('data-task')); break;
      case 'continue-next-step': continueNextStep(); break;
      case 'reset-active': resetActiveProgress(); break;
      case 'generate-report': generateReport(); break;
      case 'open-self-report': openSelfReport(null); break;
      case 'start-self': case 'review-self': openSelfReport(null); break;
      case 'sr-goto': srGoto(target.getAttribute('data-section')); break;
      case 'sr-answer': srAnswer(ui.srIndex, Number(target.getAttribute('data-value'))); break;
      case 'sr-prev': if (ui.srIndex > 0) { ui.srIndex -= 1; render(); window.scrollTo(0, 0); } break;
      case 'sr-onset': active.selfReport.onset = target.getAttribute('data-value'); persistActive(); target.parentElement.querySelectorAll('[data-action="sr-onset"]').forEach(function (b) { b.classList.toggle('is-selected', b === target); b.setAttribute('aria-pressed', String(b === target)); }); break;
      case 'sr-strength': {
        const val = target.getAttribute('data-value'); const arr = active.selfReport.strengths || (active.selfReport.strengths = []); const i = arr.indexOf(val); if (i === -1) arr.push(val); else arr.splice(i, 1); persistActive(); target.classList.toggle('is-selected', arr.indexOf(val) !== -1); target.setAttribute('aria-pressed', arr.indexOf(val) !== -1 ? 'true' : 'false'); break;
      }
      case 'sr-impact': { const key = target.getAttribute('data-scenario'); const it = ensureImpact(key); it.severity = Number(target.getAttribute('data-value')); persistActive(); target.closest('.v2-impact-opts').querySelectorAll('button').forEach(function (b) { b.classList.toggle('is-selected', b === target); b.setAttribute('aria-pressed', String(b === target)); }); break; }
      case 'sr-save-section': srSaveSection(target.getAttribute('data-section')); break;
      case 'open-record': openRecord(target.getAttribute('data-id')); break;
      case 'delete-record': deleteRecord(target.getAttribute('data-id')); break;
      case 'clear-history': clearAllHistory(); break;
      case 'print-report': openExportPrivacy('print'); break;
      case 'export-json': openExportPrivacy('json'); break;
      case 'export-csv': openExportPrivacy('csv'); break;
      case 'export-html': openExportPrivacy('html'); break;
      case 'run-ai': runAI(); break;
      case 'rest-continue': restContinue(); break;
      case 'rest-skip': restSkip(); break;
      default: break;
    }
  }
  function onKeyDown(e) {
    if (modalState) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(false); }
      if (e.key === 'Tab') {
        const controls = document.querySelectorAll('#modal-root button:enabled, #modal-root input:enabled');
        const first = controls[0], last = controls[controls.length - 1];
        if (first && (document.activeElement === (e.shiftKey ? first : last) || (e.shiftKey && document.activeElement.matches('[role=dialog]')))) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
      return;
    }
    if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (ui.view !== 'selfreport' || ui.srSection !== 'symptoms') return;
    const tag = (document.activeElement && document.activeElement.tagName) || ''; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (/^[1-9]$/.test(e.key)) { const b = document.querySelector('.v2-sr-option[data-number="' + e.key + '"]'); if (b) { e.preventDefault(); b.click(); } }
  }

  /* --------------------------------- 模态框与确认 -------------------------- */
  function focusDialog(root, initial) {
    document.getElementById('app').inert = true;
    document.body.classList.add('has-modal');
    const dialog = root.querySelector('[role="dialog"]');
    const description = dialog.querySelector('p');
    description.id = 'modal-description';
    dialog.setAttribute('aria-describedby', description.id);
    const control = root.querySelector(initial);
    if (dialog.scrollHeight > dialog.clientHeight) {
      dialog.tabIndex = -1;
      dialog.focus();
    } else if (control) control.focus();
  }
  function openConfirm(o) {
    modalPrevFocus = document.activeElement; modalState = o || {};
    const tone = modalState.tone === 'danger' ? 'danger' : 'primary'; const root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-icon modal-icon--' + tone + '">' + icon(tone === 'danger' ? 'info' : 'spark', 24) + '</div><h2 id="modal-title">' + esc(modalState.title || '请确认') + '</h2><p>' + esc(modalState.body || '') + '</p><div class="modal-actions"><button type="button" class="btn btn--quiet" data-modal-action="cancel">' + esc(modalState.cancelText || '取消') + '</button><button type="button" class="' + (tone === 'danger' ? 'btn btn--danger' : 'btn btn--primary') + '" data-modal-action="confirm">' + esc(modalState.confirmText || '确认') + '</button></div></div></div>';
    focusDialog(root, tone === 'danger' ? '[data-modal-action="cancel"]' : '[data-modal-action="confirm"]');
  }
  function closeModal(confirmed) {
    const st = modalState; if (!st) return; modalState = null; const root = document.getElementById('modal-root'); root.innerHTML = ''; document.body.classList.remove('has-modal');
    document.getElementById('app').inert = false;
    const trigger = modalPrevFocus;
    modalPrevFocus = null;
    if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    const cb = confirmed ? st.onConfirm : st.onCancel;
    if (typeof cb === 'function') cb();
  }
  function onModalClick(e) {
    const ch = e.target.closest('[data-modal-choice]');
    if (ch && modalState && modalState.type === 'stateGate') { e.preventDefault(); handleStateGateChoice(ch.getAttribute('data-modal-choice')); return; }
    const a = e.target.closest('[data-modal-action]'); if (a) { e.preventDefault(); if (a.getAttribute('data-modal-action') === 'confirm' && modalState && modalState.type === 'exportConfirm' && !modalState.confirmed) return; closeModal(a.getAttribute('data-modal-action') === 'confirm'); return; }
    if (e.target.hasAttribute && e.target.hasAttribute('data-modal-backdrop')) { if (modalState && modalState.type === 'stateGate') handleStateGateChoice('backdrop'); else closeModal(false); }
  }
  function onBeforeUnload(e) { if (currentTask && !currentTask.destroyed) { e.preventDefault(); e.returnValue = ''; return ''; } return undefined; }

  function init() {
    loadLocal(); ui.setup = defaultSetup();
    if (active) { if (active.completedAt && active.report) { ui.reportRecord = active; ui.reportMode = 'active'; ui.view = 'report'; } else ui.view = 'overview'; }
    document.addEventListener('click', onDocClick);
    document.addEventListener('input', onDocumentInput);
    document.addEventListener('change', onDocumentInput);
    document.addEventListener('keydown', onKeyDown);
    document.getElementById('modal-root').addEventListener('click', onModalClick);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('afterprint', syncTitle);
    if (E2E) { window.__V3_E2E__ = { getState: function () { return { view: ui.view, taskKey: ui.taskKey, active: active ? clone(active) : null, history: clone(history), reportMode: ui.reportMode, currentReportId: ui.reportRecord ? ui.reportRecord.id : null, rest: ui.rest ? clone(ui.rest) : null }; }, getTask: function () { return currentTask; } }; window.__V2_E2E__ = window.__V3_E2E__; }
    measureRefreshRate();
    render();
    if (!active && !history.length && window.location.search.indexOf('e2e=1') === -1) { /* first visit: no toast needed */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
