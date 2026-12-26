/* 澄明 v3 · 原始指标优先的报告渲染（无七维合成指数）
 * 可打印 / 离线 HTML / 9 节 + 可选 AI 附加节；所有结论都以三档有效性与分母为前置。
 */
(function (global) {
  'use strict';
  const V2 = global.ADHDV2 = global.ADHDV2 || {};
  const Data = V2.Data, Metrics = V2.Metrics;
  const R = {};
  function esc(v) { return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function pct(v, d) { return Metrics.pct(v, d === undefined ? 0 : d); }
  function ms(v, d) { return isNum(v) ? (d ? v.toFixed(d) : Math.round(v)) + ' ms' : '—'; }
  function secs(msv) { return Metrics.fmtDuration(msv); }
  function fmtDate(iso) { const d = new Date(iso); if (isNaN(d)) return '—'; const p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function fmtDateTime(iso) { const d = new Date(iso); if (isNaN(d)) return '—'; const p = function (n) { return (n < 10 ? '0' : '') + n; }; return fmtDate(iso) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function logo(size) { return '<svg class="brand-mark" width="' + (size || 42) + '" height="' + (size || 42) + '" viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="14" fill="#0f5c54"/><g fill="#d8ece4"><ellipse cx="22" cy="13.2" rx="4.4" ry="7.1"/><ellipse cx="22" cy="30.8" rx="4.4" ry="7.1"/><ellipse cx="13.2" cy="22" rx="7.1" ry="4.4"/><ellipse cx="30.8" cy="22" rx="7.1" ry="4.4"/></g><circle cx="22" cy="22" r="3.6" fill="#f6b26e"/></svg>'; }
  function toneOf(status) { return status === 'valid' ? 'stable' : status === 'partial' ? 'watch' : 'attention'; }
  function badge(label, tone) { return '<span class="rpt-badge rpt-badge--' + tone + '"><i></i>' + esc(label) + '</span>'; }
  function validBadge(v) { return badge(v.label || (Metrics.VALIDITY_META[v.status] || {}).label || v.status, toneOf(v.status)); }
  const SECTION_LEADS = {
    '01': '先看这次数据整体可不可靠，再看它适合被怎样解读。',
    '02': '这一节是任务中的原始表现和口径；不熟悉数字可以先跳过，回到第一页看结论。',
    '03': '这一节记录作答时的操作方式，只描述这一次怎么点的，不是能力或人格标签。',
    '04': '这一节是你自己填写的状态、近半年困扰和生活影响；它们是这次建议的主要依据之一。',
    '05': '这一节记录你的优势和保护因素；优势和困难可以同时存在。',
    '06': '这一节提醒：同样的表现可能有别的解释，例如睡眠、压力、环境或设备。',
    '07': '这一节只在同一档案、同一模式、同一版本之间比较过去几次；第一次做时还没有趋势。',
    '08': '这一节可以打印给医生或咨询师，帮助你们更快开始交谈；它不是诊断文件。',
    '09': '最后一节列出规则、阈值和版本，方便核对或复现；不需要先读懂它才能做决定。'
  };
  function sectionHead(no, kicker, title, tag) { return '<div class="report-section__head"><span class="report-section__no">' + no + '</span><div class="report-section__title"><span class="eyebrow">' + kicker + '</span><h2>' + title + '</h2></div>' + (tag || '') + '</div>' + (SECTION_LEADS[no] ? '<p class="rpt-section-lead">' + SECTION_LEADS[no] + '</p>' : ''); }
  function bullets(arr) { return (arr || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join(''); }
  function listOrNone(arr, empty) { return arr && arr.length ? bullets(arr) : '<li class="is-muted">' + esc(empty || '暂无') + '</li>'; }
  function labelFrom(list, value) { const x = (list || []).find(function (o) { return String(o.value) === String(value); }); return x ? x.label : (value === null || value === undefined || value === '' ? '未记录' : String(value)); }
  const PATH_LABEL = { early: '前半', middle: '中段', late: '后半' };

  /* -------------------------------- 图表 ---------------------------------- */
  function windowChart(windows, key, color) {
    const vals = (windows || []).map(function (w) { return key === 'accuracy' ? w.accuracy : w.rtMean; });
    if (!windows || !windows.length || !vals.some(isNum)) return '<div class="rpt-chart-empty">分窗数据不足</div>';
    const maxV = key === 'accuracy' ? 1 : Math.max.apply(null, vals.filter(isNum).concat([1]));
    const W = 270, H = 98, padX = 14, top = 18, bottom = 30, baseY = H - bottom, chartH = baseY - top;
    let bars = '';
    windows.forEach(function (w, i) {
      const v = vals[i]; const cx = padX + (W - padX * 2) * (i + 0.5) / windows.length; const bw = Math.min(42, (W - padX * 2) / windows.length * 0.52);
      if (isNum(v)) {
        const h = Math.max(3, chartH * v / maxV); const y = baseY - h;
        bars += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="5" fill="' + color + '" opacity="' + (key === 'accuracy' ? '.78' : '.28') + '"/>';
        bars += '<text x="' + cx + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" class="rpt-chart-val">' + (key === 'accuracy' ? pct(v) : Math.round(v) + 'ms') + '</text>';
      } else bars += '<text x="' + cx + '" y="' + (baseY - 10) + '" text-anchor="middle" class="rpt-chart-val">—</text>';
      bars += '<text x="' + cx + '" y="' + (H - 14) + '" text-anchor="middle" class="rpt-chart-axis">' + esc(w.label) + ' (n=' + w.total + ')</text>';
      bars += '<text x="' + cx + '" y="' + (H - 3) + '" text-anchor="middle" class="rpt-chart-axis">' + (key === 'accuracy' ? '正确率' : '正确RT均值') + '</text>';
    });
    return '<svg class="rpt-mini-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (key === 'accuracy' ? '分窗正确率' : '分窗正确 RT 均值') + '"><line x1="' + padX + '" y1="' + baseY + '" x2="' + (W - padX) + '" y2="' + baseY + '" stroke="rgba(22,59,54,.12)" stroke-width="1"/>' + bars + '</svg>';
  }
  function rtHistogram(record, key) {
    const rec = record.tasks && record.tasks[key]; let trials = rec && Array.isArray(rec.trials) ? rec.trials : [];
    if (key === 'task_switching') trials = trials.filter(function (t) { return !(t.extra && t.extra.warmup === true); });
    let rts = trials.filter(function (t) { return t.correct === true && isNum(t.rt); }).map(function (t) { return t.rt; });
    if (rts.length < 2) return '<div class="rpt-chart-empty">正确 RT 数据不足</div>';
    rts = rts.slice().sort(function (a, b) { return a - b; });
    const min = rts[0], max = rts[rts.length - 1], span = Math.max(1, max - min), nb = 8; const counts = Array(nb).fill(0);
    rts.forEach(function (v) { let b = Math.floor((v - min) / span * nb); if (b >= nb) b = nb - 1; counts[b] += 1; });
    const peak = Math.max.apply(null, counts); let bars = '';
    counts.forEach(function (c, i) { const h = peak ? Math.max(2, 55 * c / peak) : 2; const x = 12 + i * (226 / nb); bars += '<rect x="' + x.toFixed(1) + '" y="' + (67 - h).toFixed(1) + '" width="22" height="' + h.toFixed(1) + '" rx="4" fill="#4d9e8c" opacity=".78"/><text x="' + (x + 11).toFixed(1) + '" y="84" text-anchor="middle" class="rpt-chart-axis">' + Math.round(min + span * i / nb) + '</text>'; });
    return '<svg class="rpt-mini-chart is-hist" viewBox="0 0 250 96" role="img" aria-label="正确试次 RT 分布直方图"><line x1="8" y1="67" x2="244" y2="67" stroke="rgba(22,59,54,.12)" stroke-width="1"/>' + bars + '<text x="12" y="12" class="rpt-chart-axis">正确 RT 分布 · n=' + rts.length + '（仅 correct 的试次）</text></svg>';
  }
  function trajectorySvg(ex) {
    const W = 360, H = 210, pad = 18, iw = W - pad * 2, ih = H - pad * 2 - 14; let grid = '';
    for (let i = 0; i <= 4; i++) { grid += '<line x1="' + (pad + iw * i / 4) + '" y1="' + pad + '" x2="' + (pad + iw * i / 4) + '" y2="' + (pad + ih) + '" stroke="rgba(22,59,54,.06)"/><line x1="' + pad + '" y1="' + (pad + ih * i / 4) + '" x2="' + (pad + iw) + '" y2="' + (pad + ih * i / 4) + '" stroke="rgba(22,59,54,.06)"/>'; }
    let zone = ''; if (ex.targetZone) zone = '<rect x="' + (pad + ex.targetZone.x * iw).toFixed(1) + '" y="' + (pad + ex.targetZone.y * ih).toFixed(1) + '" width="' + (ex.targetZone.w * iw).toFixed(1) + '" height="' + (ex.targetZone.h * ih).toFixed(1) + '" rx="6" fill="rgba(228,153,90,.12)" stroke="#d89158" stroke-dasharray="4 4" stroke-width="1.3"/>';
    const pts = (ex.samples || []).map(function (s) { return [(pad + s[1] * iw).toFixed(1), (pad + s[2] * ih).toFixed(1)]; });
    const poly = pts.length > 1 ? '<polyline points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '" fill="none" stroke="#167e70" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>' : '';
    const first = pts[0] || ['0', '0'], last = pts[pts.length - 1] || first;
    return '<svg class="rpt-trajectory" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="指针移动轨迹示例">' + grid + zone + poly + '<circle cx="' + first[0] + '" cy="' + first[1] + '" r="4.3" fill="#fffdf8" stroke="#167e70" stroke-width="2"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="4.8" fill="#ee9c5b" stroke="#fffdf8" stroke-width="1.6"/><text x="' + pad + '" y="' + (H - 4) + '" class="rpt-chart-axis">起点 ○ → 终点 ●（归一化舞台坐标；虚线框为目标区）</text></svg>';
  }
  function ciText(ci) { return ci && ci.length === 2 ? pct(ci[0], 1) + '–' + pct(ci[1], 1) : '—'; }
  function rowLine(r, forTable) {
    if (forTable) return '<tr><td>' + esc(r.label) + '</td><td class="num">' + r.numerator + ' / ' + r.denominator + '</td><td class="num">' + (isNum(r.rate) ? pct(r.rate, 1) : '—') + '</td><td>' + ciText(r.ci95) + '</td><td>' + (r.band ? esc(r.band) : '—') + '</td><td class="def">' + esc(r.definition) + '</td></tr>';
    return '<div class="rpt-row-brief"><span>' + esc(r.label) + '</span><b>' + r.numerator + ' / ' + r.denominator + (isNum(r.rate) ? ' · ' + pct(r.rate, 1) : '') + '</b>' + (r.band ? '<em>' + esc(r.band) + '</em>' : '') + '</div>';
  }
  function trialSet(record, key) { const rec = record.tasks && record.tasks[key]; let tr = rec && Array.isArray(rec.trials) ? rec.trials : []; if (key === 'task_switching') tr = tr.filter(function (t) { return !(t.extra && t.extra.warmup === true); }); return tr; }

  /* -------------------------------- 封面 / 状态 ------------------------------- */
  function cover(record, rep) {
    const duration = record.createdAt && (record.completedAt || rep.generatedAt) ? Math.max(0, new Date(record.completedAt || rep.generatedAt) - new Date(record.createdAt)) : null;
    const tm = rep.timing || {}; const tms = function (v) { return isNum(v) ? secs(v) : '—'; };
    const meta = [['化名', record.profile.name], ['年龄', record.profile.age + ' 岁'], ['评估日期', fmtDate(record.completedAt || rep.generatedAt)], ['版本 / 模式', 'v' + rep.version + ' · ' + ((Data.MODES[record.mode] || {}).label || record.mode)], ['有效作答时长', tms(tm.activeMs)], ['离开失焦', tms(tm.awayMs)], ['总跨度（含暂停）', tms(tm.spanMs)]];
    return ['<section class="rpt-cover">', '  <div class="rpt-cover__top"><div class="report-brand">' + logo(44) + '<div><strong>澄明</strong><span>注意力与执行功能评估 · 模拟系统</span></div></div><span class="rpt-sim-pill">SIMULATION · 非临床诊断文件</span></div>', '  <div class="rpt-cover__title"><span class="report-kicker">ATTENTION &amp; EXECUTIVE FUNCTION · v3 VALIDITY-FIRST REPORT</span><h1>注意力与执行功能<br>行为评估模拟报告</h1><p>原始指标 · 唯一分母 · 三档有效性 · 状态与流程记录 · 重测趋势</p></div>', '  <div class="rpt-cover__watermark" aria-hidden="true">SIMULATION</div>', '  <div class="rpt-meta-grid">' + meta.map(function (p) { return '<div><span>' + esc(p[0]) + '</span><strong>' + esc(p[1]) + '</strong></div>'; }).join('') + '</div>' + (tm.provided ? '<p class="rpt-time-note">有效作答时长只累计任务前台作答；离开失焦为屏幕隐藏或窗口失焦的并集；总跨度从开始到完成，包含暂停、休息、填写等非作答时间' + (tm.spanMs > Math.max((tm.activeMs || 0) + (tm.awayMs || 0) + 120000, 3600000) ? '，本次总跨度较大，可能含暂停或隔夜' : '') + '。</p>' : ''), '  <div class="rpt-validity rpt-validity--' + rep.validity.status + '"><div>' + validBadge(rep.validity) + ' ' + (rep.baseline && rep.baseline.eligible ? badge('可作个人探索性基线', 'stable') : badge('不可作为基线', 'watch')) + '</div><p>' + esc(rep.validity.note) + '</p></div>', '  <div class="rpt-cover__note"><b>重要：</b>本文件是健康教育与自我观察模拟报告，不是医疗诊断、临床心理测验或用药依据。v3 不生成七维综合指数。任务、自评、描述带、阈值与有效性规则均为演示性设计，未经临床常模、重信度或效度验证。</div>', '</section>'].join('');
  }
  function statePanel(record, rep) {
    const pre = record.preState || {}, post = record.postState || {};
    const items = [['睡眠', isNum(pre.sleepHours) ? pre.sleepHours + ' 小时' : '—'], ['测试前疲劳', Data.stateScaleLabel('pre', 'fatigue', pre.fatigue)], ['咖啡因 / 能量饮料', labelFrom(Data.CAFFEINE_LABELS.map(function (l, i) { return { value: i, label: l }; }), pre.caffeine)], ['最近压力', Data.stateScaleLabel('pre', 'stress', pre.stress)], ['分心', Data.stateScaleLabel('pre', 'distraction', pre.distraction)], ['环境', labelFrom(Data.ENV_OPTIONS, pre.environment)], ['是否服药', labelFrom(Data.MEDICATION_OPTIONS, pre.medication)], ['主要输入方式', labelFrom(Data.INPUT_METHODS, pre.inputMethod)], ['测试后努力', Data.stateScaleLabel('post', 'effort', post.effort)], ['测试后动机', Data.stateScaleLabel('post', 'motivation', post.motivation)], ['测试后分心', Data.stateScaleLabel('post', 'distraction', post.distraction)], ['是否猜题', labelFrom(Data.GUESSING_OPTIONS, post.guessing)]];
    const stateWarn = safeFlags(rep).filter(function (f) { return f.scope === 'session' && (f.severity === 'info') && /state|post_|medication/.test(f.code); });
    const b = rep.baseline || { reasons: [] };
    return '<div class="rpt-panel rpt-state-panel"><div class="panel-heading"><h3>测试前状态、努力与测试后状态</h3><span>仅作状态解释 · 非能力证据</span></div><div class="rpt-state-grid">' + items.map(function (it) { return '<div><span>' + esc(it[0]) + '</span><b>' + esc(it[1]) + '</b></div>'; }).join('') + '</div>' + (stateWarn.length ? '<ul class="rpt-flags">' + stateWarn.map(function (f) { return '<li class="is-info"><b>' + esc(f.label) + '</b><span>' + esc(f.detail) + '</span></li>'; }).join('') + '</ul>' : '') + '<div class="rpt-baseline-box"><b>基线资格：' + esc(b.label || '不可作为基线') + '</b>' + (b.reasons && b.reasons.length ? '<ul>' + bullets(b.reasons) + '</ul>' : '<p>基线资格只表示“可用于同模式个人重测比较”，不是临床基线。</p>') + '</div></div>';
  }
  function safeFlags(rep) { return (rep.validity && rep.validity.flags) || []; }

  /* -------------------------------- 总览 ---------------------------------- */
  function briefTaskRows(t) {
    const rows = (t.denominators && t.denominators.rows) || [];
    return rows.slice(0, 3).map(function (r) { return rowLine(r, false); }).join('');
  }
  function supportAdvice(rep, record) {
    const self = (rep && rep.selfReport) || {}; const st = (rep && rep.validity && rep.validity.status) || 'invalid';
    const selfOnly = !!(record && record.setupFlags && record.setupFlags.selfReportOnly);
    if (self.selfConcern) {
      return { tier: 'A', headline: '建议：预约一次专业评估。', body: '你在自评里报告了较频繁的注意力 / 冲动相关困扰，并说它们已经影响生活。这不是诊断，但值得预约精神科或临床心理科做一次正式评估；你不需要先拿到诊断才去。这个建议主要依据你的自评与生活影响，不是任务分数。' };
    }
    if (!selfOnly && st === 'valid') {
      return { tier: 'B', headline: '建议：可以先观察，但别等到很严重。', body: '从你填写的自评看，暂时没有达到本工具的求助参考线；这不等于‘没事’，也不能代替医生判断。如果困扰持续数月、明显影响生活，或你为此担心，就可以预约评估。' };
    }
    return { tier: 'C', headline: '建议：这份数据不足以替你判断；如果困扰持续，建议直接预约评估。', body: '不需要先用一份网页测试证明自己够不够资格。' };
  }
  function supportLetter(rep, record) {
    const advice = supportAdvice(rep, record);
    const pre = record.preState || {}; const post = record.postState || {};
    const st = rep.validity.status || 'invalid';
    const statusExplain = st === 'valid' ? '这次流程基本完整，可以有限地描述这一次的表现。' : st === 'partial' ? '这次流程有部分限制，只能谨慎看可用的部分。' : '这次数据不足以描述任务表现，不建议据此对自己下结论。';
    const stateBits = [
      '睡眠 ' + (isNum(pre.sleepHours) ? pre.sleepHours + ' 小时' : '未记录'),
      '现在疲劳：' + (isNum(pre.fatigue) ? Data.stateScaleLabel('pre', 'fatigue', pre.fatigue) : '未记录'),
      '压力：' + (isNum(pre.stress) ? Data.stateScaleLabel('pre', 'stress', pre.stress) : '未记录'),
      '开始前分心：' + (isNum(pre.distraction) ? Data.stateScaleLabel('pre', 'distraction', pre.distraction) : '未记录')
    ];
    if (isNum(post.effort)) stateBits.push('测试后努力：' + Data.stateScaleLabel('post', 'effort', post.effort));
    if (isNum(post.distraction)) stateBits.push('测试后分心：' + Data.stateScaleLabel('post', 'distraction', post.distraction));
    let scenario = '从最近一周里选一个最困扰你的场景，写下一件具体的小事：当时在做什么？发生了什么？';
    const impactItems = (rep.selfReport && Array.isArray(rep.selfReport.impactItems)) ? rep.selfReport.impactItems.slice() : [];
    impactItems.sort(function (a, b) { return (b.severity || 0) - (a.severity || 0); });
    const top = impactItems[0];
    if (top) {
      const severity = Data.IMPACT_OPTIONS[top.severity] ? Data.IMPACT_OPTIONS[top.severity].label : '';
      const raw = record.selfReport && record.selfReport.impact && record.selfReport.impact[top.key];
      const ex = raw && raw.example ? String(raw.example).trim() : '';
      scenario = '<b>你选的一个困扰场景：' + esc(top.label) + (severity ? '（' + esc(severity) + '）' : '') + '。</b>' + (ex ? '你写下的具体例子：“' + esc(ex) + '”' : '在报告上写下一件最近发生的具体小事：当时在做什么？发生了什么？');
    }
    const q = (Array.isArray(rep.clinicianQuestions) && rep.clinicianQuestions[0]) ? rep.clinicianQuestions[0] : '这些问题大约从什么时候开始？在哪些场景最明显？';
    const tired = (isNum(pre.sleepHours) && pre.sleepHours < 5) || (isNum(pre.fatigue) && pre.fatigue >= 7);
    const statusLabel = (rep.validity && rep.validity.label) || '数据不足';
    return '<section class="report-section rpt-support rpt-firstlook" id="rpt-support" data-advice-tier="' + advice.tier + '">' +
      '<div class="rpt-support__head"><span class="eyebrow">先看这一页 · 先对你说几句</span><h2>我需要去看医生吗？</h2><p>不用先看懂后面的数字。只看这一页也足够帮你决定下一步；后面的页面是给想核对数据和医生看的。</p></div>' +
      '<div class="rpt-advice rpt-advice--' + advice.tier + '"><span class="rpt-advice__kicker">先回答你最关心的问题</span><h3>' + esc(advice.headline) + '</h3><p class="rpt-advice__body">' + esc(advice.body) + '</p><p class="rpt-advice__reason">这不是诊断，也不是医疗建议；上面的建议主要依据你的自评与生活影响，不依据任务分数。即使任务分数高，只要自评和生活影响达到关注线，仍建议预约；任务分数低也不能反过来替你下结论。</p></div>' +
      '<p class="rpt-support__warm">你不是一道需要被评分的题。</p>' +
      '<div class="rpt-firstlook-grid">' +
        '<div class="rpt-firstlook-card"><b>数据可信度：' + esc(statusLabel) + '</b><p>' + esc(statusExplain) + '</p><p class="rpt-firstlook-state">' + esc(stateBits.join(' · ')) + '</p></div>' +
        '<div class="rpt-firstlook-card"><b>能说 / 不能说</b><p>这次任务和自评能说明什么；不能判断是否 ADHD、不能预测能力/人格/未来、不能替代医生。</p><p>只看这一次的环境和状态，不是关于你的定论。</p></div>' +
      '</div>' +
      '<div class="rpt-firstlook-steps"><h3>把这份记录变成下一步：只做三件小事</h3><ol>' +
        '<li><b>只选一个困扰场景，写下一件具体的小事。</b><p>' + scenario + '</p></li>' +
        '<li><b>试一个 5 分钟的小实验。</b><p>挑一件你最近拖着的小事，只开始做 5 分钟，时间到就可以停。留意开始前的阻力有没有变化。这不是治疗，只是一个小小的观察。</p></li>' +
        '<li><b>带报告与问题去咨询。</b><p>如果决定预约，带上这份报告，可以从这个问题开始问：' + esc(q) + '</p></li>' +
      '</ol></div>' +
      '<div class="rpt-support__cards">' +
        '<article class="rpt-support-card"><span>01</span><h3>数字不定义你</h3><p>这里的比率、反应时和标签只说明这一次任务里的一个侧面，不能概括你的价值、能力或未来。</p></article>' +
        '<article class="rpt-support-card"><span>02</span><h3>困难不妨碍你有力量</h3><p>你经历的不容易是真的；优势不是安慰分，不用来抵消困难。两件事可以同时存在。</p></article>' +
        '<article class="rpt-support-card"><span>03</span><h3>求助不是认输</h3><p>求助不需要先有诊断，也不代表你脆弱。它是你为自己争取支持的一种选择。</p></article>' +
      '</div>' +
      (tired ? '<p class="rpt-support__rest">先照顾今天的身体，比从这份数据里多得出一个结论更重要。睡眠不足或高疲劳时，可以休息、改天再试，或只做自评；不必勉强完成。</p>' : '') +
      '<div class="rpt-support__safety"><h3>如果情况紧急</h3><p>如果你有自伤、伤人的想法，或正处于紧急危险，请立即拨打 <b>120 / 110</b>，或前往最近的急诊。</p><p>中国大陆非紧急心理支持可拨打 <b>12356</b>；它不能替代危机干预。</p><p>12–17 岁：请让监护人或你信任的成年人陪你一起看、一起决定下一步。</p></div>' +
      '<p class="rpt-support__soft">如果读到这里让你更难受，你可以合上页面、先暂停，或只带自评去求助。你不需要一次看完，也不需要现在就做决定。</p>' +
      '</section>';
  }
  function overview(rep, record) {
    const v = rep.validity, o = rep.overall, counts = v.counts || {};
    const reasonFlags = safeFlags(rep).filter(function (f) { return f.severity !== 'info'; }).slice(0, 6);
    const briefs = Object.keys(rep.tasks).map(function (k) {
      const t = rep.tasks[k]; return '<div class="rpt-task-brief ' + (t.validity.status === 'invalid' ? 'is-invalid' : '') + '"><div class="rpt-task-brief__head"><b>' + esc(t.label) + '</b>' + validBadge(t.validity) + '<span>n=' + t.total + (t.warmupExcluded ? '（计分；另 ' + t.warmupExcluded + ' 个适应试次不计）' : '') + '</span></div>' + (t.validity.status === 'invalid' ? '<p class="rpt-chart-note">无效：不进入任何行为表现解释，仅保留原始记录。</p>' : briefTaskRows(t)) + '</div>';
    }).join('');
    return ['<section class="report-section rpt-overview">', sectionHead('01', 'OVERVIEW', '总览'), '  <div class="rpt-hero3 rpt-hero3--' + v.status + '"><div><span class="report-hero__eyebrow">数据有效性等级 / VALIDITY TIER</span><h2>' + esc(v.label) + '</h2><p>' + esc(o.summary) + '</p><div class="rpt-hero3__reasons">' + o.reasons.slice(0, 4).map(function (x) { return '<span>· ' + esc(x) + '</span>'; }).join('') + '</div></div><div class="rpt-hero3__counts"><div><b>' + (counts.valid || 0) + '</b><span>有效任务</span></div><div><b>' + (counts.partial || 0) + '</b><span>部分有效</span></div><div><b>' + (counts.invalid || 0) + '</b><span>无效任务</span></div></div></div>', '  <div class="rpt-two-col rpt-overview-cols"><div class="rpt-panel"><div class="panel-heading"><h3>这份数据能支持什么 / 不能支持什么</h3></div><div class="rpt-cansay"><div><h4>可以说</h4><ul>' + listOrNone(o.canSay, '无') + '</ul></div><div><h4>不能说</h4><ul>' + listOrNone(o.cannotSay, '无') + '</ul></div></div>' + (reasonFlags.length ? '<div class="rpt-flag-mini"><h4>限制摘要（详见任务节与技术附录）</h4><ul class="rpt-flags">' + reasonFlags.map(function (f) { return '<li class="is-' + f.severity + '"><b>' + esc(f.label) + '</b><span>' + esc(f.detail) + '</span></li>'; }).join('') + '</ul></div>' : '') + '</div>' + statePanel(record, rep) + '</div>', '  <div class="rpt-panel rpt-brief-panel"><div class="panel-heading"><h3>关键原始指标速览</h3><span>仅在有效 / 部分有效任务显示数值；描述带只在有效任务显示</span></div><div class="rpt-brief-grid">' + (briefs || '<p class="rpt-chart-note">本次没有行为任务数据（仅自评）。不填补、不外推。</p>') + '</div><p class="rpt-chart-note">每行格式：指标 · 分子 / 分母 · 比率（%）· 描述带。完整分母定义、Wilson 95% 区间和 RT 统计见下一节。描述带均为演示性规则，非常模、非临床切点；只在任务有效时显示，按指标方向解释。' + (Object.keys(rep.tasks).some(function (k) { return rep.tasks[k].sampleCaution; }) ? ' 注意：时间估计与延迟等待样本小，仅作描述，不用于稳定趋势。' : '') + '</p></div>', '</section>'].join('');
  }
  function taskChips(key, sp) {
    const chips = [];
    function add(label, val) { if (val !== undefined && val !== null && val !== '') chips.push('<span class="rpt-chip"><small>' + label + '</small><b>' + esc(val) + '</b></span>'); }
    if (key === 'go_nogo' || key === 'sart') { add('Go 命中', sp.goHitCount + ' / ' + sp.goCount); add('Go 漏答', sp.goOmissionCount + ' / ' + sp.goCount); add('No-Go 误点', sp.nogoFalseAlarmCount + ' / ' + sp.nogoCount); add('全部试次中误报', sp.totalFalseAlarmRate === null ? '—' : pct(sp.totalFalseAlarmRate, 1)); }
    if (key === 'flanker') { add('一致正确 RT n', sp.congruentCorrectRtN); add('不一致正确 RT n', sp.incongruentCorrectRtN); add('冲突代价', sp.conflictCostStable ? Math.round(sp.conflictCostMs) + ' ms' : '不稳定：' + (sp.conflictCostReason || '')); }
    if (key === 'task_switching') { add('切换 / 重复 n', sp.switchCount + ' / ' + sp.repeatCount); add('切换代价', sp.switchCostStable ? Math.round(sp.switchCostMs) + ' ms' : '不稳定：' + (sp.switchCostReason || '')); }
    if (key === 'visual_search') { add('目标命中', sp.targetHitCount + ' / ' + sp.presentCount); add('无目标误报', sp.absentFalseAlarmCount + ' / ' + sp.absentCount); add('集合大小代价', sp.setSizeCostStable ? Math.round(sp.setSizeCostMs) + ' ms' : '不稳定'); }
    if (key === 'time_estimation') { add('容差内命中次数', sp.hitCount + ' 次'); add('有产出 n', sp.respondedCount); add('平均绝对相对误差', isNum(sp.meanAbsRelativeError) ? pct(sp.meanAbsRelativeError, 1) : '—'); add('偏早 / 偏晚', pct(sp.earlyRate) + ' / ' + pct(sp.lateRate)); if (sp.byTarget && sp.byTarget.length) add('各区间 n', sp.byTarget.map(function (g) { return g.targetMs / 1000 + 's=' + g.n; }).join(' / ')); }
    if (key === 'working_memory') { add('阈值跨度估计', sp.thresholdSpanEstimate === null ? '—' : sp.thresholdSpanEstimate); add('最高 / 最低 span', sp.maxSpan + ' / ' + sp.minSpan); add('位置正确率均值', isNum(sp.positionAccuracyMean) ? pct(sp.positionAccuracyMean, 1) : '—'); add('按 span 正确率', (sp.bySpan || []).map(function (g) { return g.span + ':' + g.correct + '/' + g.n; }).join(' · ') || '—'); }
    if (key === 'simple_rt') { add('提前点击 / 试次', sp.earlyClicksPerTrial === null ? '—' : sp.earlyClicksPerTrial); add('300ms 内提前点击', sp.earlyClicksWithin300msTotal || 0); }
    if (key === 'delay_wait') { add('成功等待', sp.successCount + ' / ' + (sp.successCount + sp.abandonedCount + (sp.omissionCount || 0))); add('成功等待率', pct(sp.successRate)); add('提前点击 / 试次', sp.earlyClicksPerTrial === null ? '—' : sp.earlyClicksPerTrial); add('放弃轮数', sp.abandonedCount); }
    return '<div class="rpt-chips">' + chips.join('') + '</div>';
  }
  function taskCard(key, t, record) {
    const flags = t.validity.flags || [];
    const rows = (t.denominators && t.denominators.rows) || [];
    const stat = [
      ['总正确率', pct(t.accuracy), 'correct=' + t.correct + ' / n=' + t.total],
      ['正确 RT n', String(t.rt.n), '仅 correct & rt 数值'],
      ['RT 均值', ms(t.rt.mean), '正确 RT'],
      ['RT 中位', ms(t.rt.median), '正确 RT'],
      ['RT SD', ms(t.rt.sd), '正确 RT'],
      ['RT CV', t.rt.cv === null ? '—' : pct(t.rt.cv, 1), 'SD / 均值'],
      ['慢反应尾', t.slowTail.ratio === null ? '—' : pct(t.slowTail.ratio), isNum(t.slowTail.threshold) ? '阈值 ' + Math.round(t.slowTail.threshold) + ' ms（mean+2SD）' : 'n 不足'],
      ['错误后 RT 变化', t.errors.slowingMs === null ? '—' : Math.round(t.errors.slowingMs) + ' ms', t.errors.evaluated ? '错误 ' + t.errors.count + ' 次，最长连续 ' + t.errors.maxConsecutiveErrors : '无可评估错误']
    ].map(function (s) { return '<div class="rpt-stat"><span>' + s[0] + '</span><strong>' + s[1] + '</strong><small>' + s[2] + '</small></div>'; }).join('');
    const protocol = t.protocol || {}; const q = protocol.ruleCheck || {}; const acs = protocol.attentionChecks || [];
    const rawTrials = record.tasks[key] && record.tasks[key].trials || [];
    const stims = rawTrials.map(function (x) { return x.timing && x.timing.stimulusDurationMs; }).filter(isNum); const isis = rawTrials.map(function (x) { return x.timing && x.timing.isiActualMs; }).filter(isNum);
    const order = record.taskOrder || [];
    const protocolLine = '练习：' + (protocol.practiceCompleted ? '已完成' : '未完成') + ' · 练习次数 ' + (protocol.practiceAttempts || 0) + ' · 练习正确率 ' + (protocol.practiceAccuracy === null ? '—' : pct(protocol.practiceAccuracy)) + ' · 门槛：' + (protocol.practiceGatePassed ? '通过' : '未通过') + ' · 理解检查：' + (q.passed ? '通过' : '未通过') + '（答错 ' + (q.failures || 0) + ' 次）· 注意力确认：' + (acs.length ? (acs.every(function (c) { return c.passed; }) ? '通过' : '未通过') + '（' + acs.length + ' 次，失败 ' + acs.reduce(function (a, c) { return a + (c.failures || 0); }, 0) + ' 次）' : '未触发 / 未记录') + ' · 正式试次：原始 ' + t.rawTotal + ' → 计分 ' + t.total + (t.warmupExcluded ? '（排除适应 ' + t.warmupExcluded + '）' : '') + (stims.length ? ' · 实际刺激时长中位 ' + Math.round(Metrics.median(stims)) + ' ms' : '') + (isis.length ? ' · 实际 ISI 中位 ' + Math.round(Metrics.median(isis)) + ' ms（范围 ' + Math.round(Math.min.apply(null, isis)) + '–' + Math.round(Math.max.apply(null, isis)) + '）' : '');
    return ['<article class="report-panel rpt-task-card' + (t.validity.status === 'invalid' ? ' is-invalid' : '') + '" data-task-key="' + key + '">', '  <div class="rpt-task-card__head"><div><span class="rpt-task-key">' + esc(key) + '</span><h3>' + esc(t.label) + '</h3></div><div class="rpt-task-card__badges">' + validBadge(t.validity) + '<span class="rpt-duration">n=' + t.total + (t.warmupExcluded ? ' + ' + t.warmupExcluded + ' 适应' : '') + (t.timing && t.timing.provided ? ' · 有效作答 ' + secs(t.timing.activeMs) : (t.durationMs !== null ? ' · ' + secs(t.durationMs) : '')) + '</span></div></div>', flags.length ? '<ul class="rpt-flags rpt-task-flags">' + flags.map(function (f) { return '<li class="is-' + (f.severity === 'invalid' ? 'invalid' : f.severity) + '"><b>' + esc(f.label) + '</b><span>' + esc(f.detail) + '</span></li>'; }).join('') + '</ul>' : '', (t.sampleCaution ? '<p class="rpt-sample-caution"><b>样本小，仅作描述，不用于稳定趋势。</b> 时间估计与延迟等待试次有限；不显示疲劳斜率，也不生成“前后段波动”标签。</p>' : '') + '  <div class="rpt-denom-wrap"><div class="panel-heading"><h4>分母与口径（唯一口径表）</h4><span>分子 / 分母 / 比率 / Wilson 95% / 描述带 / 定义</span></div><table class="rpt-denom-table"><thead><tr><th>指标</th><th>分子 / 分母</th><th>比率</th><th>探索性 95% 区间</th><th>描述带</th><th>定义（必须按此分母读）</th></tr></thead><tbody>' + (rows.map(function (r) { return rowLine(r, true); }).join('') || '<tr><td colspan="6">无数据</td></tr>') + '</tbody></table><p class="rpt-chart-note rpt-band-note">描述带（若有）是演示性规则，非常模、非临床切点；只在任务有效时显示，按指标方向解释。RT 中位数只作本次描述，不代表好坏。</p>' + (t.validity.status !== 'valid' ? '<p class="rpt-chart-note">该任务状态为「' + esc(t.validity.label) + '」：描述带关闭、不外推；仅展示原始数值与分母供复核。</p>' : '') + '</div>' + '  <div class="rpt-stat-grid">' + stat + '</div>' + '  <div class="rpt-task-charts"><div class="rpt-mini-panel"><div class="panel-heading"><h4>分窗趋势（小任务不切碎）</h4><span>' + (t.windows.length >= 3 ? '前 / 中 / 后三段；每段 ≥20' : '前半 / 后半；每段 n=' + t.windows.map(function (w) { return w.total; }).join(' / ')) + '</span></div>' + windowChart(t.windows, 'accuracy', '#3c9e8b') + windowChart(t.windows, 'rtMean', '#e39a5c') + '<p class="rpt-chart-note">分窗仅作描述；观察疲劳需要看前后段与窗口 n，不以单个分窗下结论。' + (t.fatigue.rtSlopeMsPerTrial === null ? ' 正确 RT n<8，不估计疲劳斜率。' : ' fatigue: 斜率 ' + t.fatigue.rtSlopeMsPerTrial + ' ms/试次（n=' + t.fatigue.slopeN + '），前→后段正确率变化 ' + (t.fatigue.accuracyChange === null ? '—' : Math.round(t.fatigue.accuracyChange * 100) + '%') + '。') + '</p></div><div class="rpt-mini-panel"><div class="panel-heading"><h4>正确试次 RT 分布</h4><span>错误 / 漏答 / 抢答不计入正确 RT</span></div>' + rtHistogram(record, key) + '<p class="rpt-chart-note">RT n=' + t.rt.n + '，仅 correct=true 且 rt 数值的正式计分试次。' + (t.bins.length >= 2 ? ' 每 20 试次 bins：' + t.bins.map(function (b) { return '第' + b.from + '–' + b.to + '试次 ' + (b.accuracy === null ? '—' : pct(b.accuracy)); }).join(' · ') : ' 少于 2 个 20 试次 bins，不画疲劳分箱曲线。') + '</p></div></div>' + taskChips(key, t.taskSpecific) + (key === 'task_switching' ? '<p class="rpt-chart-note">切换 vs 重复条件的正确率只描述本次，不能推断稳定能力差异。</p>' : '') + '  <p class="rpt-protocol-line"><b>流程记录：</b>' + esc(protocolLine) + '</p>' + '  <p class="rpt-protocol-line"><b>任务顺序：</b>' + (order.length ? esc(order.join(' → ')) : '未记录') + ' · 本任务由计划 ' + esc(record.taskOrderMode === 'random' ? '随机' : '固定') + ' 顺序执行 · 原始数据 / CSV 可复核上述每个数。</p>' + '</article>'].join('');
  }
  function tasksSection(rep, record) {
    const keys = Object.keys(rep.tasks);
    return ['<section class="report-section rpt-tasks">', sectionHead('02', 'TASK PERFORMANCE', '任务表现', '<span class="rpt-section-note">' + keys.length + ' 个已完成任务 · 有效 / 部分有效 / 无效三档</span>'), '  <p class="rpt-lead">每个任务以同一份原始试次输出：<b>分子 / 分母 / 定义</b>、比率与探索性 Wilson 95% 区间、正确 RT 统计（仅 correct 的试次）、分窗与错误后行为。描述带仅在任务有效时生成；无效任务只保留原始记录，不解释方向，也不进入趋势比较。</p>', '  <div class="rpt-task-list">' + keys.map(function (k) { return taskCard(k, rep.tasks[k], record); }).join('') + '</div>', '</section>'].join('');
  }

  /* -------------------------------- 微行为 --------------------------------- */
  function microSection(rep, record) {
    const agg = rep.micro.aggregate, sw = rep.micro.switch;
    const stats = [['指针 / 键盘试次', agg.trialsWithMicro, '键盘试次 ' + agg.keyboardTrials], ['路径长度比均值', agg.pathRatioMean === null ? '—' : agg.pathRatioMean, 'n=' + (agg.pathRatioN || 0)], ['峰值速度最大值', agg.maxSpeedMax === null ? '—' : agg.maxSpeedMax + ' px/ms', '仅描述'], ['点击保持 / 按压均值', agg.pressMsMean === null ? '—' : Math.round(agg.pressMsMean) + ' ms', 'pointerdown → up'], ['点击前微停顿均值', agg.preClickPauseMsMean === null ? '—' : Math.round(agg.preClickPauseMsMean) + ' ms', 'n=' + (agg.pauseN || 0)], ['额外连点 / 双击', agg.extraTapsTotal + ' / ' + agg.doubleClicksTotal, '全部任务合计'], ['切屏 / 失焦', sw.tabSwitches + ' / ' + sw.windowBlurs, '累计离开 ' + Math.round(sw.awayMs / 1000) + ' s'], ['切回后 / 其他准确率', sw.afterSwitchTrialCount ? pct(sw.afterSwitchAccuracy) + ' / ' + pct(sw.otherAccuracy) : '—', sw.afterSwitchTrialCount ? '切回后 n=' + sw.afterSwitchTrialCount : '没有切回后试次']].map(function (s) { return '<div class="rpt-stat"><span>' + s[0] + '</span><strong>' + s[1] + '</strong><small>' + s[2] + '</small></div>'; }).join('');
    const pts = Object.keys(rep.micro.byPointerType || {});
    const ptTable = pts.length ? '<div class="rpt-panel"><div class="panel-heading"><h3>按输入方式分开（不混合鼠标与触摸）</h3><span>描述性 · n 不足不做推断</span></div><table class="rpt-denom-table rpt-pointer-table"><thead><tr><th>输入方式</th><th>试次 n</th><th>正确率</th><th>错误率</th><th>额外连点率</th><th>路径比</th><th>点击前停顿</th><th>按压时长</th><th>采样点 / 平均间隔</th></tr></thead><tbody>' + pts.map(function (pt) { const b = rep.micro.byPointerType[pt]; return '<tr><td>' + esc(pt) + '</td><td class="num">' + b.trialCount + '</td><td class="num">' + pct(b.accuracy, 1) + '</td><td class="num">' + pct(b.errorRate, 1) + '</td><td class="num">' + pct(b.extraTapRate, 1) + '</td><td class="num">' + (b.pathRatioMean === null ? '—' : b.pathRatioMean) + '</td><td class="num">' + (b.preClickPauseMsMean === null ? '—' : Math.round(b.preClickPauseMsMean) + ' ms') + '</td><td class="num">' + (b.pressMsMean === null ? '—' : Math.round(b.pressMsMean) + ' ms') + '</td><td class="num">' + (b.pointerSamplesMean === null ? '—' : b.pointerSamplesMean) + ' / ' + (b.samplingIntervalMsMean === null ? '—' : b.samplingIntervalMsMean + ' ms') + '</td></tr>'; }).join('') + '</tbody></table><p class="rpt-chart-note">触摸组“额外连点率” = 有额外点击（extraTaps>0）的试次 ÷ 该输入方式的全部试次；它只是描述性的连点 / 疑似误触指标，不是设备级误触检测。采样以 pointermove 事件为源并按约 55Hz（≥16ms）节流；down/up 不丢。</p></div>' : '';
    const trajectories = []; Object.keys(rep.tasks || {}).forEach(function (k) { (rep.tasks[k].trajectories || []).slice(0, 1).forEach(function (tr) { trajectories.push(Object.assign({ taskKey: k, taskLabel: rep.tasks[k].label }, tr)); }); });
    const trajHtml = trajectories.slice(0, 4).map(function (tr) { return '<figure class="rpt-traj"><figcaption><b>' + esc(tr.taskLabel) + '</b><span>第 ' + tr.trialIndex + ' 试次 · ' + esc(tr.outcome || '') + ' · ' + ms(tr.rt) + '</span></figcaption>' + trajectorySvg(tr) + '</figure>'; }).join('');
    const tagsHtml = (rep.micro.styleTags || []).map(function (t) { return '<div class="rpt-style-tag"><div><b>' + esc(t.label) + '</b><span>描述性标签 · 非诊断</span></div><p>' + esc(t.description) + '</p><ul>' + bullets(t.evidence) + '</ul></div>'; }).join('');
    return ['<section class="report-section rpt-micro">', sectionHead('03', 'MICRO-BEHAVIOUR TELEMETRY', '微行为与操作风格', badge(agg.trialsWithMicro ? '结构化微行为记录' : '微行为记录有限', 'stable')), '  <p class="rpt-lead">微行为仅来自本次任务内的指针 / 触摸事件与页面可见性事件，不含摄像头、麦克风、键盘内容或生物识别。它描述“这次怎么操作”，不是额外能力分数，不能用于诊断。鼠标、触摸与键盘按输入方式分开，样本不足不做推断。</p>', '  <div class="rpt-stat-grid rpt-stat-grid--four">' + stats + '</div>', '  <div class="rpt-panel"><div class="panel-heading"><h3>指针轨迹样例</h3><span>最多 4 个正式试次样例 · 归一化坐标 · 约 55Hz 采样</span></div>' + (trajHtml ? '<div class="rpt-traj-grid">' + trajHtml + '</div>' : '<div class="rpt-chart-empty">本次未记录可绘制轨迹（可能主要使用键盘或轻点）。原始微行为仍在 JSON / CSV。</div>') + '</div>', ptTable, '  <div class="rpt-panel rpt-style-panel"><div class="panel-heading"><h3>描述性操作风格标签</h3><span>仅描述本次有效任务 · 非人格或诊断标签</span></div>' + tagsHtml + '<p class="rpt-chart-note">' + (sw.switchCount ? '本次任务记录到 ' + sw.switchCount + ' 次切屏 / 失焦，累计离开约 ' + Math.round(sw.awayMs / 1000) + ' 秒。' + (sw.afterSwitchTrialCount ? '切回后前 3 个试次准确率 ' + pct(sw.afterSwitchAccuracy) + '（其他 ' + pct(sw.otherAccuracy) + '），RT 中位 ' + ms(sw.afterSwitchRtMedian) + '（其他 ' + ms(sw.otherRtMedian) + '）。' : '切回后没有足够试次可比较。') : '本次任务未记录到切屏或窗口失焦；但仅凭这一点不能判断你平时是否容易分心。') + '</p></div>', '</section>'].join('');
  }

  /* -------------------------------- 自评等 --------------------------------- */
  function selfSection(rep, record) {
    const self = rep.selfReport, raw = record.selfReport || {};
    const onset = self.onset === 'early' ? '自评：12 岁以前比较明显' : self.onset === 'later' ? '自评：12 岁以前不明显' : self.onset === 'unsure' ? '自评：记不清' : '未记录';
    const eco = Data.ECOLOGY_FIELDS.filter(function (f) { return isNum(self.ecology[f.key]); }).map(function (f) { return '<div class="rpt-eco-item"><span>' + esc(f.label) + '</span><b>' + esc(Data.ecologyLabel(f.key, self.ecology[f.key])) + '</b></div>'; }).join('');
    const impact = self.impactItems.map(function (it) { const ex = raw.impact && raw.impact[it.key] && raw.impact[it.key].example ? String(raw.impact[it.key].example).trim() : ''; return '<div class="rpt-impact-row"><div><b>' + esc(it.label) + '</b><span>' + esc(Data.IMPACT_OPTIONS[it.severity] ? Data.IMPACT_OPTIONS[it.severity].label : '—') + '</span></div><p>' + (ex ? esc(ex) : '<i>未填写具体例子</i>') + '</p></div>'; }).join('');
    const modeCfg = Data.MODES[record.mode] || {};
    return ['<section class="report-section rpt-self">', sectionHead('04', 'SELF-REPORT & ECOLOGY', '自评与生态信息', badge((modeCfg.label || '') + ' · ' + self.domains.reduce(function (a, d) { return a + d.itemCount; }, 0) + ' 个自评条目', 'stable')), '  <p class="rpt-lead">症状与相关维度条目为参考常见注意力、执行与情绪调节领域原创改写的自评描述，不是标准化诊断量表，也不是临床访谈。快速版只含部分条目，不能与标准版直接比较；自评与生态信息是自报，可能有回忆偏差。</p>', '  <div class="rpt-panel"><div class="panel-heading"><h3>五个自评维度</h3><span>0–4：从不 → 总是 · 频繁条目=3 或 4</span></div><div class="rpt-domain-list">' + self.domains.map(function (d) { const val = d.mean === null ? 0 : Math.min(100, d.mean / 4 * 100); return '<div class="rpt-domain-row' + (d.elevated ? ' is-up' : '') + '"><div class="rpt-domain-head"><b>' + esc(d.label) + (d.core ? '<small>核心</small>' : '<small>相关</small>') + '</b><span>' + (d.mean === null ? '—' : d.mean.toFixed(2)) + ' <small>/4 · 频繁 ' + d.frequentCount + ' / ' + d.itemCount + '</small></span></div><div class="rpt-domain-bar"><span style="width:' + val + '%"></span></div><p>频繁条目 ' + d.frequentCount + ' / ' + d.itemCount + ' · 频繁比例 ' + pct(d.ratio, 1) + ' · 本模拟阈值：≥' + d.threshold + ' 项 ' + (d.elevated ? '<b class="is-up">达到</b>' : '<span>未达到</span>') + '</p></div>'; }).join('') + '</div><p class="rpt-chart-note">“核心”指注意力与多动冲动；“相关”指抑制控制、组织 / 时间管理、情绪反刍。自评关注信号 = 核心维度达到频繁条目阈值且生活影响 ≥4/15。均为演示性规则，不是临床切点。</p></div>', '  <div class="rpt-two-col"><div class="rpt-panel"><div class="panel-heading"><h3>成长回顾</h3><span>仅作沟通线索</span></div><p class="rpt-simple"><b>' + esc(onset) + '</b></p>' + (self.collateralNote ? '<blockquote class="rpt-note">“' + esc(self.collateralNote) + '”<small>用户填写的旁证备注（仅本地展示，不进 AI）</small></blockquote>' : '<p class="rpt-chart-note">未填写旁证备注。童年期信息来自回忆，可能有偏差。</p>') + '</div><div class="rpt-panel"><div class="panel-heading"><h3>过去 7 天生态日志</h3><span>自报 · 描述性</span></div><div class="rpt-eco-grid">' + (eco || '<p class="is-muted">未填写生态日志</p>') + '</div><p class="rpt-chart-note">以上为你选择的文字档位（旧记录的数字会按最接近的档位显示）。生态日志为自报回顾，用于把日常体验与任务表现放在一起看，不能作为诊断证据；“熬夜 / 刷视频失控 / 拖延”等不能简单归因为意志力不足。</p></div></div>', '  <div class="rpt-panel rpt-impact-panel"><div class="panel-heading"><h3>功能影响与具体例子</h3><span>总分 ' + self.impactTotal + ' / 15 · ' + (self.impactConcern ? '达到本模拟关注线（≥4）' : '未达到关注线') + '</span></div><div class="rpt-impact-list">' + impact + '</div></div>', '</section>'].join('');
  }
  function strengthsSection(rep, record) {
    const cards = rep.strengths.map(function (s) { return '<div class="rpt-strength' + (s.source === 'user' ? ' is-user' : ' is-observed') + '"><span>' + (s.source === 'user' ? '你选择的优势' : '本次有效数据中观察到的资源') + '</span><h3>' + esc(s.label) + '</h3><p>' + esc(s.detail) + '</p></div>'; }).join('');
    const notes = record.selfReport && record.selfReport.strengthNotes ? '<blockquote class="rpt-note">“' + esc(record.selfReport.strengthNotes) + '”<small>你补充的优势备注</small></blockquote>' : '';
    return ['<section class="report-section rpt-strengths">', sectionHead('05', 'STRENGTHS & PROTECTIVE FACTORS', '保护因素与优势', badge('必须被看见的一面', 'stable')), '  <p class="rpt-lead">困难与优势可以同时存在。以下内容一部分来自你自己的选择，一部分来自本次有效任务中的相对资源；它们不是“安慰分”，也不用于抵消或否认你正在经历的困扰。</p>', '  <div class="rpt-strength-grid">' + cards + '</div>' + notes, '  <div class="rpt-tip-line"><b>怎么用这一页：</b>和医生或信任的人交谈时，可以从“我已经有哪些资源”“哪些条件能让我更容易发挥这些优势”开始，而不是只列出问题清单。</div>', '</section>'].join('');
  }
  function alternativesSection(rep) {
    const levelLabel = { possible: '可能影响本次表现', limited: '依据有限，仍需考虑', unlikely: '目前依据较少' };
    const items = rep.alternativeExplanations.map(function (a) { return '<div class="rpt-alt rpt-alt--' + a.level + '"><span>' + esc(levelLabel[a.level] || '依据有限') + '</span><h3>' + esc(a.label) + '</h3><p>' + esc(a.note) + '</p></div>'; }).join('');
    return ['<section class="report-section rpt-alt-section">', sectionHead('06', 'ALTERNATIVE EXPLANATIONS', '替代解释与状态影响'), '  <p class="rpt-lead">任何一次注意力测评都会受到当下状态与情境的影响。下面这些因素被固定纳入解释范围：相同的任务表现可能有很多不同原因，本次结果不能单独用来判断你有没有 ADHD 或其他疾病。</p>', '  <div class="rpt-alt-grid">' + items + '</div>', '  <div class="rpt-tip-line"><b>一句话记住：</b>本次报告描述的是“今天、在这个设备与环境下、按这些流程完成任务时的你”，而不是你全部的能力、性格或价值。</div>', '</section>'].join('');
  }
  function aiSection(rep) {
    const ai = rep.ai; if (!ai || ai.status !== 'ok' || !ai.analysis) return '';
    const a = ai.analysis;
    const patterns = a.micro_behavior_patterns.map(function (p) { return '<div class="rpt-ai-pattern"><div class="rpt-ai-pattern__top"><h4>' + esc(p.pattern) + '</h4><span class="rpt-ai-confidence">置信度：' + esc(p.confidence) + '</span></div><div class="rpt-ai-label">可观察到的数据线索</div><ul>' + bullets(p.evidence) + '</ul><div class="rpt-ai-label">替代解释 / 不确定性</div><ul>' + bullets(p.alternative_explanations) + '</ul></div>'; }).join('');
    const exps = a.practical_experiments.map(function (e) { return '<div class="rpt-experiment"><span>' + esc(e.duration) + '</span><div><b>' + esc(e.action) + '</b><p>观察：' + esc(e.observe) + '</p></div></div>'; }).join('');
    return ['<section class="report-section rpt-ai-section" id="rpt-ai-section">', sectionHead('AI', 'OPTIONAL AI INTERPRETATION', 'AI 深度解读（可选）', badge('AI 生成 · 行为模式假设 · 需核实 · 非诊断', 'watch')), '  <p class="rpt-lead">以下内容由外部大模型根据<b>脱敏汇总 JSON</b> 自动生成，仅供你与专业人员沟通时作为讨论素材。它可能不准确、不完整或带有偏见，不代表任何医生意见，也不构成诊断或用药建议。</p>', '  <div class="rpt-ai-box"><span class="rpt-ai-kicker">模型：' + esc(ai.model || 'unknown') + (ai.generatedAt ? ' · ' + fmtDateTime(ai.generatedAt) : '') + '</span><h3>行为模式假设（待核实）</h3><p>' + esc(a.summary) + '</p></div>', '  <div class="rpt-ai-pattern-grid">' + patterns + '</div>', '  <div class="rpt-ai-three"><div class="rpt-panel"><h3>跨场景假设（需核实）</h3><ul>' + listOrNone(a.cross_scenario_hypotheses, '没有生成跨场景假设') + '</ul></div><div class="rpt-panel"><h3>可能被忽略的保护因素</h3><ul>' + listOrNone(a.protective_factors, '没有补充保护因素') + '</ul></div><div class="rpt-panel"><h3>可以问医生的问题</h3><ul>' + listOrNone(a.questions_for_clinician, '没有生成问题清单') + '</ul></div></div>', '  <div class="rpt-panel"><h3>可以尝试的日常小实验（非治疗建议）</h3><div class="rpt-experiment-list">' + (exps || '<p class="is-muted">暂无</p>') + '</div></div>', '  <div class="rpt-ai-redflag"><b>非医疗安全提示：</b>' + esc(a.red_flags_not_medical) + '</div>', '  <p class="report-footnote">AI 结果可能与你或医生的判断不一致。请优先相信专业人员的面诊与你自己的真实体验，不要把 AI 文本作为诊断、用药或停止就医的依据。</p>', '</section>'].join('');
  }
  function clinicianSection(rep, record) {
    const self = rep.selfReport; const v = rep.validity;
    const validTasks = Object.keys(rep.tasks).filter(function (k) { return rep.tasks[k].validity.status === 'valid'; });
    const limited = Object.keys(rep.tasks).filter(function (k) { return rep.tasks[k].validity.status !== 'valid'; });
    const brief = validTasks.slice(0, 5).map(function (k) { const t = rep.tasks[k]; const r = (t.denominators.rows[0] || {}); const s = (t.bands && t.bands[0]) ? t.bands[0] : null; return '<li><b>' + esc(t.label) + '</b>：' + (r.label ? esc(r.label) + ' ' + r.numerator + ' / ' + r.denominator + (isNum(r.rate) ? '（' + pct(r.rate) + '）' : '') : '') + (s ? ' · ' + esc(s.label) + '：' + esc(s.band) : '') + '</li>'; }).join('');
    const flags = safeFlags(rep).filter(function (f) { return f.severity !== 'info'; }).slice(0, 5);
    return ['<section class="report-section rpt-clinician">', sectionHead('08', 'FOR YOUR CLINICIAN', '与医生沟通的一页摘要', badge('可打印 · 非诊断', 'stable')), '  <div class="rpt-clinician-top"><div><h3>这份材料想帮助你说明什么</h3><p>我完成了一次本地注意力与执行功能行为评估模拟（' + esc(Data.MODES[record.mode].label) + '，v' + rep.version + '）。这不是诊断，也不代表我“就是”或“不是”ADHD。本次数据有效性为<b>「' + esc(v.label) + '」</b>' + (rep.baseline && rep.baseline.eligible ? '，满足本模拟的探索性基线条件（非临床）。' : '，本次不可作为基线。') + '我想把这些观察带给专业人员，一起判断它们意味着什么、是否需要进一步评估。</p></div><div class="rpt-clinician-flag">SIMULATION<br><b>非临床诊断文件</b></div></div>', '  <div class="rpt-clinician-cols"><div class="rpt-clinician-block"><h4>本次数据有效性</h4><ul><li>有效性等级：<b>' + esc(v.label) + '</b>（有效 ' + ((v.counts && v.counts.valid) || 0) + ' / 部分 ' + ((v.counts && v.counts.partial) || 0) + ' / 无效 ' + ((v.counts && v.counts.invalid) || 0) + '）</li><li>基线资格：' + esc((rep.baseline && rep.baseline.label) || '不可作为基线') + '</li><li>自评关注：' + (self.selfConcern ? '核心自评维度达到比例阈值，且生活影响 ' + self.impactTotal + ' / 15' : '未同时达到核心自评阈值与影响线') + '</li><li>受限 / 无效任务：' + (limited.length ? esc(limited.map(function (k) { return rep.tasks[k].label + '（' + rep.tasks[k].validity.label + '）'; }).join('、')) : '无') + '</li>' + flags.map(function (f) { return '<li>' + esc(f.label) + '：' + esc(f.detail) + '</li>'; }).join('') + '</ul></div><div class="rpt-clinician-block"><h4>我本次可报告的原始指标（仅有效任务）</h4><ul>' + (brief || '<li>本次没有有效行为任务（或仅自评），不提供任务表现摘要。</li>') + '</ul></div></div>', '  <div class="rpt-clinician-questions"><h4>我想和医生讨论的问题</h4><ol>' + rep.clinicianQuestions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol></div>', '  <div class="rpt-clinician-foot"><p><b>给接诊专业的提醒：</b>以上全部为模拟任务与自评数据，未经临床常模验证；v3 不提供七维合成分数。请结合发育史、家庭 / 学校 / 工作等多场景信息、功能损害与鉴别诊断独立判断。不要仅凭本材料作出诊断或用药决定。</p><div class="rpt-signoff"><span>接诊医生意见 / 签名：<i></i></span><span>日期：<i></i></span></div></div>', '</section>'].join('');
  }
  function technicalSection(rep, record) {
    const t = rep.technical || {}; const env = record.environment || {};
    const blocks = [['任务与样本规则', t.taskCriteria || []], ['有效性规则（摘要）', t.validityRules || []], ['指标与分母定义', t.metricDefinitions || []]];
    return ['<section class="report-section rpt-technical">', sectionHead('09', 'TECHNICAL APPENDIX', '技术附录', '<span class="rpt-section-note">' + esc(t.rulesVersion || '') + ' · ' + esc(t.protocolVersion || '') + '</span>'), '  <p class="rpt-lead">' + esc(t.notValidated || '') + '</p>', '  <div class="rpt-tech-grid">' + blocks.map(function (b) { return '<div class="rpt-tech-block"><h3>' + esc(b[0]) + '</h3><ul>' + b[1].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '<div class="rpt-tech-block"><h3>v3 相对 v2 的变更</h3><ul>' + (t.changesFromV2 || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div>', '  <div class="rpt-tech-ai"><b>环境、版本与参数：</b>应用 v' + esc(t.version) + ' · 规则 ' + esc(t.rulesVersion) + ' · 协议 ' + esc(t.protocolVersion) + ' · 模式 ' + esc((Data.MODES[record.mode] || {}).label || record.mode) + ' · 任务顺序 ' + esc(record.taskOrderMode === 'random' ? '随机（seed ' + record.taskOrderSeed + '）' : '固定') + '：' + esc((record.taskOrder || []).join(' → ')) + '。浏览器 UA：' + esc(env.userAgent || '未记录') + ' · 语言 ' + esc(env.language || '—') + ' · 时区 ' + esc(env.timezone || '—') + ' · 屏幕 ' + esc(env.screen ? env.screen.width + '×' + env.screen.height + ' @' + env.screen.dpr : '—') + ' · 刷新率约 ' + esc(env.refreshHz === null || env.refreshHz === undefined ? '未测' : env.refreshHz + ' Hz（n=' + (env.refreshSamples || 0) + '）') + ' · 自报输入 ' + esc(labelFrom(Data.INPUT_METHODS, record.preState && record.preState.inputMethod)) + '。</div>', '  <div class="rpt-tech-ai"><b>复现：</b>同一 session（含 seed、taskOrder、原始 trials / timing / 有效性输入）在 v' + esc(t.version) + ' / ' + esc(t.rulesVersion) + ' 下可由 Metrics.buildReport 重算得到相同口径；原始 JSON 与 CSV 包含复核所需字段。AI 文本不在复算内容内。RT 以 performance.now 的 onset→response 差计算，setTimeout 仅作触发；浏览器调度、刷新率与输入设备误差见上。</div>', '  <div class="rpt-tech-ai"><b>AI 脱敏与边界：</b>' + esc(t.aiDeidentification || '') + '</div>', '  <div class="rpt-tech-ai"><b>AI 结果性质：</b>' + esc(t.aiBoundary || '') + '</div>', '  <p class="report-footnote">本地规则版本：' + esc(t.rulesVersion) + ' · 应用 v' + esc(t.version) + '。v2 归档在 legacy/v2.0.0/，v1 归档在 legacy/v1/。本报告不是医疗器械输出，也不是临床诊断文件。</p>', '</section>'].join('');
  }
  function trendsBlock(rep, record) {
    const tr = rep.trends || { attempts: [], previousCount: 0 }; const attempts = tr.attempts || []; const prior = attempts.filter(function (a) { return !a.isCurrent; });
    if (!prior.length) return '<div class="rpt-trends"><div class="panel-heading"><h3>重测趋势</h3><span>同一档案 · 同一模式 · 同一版本 · 最近 5 次</span></div><p class="rpt-chart-note">这是该档案在「' + esc((Data.MODES[record.mode] || {}).label || record.mode) + '」的首次 v3 完成记录。同一化名 + 年龄 + 相同模式（并优先同时段）再次完成后，这里会列出原始指标与状态变化。不同模式 / 不同版本不比较；趋势只是观察，不是临床变化标准。</p></div>';
    function mtxt(m) {
      const out = [];
      if (isNum(m.sartGoOmissionRate)) out.push('SART Go 漏答 ' + pct(m.sartGoOmissionRate, 1)); if (isNum(m.sartNogoFalseAlarmRate)) out.push('SART No-Go 虚报 ' + pct(m.sartNogoFalseAlarmRate, 1));
      if (isNum(m.flankerAccuracy)) out.push('Flanker 正确率 ' + pct(m.flankerAccuracy)); if (isNum(m.simpleRtMedian)) out.push('简单 RT 中位 ' + Math.round(m.simpleRtMedian) + 'ms'); if (isNum(m.workingMemoryAccuracy)) out.push('WM 正确率 ' + pct(m.workingMemoryAccuracy));
      if (isNum(m.taskSwitchCostMs)) out.push('切换代价 ' + Math.round(m.taskSwitchCostMs) + 'ms'); if (isNum(m.timeAbsRelativeError)) out.push('时间相对误差 ' + pct(m.timeAbsRelativeError, 1)); if (isNum(m.visualSearchAccuracy)) out.push('视觉搜索正确率 ' + pct(m.visualSearchAccuracy));
      return out.length ? out.join('；') : '无可用指标（无效或未测）';
    }
    const rows = attempts.map(function (a) { const st = a.state || {}; return '<tr' + (a.isCurrent ? ' class="is-current"' : '') + '><td>' + fmtDate(a.completedAt) + '<br><small>' + esc(a.timeBand || '') + (a.sameTimeBandAsCurrent ? ' · 同时段' : '') + '</small></td><td>' + esc(a.validityLabel || a.validity) + '</td><td>' + (a.baselineEligible ? '可作个人探索性基线' : '不可作基线') + '</td><td>' + (isNum(st.sleepHours) ? st.sleepHours + 'h' : '—') + ' / ' + (isNum(st.fatigue) ? Data.stateScaleLabel('pre', 'fatigue', st.fatigue) : '—') + '<br><small>' + esc(labelFrom(Data.INPUT_METHODS, st.inputMethod)) + (st.medication && st.medication !== 'none' ? ' · 服药：' + esc(labelFrom(Data.MEDICATION_OPTIONS, st.medication)) : '') + '</small></td><td>' + esc(mtxt(a.metrics || {})) + '</td></tr>'; }).join('');
    return '<div class="rpt-trends"><div class="panel-heading"><h3>重测趋势</h3><span>同一档案 + 同一模式 + 同一 v3 规则版本 · 最近 5 次 · 优先同时段</span></div><div class="rpt-trends-scroll"><table class="rpt-trends-table"><thead><tr><th>日期 / 时段</th><th>有效性</th><th>基线资格</th><th>睡眠 h / 疲劳 · 输入 / 服药</th><th>同口径原始指标</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="rpt-chart-note">' + esc(tr.note || '') + ' 当前时段：' + esc(tr.currentTimeBand || '—') + '；可作个人探索性基线的同时段历史记录：' + (tr.comparableTimeCount || 0) + ' 条。' + esc(tr.changesNote || '') + '</p></div>';
  }
  function trendsSection(rep, record) {
    return ['<section class="report-section rpt-trends-section">', sectionHead('07', 'RETEST TRENDS', '重测趋势', badge('同档案 · 同模式 · 同版本', 'stable')), '  <p class="rpt-lead">趋势只比较同一档案、同一模式、同一 v3 规则版本的记录，最近 5 次，并优先提示同时段。有效性为无效的任务不进入趋势指标；不同模式、不同版本或状态差异显著时不做直接比较。趋势是描述，不是临床变化标准。</p>', trendsBlock(rep, record), '</section>'].join('');
  }
  R.renderArticle = function (record) {
    const rep = record && record.report; if (!rep) return '<div class="rpt-empty">未找到可用的报告数据。</div>';
    const parts = [cover(record, rep), supportLetter(rep, record), overview(rep, record), tasksSection(rep, record), microSection(rep, record), selfSection(rep, record), strengthsSection(rep, record), alternativesSection(rep)];
    parts.push(trendsSection(rep, record));
    if (rep.ai && rep.ai.status === 'ok') parts.push(aiSection(rep));
    parts.push(clinicianSection(rep, record)); parts.push(technicalSection(rep, record));
    return '<article class="report-paper rpt-paper" id="report-paper">' + parts.join('') + '<footer class="rpt-footer"><span>澄明注意力与执行功能行为评估模拟系统 · v' + esc(rep.version) + ' · ' + esc(rep.rulesVersion || '') + ' · ' + esc(rep.protocolVersion || '') + '</span><span>SIMULATION · 非临床诊断 · 本地生成 · 未经临床验证 · 无七维合成分数</span></footer></article>';
  };
  R.esc = esc; R.fmtDate = fmtDate; R.badge = badge; R.windowChart = windowChart; R.trajectorySvg = trajectorySvg; R.supportLetter = supportLetter; R.supportAdvice = supportAdvice;
  V2.Report = R;
})(typeof window !== 'undefined' ? window : globalThis);
