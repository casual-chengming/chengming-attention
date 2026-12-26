/* 澄明注意力与执行功能行为评估模拟系统 v3 · 内容、配置与随机试次计划
 * SIMULATION / 非临床诊断。v3 以测量效度与流程可靠性为先：
 * - 不生成 / 不显示七维合成指数；只呈现原始指标、分母、描述带与趋势
 * - 扩样试次、规则理解检查、练习门槛、注意力确认、任务顺序与短休息
 * - 状态污染闸门与基线资格分离
 * 所有阈值均为演示性设计，未经临床常模、信度或效度验证。
 */
(function (global) {
  'use strict';
  global.ADHDV2 = global.ADHDV2 || {};

  const VERSION = '3.0.1';
  const STORAGE = { active: 'adhd.v3.active', history: 'adhd.v3.history', settings: 'adhd.v3.settings' };
  const LEGACY_STORAGE = { active: 'adhd.cm.active.v1', history: 'adhd.cm.history.v1' };
  const V2_STORAGE = { active: 'adhd.v2.active', history: 'adhd.v2.history', settings: 'adhd.v2.settings' };
  const PROTOCOL_VERSION = 'v3-validity-3.0.1';
  const RULES_VERSION = 'local-rules-3.0.1';
  const TIMING_LIMITS = { taskActiveMs: 15 * 60 * 1000, sessionActiveMs: 120 * 60 * 1000 };

  const LEGAL = {
    short: 'SIMULATION · 健康教育与自我观察工具 · 非医疗器械 · 非临床诊断 · 不卖课卖药',
    long: '澄明注意力与执行功能自我观察工具（v3）默认在本机浏览器运行、默认不上传，仅在你明确同意启用 AI 时才会发送白名单脱敏摘要。它是健康教育与自我观察工具，不是医疗器械，不是临床心理测验，也不构成医疗诊断、治疗或用药建议。任务、自评条目、描述带、演示性阈值、替代解释和 AI 解读均未经过临床常模、信度、效度或诊断准确性验证。v3 已全面移除 v2 的七维合成指数，仅呈现带分子 / 分母的原始指标、演示性描述带与重测趋势；这些内容不能替代精神科医生、临床心理科医生或其他具备资质的专业人员所进行的临床访谈、发育史采集、鉴别诊断与标准化评估。任何结果都不应单独用于诊断、用药、入学、就业、保险、司法或其他重要决策。如你正经历明显困扰，请向专业人员求助；如有自伤或伤人风险，请立即联系当地紧急服务或精神卫生专业机构。'
  };

  const FREQ_OPTIONS = [
    { value: 0, label: '从不', hint: '没有这种情况' },
    { value: 1, label: '很少', hint: '偶尔出现' },
    { value: 2, label: '有时', hint: '大约一半时间' },
    { value: 3, label: '经常', hint: '大部分时间' },
    { value: 4, label: '总是', hint: '几乎一直如此' }
  ];
  const IMPACT_OPTIONS = [
    { value: 0, label: '几乎没有', hint: '基本没有影响' },
    { value: 1, label: '有一点', hint: '轻微影响' },
    { value: 2, label: '比较明显', hint: '中度影响' },
    { value: 3, label: '非常明显', hint: '严重影响' }
  ];
  const ONSET_OPTIONS = [
    { value: 'early', label: '是，比较明显', hint: '12 岁前已有这些表现' },
    { value: 'later', label: '不明显', hint: '12 岁前没有明显表现' },
    { value: 'unsure', label: '记不清了', hint: '不确定或没有人告诉过我' }
  ];

  const DOMAINS = [
    { key: 'attention', label: '注意力', short: '注意', core: true, tone: 'mint', description: '维持注意、跟随指令、组织任务、避免粗心与遗忘' },
    { key: 'hyperactivity', label: '多动冲动', short: '多动冲动', core: true, tone: 'amber', description: '坐不住、话多、抢答、难以等待与打断他人' },
    { key: 'inhibition', label: '抑制控制', short: '抑制控制', core: false, tone: 'amber', description: '抵住诱惑、先停一下再回应、延迟满足' },
    { key: 'organization', label: '组织 / 时间管理', short: '组织与时间', core: false, tone: 'sand', description: '规划步骤、估计时间、安排物品与截止日期' },
    { key: 'rumination', label: '情绪反刍', short: '情绪反刍', core: false, tone: 'plum', description: '反复回想、自责、思绪停不下来与情绪对专注的影响' }
  ];
  const DOMAIN_MAP = {};
  DOMAINS.forEach(function (d) { DOMAIN_MAP[d.key] = d; });

  function q(id, domain, text) { return { id: id, domain: domain, text: text, options: FREQ_OPTIONS }; }
  const QUESTIONS = [
    q('a1', 'attention', '过去 6 个月，你是否经常在做事情时漏掉细节，或者因粗心而出错？'),
    q('a2', 'attention', '看书、写作业、开会或处理工作时，你是否经常很难长时间保持注意？'),
    q('a3', 'attention', '别人直接和你说话时，你是否经常觉得自己没有真正听进去？'),
    q('a4', 'attention', '当任务需要按步骤完成时，你是否经常做到一半就停住，难以收尾？'),
    q('a5', 'attention', '安排任务或整理物品时，你是否经常觉得没有头绪、难以有条理？'),
    q('a6', 'attention', '对于需要持续动脑、花费精力的任务，你是否经常回避或拖到最后？'),
    q('a7', 'attention', '你是否经常找不到钥匙、手机、文具等日常要用的小东西？'),
    q('a8', 'attention', '周围的动静或突然冒出的念头，是否经常让你从正在做的事情上分心？'),
    q('a9', 'attention', '你是否经常忘记约会、要带的东西，或已经答应别人的事？'),
    q('b1', 'hyperactivity', '坐着的时候，你是否经常抖腿、转笔或扭动身体？'),
    q('b2', 'hyperactivity', '在需要一直坐好的场合，你是否经常离开座位？'),
    q('b3', 'hyperactivity', '你是否经常觉得身体里有股劲，很难安安静静地待着？'),
    q('b4', 'hyperactivity', '玩游戏、吃饭或其他休闲活动时，你是否也很难安安静静地进行？'),
    q('b5', 'hyperactivity', '你是否经常觉得自己像被马达驱动着一样，停不下来？'),
    q('b6', 'hyperactivity', '聊天或讨论时，你是否经常说得太多，难以停下来？'),
    q('b7', 'hyperactivity', '别人还没问完，你是否经常忍不住把答案说出来或抢先开口？'),
    q('b8', 'hyperactivity', '排队或等待轮到自己时，你是否经常觉得难以忍受？'),
    q('b9', 'hyperactivity', '你是否经常打断别人说话，或贸然介入别人正在做的事？'),
    q('c1', 'inhibition', '话到嘴边时，你是否经常脱口而出，事后才觉得不合适？'),
    q('c2', 'inhibition', '面对眼前的诱惑（如刷手机、吃零食、买东西），你是否经常很难先停一停？'),
    q('c3', 'inhibition', '明明有更重要的事，你是否经常先去做更轻松、更即时满足的事？'),
    q('c4', 'inhibition', '情绪上来时，你是否经常很难先停一下，再决定怎么回应？'),
    q('o1', 'organization', '任务一多，你是否经常不知道该先做哪一件、从哪里开始？'),
    q('o2', 'organization', '你是否经常低估一件事需要的时间，最后不得不赶工？'),
    q('o3', 'organization', '面对一个较大的任务，你是否经常很难把它拆成可执行的小步骤？'),
    q('o4', 'organization', '你是否经常拖到截止日前才集中精力，哪怕之前一直想着这件事？'),
    q('o5', 'organization', '你是否经常因为东西没有固定位置、步骤没有记下来而重复找东西或返工？'),
    q('e1', 'rumination', '别人一句无心的话或一次小失误，你是否会反复想很久？'),
    q('e2', 'rumination', '事情没做好时，你是否经常不断自责，很难把注意力转回当下？'),
    q('e3', 'rumination', '空闲下来时，你的脑子是否也经常停不下来、想很多事情？'),
    q('e4', 'rumination', '情绪波动是否经常明显影响你专注做事或开始做事的难度？')
  ];
  const QUESTION_MAP = {};
  QUESTIONS.forEach(function (item) { QUESTION_MAP[item.id] = item; });
  const QUICK_SYMPTOM_IDS = ['a2', 'a4', 'a8', 'b1', 'b8', 'c1', 'c3', 'o1', 'o2', 'e1'];

  const IMPACT_SCENARIOS = [
    { key: 'work_study', label: '工作 / 学习', hint: '任务完成、效率、开会或上课、截止日期', placeholder: '例如：周报总要拖到最后一晚；开会时容易漏掉后半段。' },
    { key: 'relationship', label: '关系', hint: '家人、朋友、伴侣或同事互动', placeholder: '例如：聊天时容易走神；情绪上来时会打断对方。' },
    { key: 'life_management', label: '生活管理', hint: '家务、安排、物品与日常事务', placeholder: '例如：总忘交水电费；出门前反复找钥匙。' },
    { key: 'finance', label: '财务 / 消费', hint: '冲动消费、账单、预算与财务计划', placeholder: '例如：心情不好时会临时下单；账单经常拖到最后一刻。' },
    { key: 'health_routine', label: '健康作息', hint: '睡眠、运动、饮食与规律复查', placeholder: '例如：晚上刷手机停不下来；运动计划常中途打断。' }
  ];

  const ECOLOGY_FIELDS = [
    { key: 'lateNights', label: '熬夜', question: '过去 7 天，有几天比平时晚 1 小时以上才睡？', hint: '比如平时 23 点睡，次日 0 点半后才睡，算 1 天。', unit: '天 / 7 天', max: 7, step: 1, quick: true },
    { key: 'doomscroll', label: '刷视频 / 社交媒体失控', question: '过去 7 天，大约有多少次本来只想刷一会儿却停不下来？', hint: '一次打开后不知不觉刷了很久，就算一次；不评判自控力。', unit: '次 / 7 天', max: 21, step: 1, quick: true },
    { key: 'callOverruns', label: '电话 / 聊天超时', question: '过去 7 天，大约有多少次只想聊几分钟，结果聊超了、耽误了后面的安排？', hint: '朋友、同事或家人的聊天 / 消息都算。', unit: '次 / 7 天', max: 21, step: 1, quick: false },
    { key: 'lostOrForgot', label: '丢东西 / 忘约定', question: '过去 7 天，大约有多少次找不到常用物品，或忘了答应的事、截止日期？', hint: '钥匙、手机、文件、约会或答应别人的小事都算。', unit: '次 / 7 天', max: 21, step: 1, quick: true },
    { key: 'procrastination', label: '任务拖延', question: '过去 7 天，大约有多少次明知要做，却一直拖到比较晚才开始？', hint: '工作任务、学习、家务、回消息等都可以算。', unit: '次 / 7 天', max: 21, step: 1, quick: true },
    { key: 'deadlineCrunch', label: '截止日卡点', question: '过去 7 天，大约有多少次直到截止前最后阶段才集中赶工？', hint: '作业、报告、工作交付或生活账务都算。', unit: '次 / 7 天', max: 14, step: 1, quick: false },
    { key: 'exerciseDays', label: '运动天数', question: '过去 7 天，有几天做了至少 20 分钟、稍微出汗的运动？', hint: '快走、跑步、骑车、游泳、球类、力量训练等都可以。', unit: '天 / 7 天', max: 7, step: 1, quick: false },
    { key: 'sleepVariabilityHours', label: '睡眠时长波动', question: '过去 7 天，最长和最短睡眠大概差几小时？', hint: '想不起来就按最接近的估计；例如平时 7 小时、某一晚 4 小时，差约 3 小时。', unit: '小时', max: 12, step: 0.5, quick: true }
  ];
  const ECOLOGY_SCALES = {
    lateNights: { values: [0, 1, 3, 5, 7], labels: ['没有', '1–2 天', '3–4 天', '5–6 天', '几乎每天'] },
    doomscroll: { values: [0, 1, 4, 7, 10], labels: ['没有', '1–2 次', '3–5 次', '6–9 次', '10 次及以上'] },
    callOverruns: { values: [0, 1, 4, 7, 10], labels: ['没有', '1–2 次', '3–5 次', '6–9 次', '10 次及以上'] },
    lostOrForgot: { values: [0, 1, 4, 7, 10], labels: ['没有', '1–2 次', '3–5 次', '6–9 次', '10 次及以上'] },
    procrastination: { values: [0, 1, 4, 7, 10], labels: ['没有', '1–2 次', '3–5 次', '6–9 次', '10 次及以上'] },
    deadlineCrunch: { values: [0, 1, 4, 7, 10], labels: ['没有', '1–2 次', '3–5 次', '6–9 次', '10 次及以上'] },
    exerciseDays: { values: [0, 1, 3, 5, 7], labels: ['0 天', '1–2 天', '3–4 天', '5–6 天', '7 天'] },
    sleepVariabilityHours: { values: [0.5, 1.5, 2.5, 3.5, 5], labels: ['基本稳定（不到 1 小时）', '1–2 小时', '2–3 小时', '3–4 小时', '超过 4 小时'] }
  };
  function ecologyScaleIndex(key, value) {
    const scale = ECOLOGY_SCALES[key]; if (!scale || value === null || value === undefined || value === '' || typeof value === 'boolean') return -1;
    const n = Number(value); if (!Number.isFinite(n)) return -1;
    if (key === 'sleepVariabilityHours') return n < 1 ? 0 : n < 2 ? 1 : n < 3 ? 2 : n < 4 ? 3 : 4;
    if (key === 'lateNights' || key === 'exerciseDays') return n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
    return n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 9 ? 3 : 4;
  }
  function ecologyLabel(key, value) {
    const scale = ECOLOGY_SCALES[key]; const i = ecologyScaleIndex(key, value);
    return scale && i >= 0 ? scale.labels[i] : '—';
  }
  const ECOLOGY_MAP = {};
  ECOLOGY_FIELDS.forEach(function (f) { ECOLOGY_MAP[f.key] = f; });

  const STRENGTH_OPTIONS = [
    { key: 'exercise', label: '运动坚持', hint: '能持续进行某种运动或身体活动' },
    { key: 'recovery', label: '危机后调整', hint: '遇到挫折后能慢慢找回节奏' },
    { key: 'creativity', label: '创意产出', hint: '常常有新的点子、作品或解法' },
    { key: 'social_org', label: '社交组织', hint: '能把朋友、活动或聚会组织起来' },
    { key: 'subject_talent', label: '特长科目 / 技能', hint: '在某个学科、手艺或兴趣上有明显优势' },
    { key: 'detail_eye', label: '善于观察细节', hint: '容易注意到别人忽略的细节或变化' },
    { key: 'helpful', label: '乐于助人', hint: '愿意支持、照顾或帮助身边的人' },
    { key: 'hands_on', label: '动手实践', hint: '喜欢动手做、边做边学' },
    { key: 'other', label: '其他优势', hint: '可以在下方备注里补充' }
  ];

  // v3：全部状态字段必须由用户明确填写；空字符串 / null 代表未填。
  const PRESTATE_DEFAULTS = { sleepHours: '', fatigue: '', stress: '', distraction: '', caffeine: '', environment: '', medication: '', inputMethod: '' };
  // 发布收口：主观状态改为五档文字卡片；内部值固定为 0 / 2 / 5 / 8 / 10，字段与阈值不变。
  const STATE_SCALE_VALUES = [0, 2, 5, 8, 10];
  const PRE_STATE_SCALES = {
    fatigue: {
      label: '现在有多累？', hint: '凭第一感觉选最接近的，不用精确打分',
      options: ['精神充足', '有点累', '明显疲劳', '很疲惫', '几乎撑不住']
    },
    stress: {
      label: '最近一周压力有多大？', hint: '凭第一感觉选最接近的，不用精确打分',
      options: ['很轻松', '有一点压力', '压力不小', '压力很大', '快扛不住了']
    },
    distraction: {
      label: '开始前此刻有多容易分心？', hint: '凭第一感觉选最接近的，不用精确打分',
      options: ['很容易专注', '偶尔走神', '有些分心', '经常分心', '几乎没法专注']
    }
  };
  const POST_STATE_SCALES = {
    effort: {
      label: '努力程度', hint: '你在任务中投入了多少努力？凭第一感觉选最接近的，不用精确打分',
      options: ['几乎没有投入', '投入较少', '一般', '比较投入', '非常投入']
    },
    motivation: {
      label: '动机 / 想做好程度', hint: '你有多想按要求把任务做好？凭第一感觉选最接近的，不用精确打分',
      options: ['完全没动力', '动力较少', '一般', '比较有动力', '非常有动力']
    },
    distraction: {
      label: '任务中的分心程度', hint: '任务过程中，你有多容易被杂念或外界打断？凭第一感觉选最接近的，不用精确打分',
      options: ['很容易专注', '偶尔走神', '有些分心', '经常分心', '几乎没法专注']
    }
  };
  function stateScaleIndex(value) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') return -1;
    const n = Number(value); if (!Number.isFinite(n)) return -1;
    let best = 0;
    for (let i = 1; i < STATE_SCALE_VALUES.length; i++) {
      if (Math.abs(n - STATE_SCALE_VALUES[i]) <= Math.abs(n - STATE_SCALE_VALUES[best])) best = i;
    }
    return best;
  }
  function stateScaleLabel(kind, key, value) {
    if (kind === 'post') { const s = POST_STATE_SCALES[key]; const i = stateScaleIndex(value); return s && i >= 0 ? s.options[i] : '—'; }
    if (kind === 'pre') { const s = PRE_STATE_SCALES[key]; const i = stateScaleIndex(value); return s && i >= 0 ? s.options[i] : '—'; }
    return '—';
  }
  const CAFFEINE_LABELS = ['没有', '1 杯', '2 杯', '3 杯及以上'];
  const ENV_OPTIONS = [
    { value: 'quiet', label: '比较安静', hint: '不容易被外界打断' },
    { value: 'some', label: '有一些干扰', hint: '偶尔有声音、消息或旁人走动' },
    { value: 'distracting', label: '经常被打断', hint: '环境嘈杂，或需要频繁回应别人' }
  ];
  const MEDICATION_OPTIONS = [
    { value: 'none', label: '未服药' },
    { value: 'stimulant', label: '按医嘱服用兴奋剂类' },
    { value: 'other', label: '服用其他药物' },
    { value: 'unknown', label: '不愿回答' }
  ];
  const INPUT_METHODS = [
    { value: 'mouse', label: '鼠标' },
    { value: 'trackpad', label: '触控板' },
    { value: 'touchscreen', label: '触摸屏（手指）' },
    { value: 'keyboard', label: '主要用键盘' },
    { value: 'other', label: '其他 / 不确定' }
  ];
  const ORDER_MODES = [
    { value: 'fixed', label: '固定标准顺序', hint: '所有同模式档案使用相同任务顺序（推荐，便于重测比较）' },
    { value: 'random', label: '随机顺序（记录 seed）', hint: '任务顺序由本次 seed 随机化并记录，便于控制练习与疲劳效应' }
  ];
  const POST_STATE_FIELDS = [
    { key: 'effort', label: '努力程度', hint: '你在任务中投入了多少努力？凭第一感觉选最接近的，不用精确打分', min: 0, max: 10 },
    { key: 'motivation', label: '动机 / 想做好程度', hint: '你有多想按要求把任务做好？凭第一感觉选最接近的，不用精确打分', min: 0, max: 10 },
    { key: 'distraction', label: '任务中的分心程度', hint: '任务过程中，你有多容易被杂念或外界打断？凭第一感觉选最接近的，不用精确打分', min: 0, max: 10 }
  ];
  const GUESSING_OPTIONS = [
    { value: 'none', label: '从未猜题' },
    { value: 'some', label: '偶尔猜题' },
    { value: 'often', label: '常常猜题' },
    { value: 'unsure', label: '说不清' }
  ];

  const TASK_META = [
    { key: 'simple_rt', index: '01', title: '简单反应时', en: 'SIMPLE REACTION', icon: 'mouse', tone: 'mint', domains: ['持续注意'], desc: '圆形变成亮橙色时，尽快点击鼠标或屏幕上的“点击”按钮。', short: '基础反应速度与稳定性。', optional: false, quick: false },
    { key: 'go_nogo', index: '02', title: 'Go / No-Go', en: 'RESPONSE INHIBITION', icon: 'target', tone: 'amber', domains: ['反应抑制', '持续注意'], desc: '看到圆形就点击；看到方形请停住。在连续判断中观察抑制与注意波动。', short: '抑制冲动与持续判断。', optional: false, quick: false },
    { key: 'sart', index: '03', title: 'SART 持续注意', en: 'SUSTAINED ATTENTION', icon: 'pulse', tone: 'mint', domains: ['持续注意', '反应抑制'], desc: '数字一个接一个出现：除了数字 3，其他数字都要点击。', short: '在重复节奏中保持警觉并偶尔停住。', optional: false, quick: true },
    { key: 'flanker', index: '04', title: 'Flanker 干扰抑制', en: 'CONFLICT CONTROL', icon: 'arrows', tone: 'amber', domains: ['干扰抑制'], desc: '判断中间箭头的方向，两侧箭头可能与你一致或相反。', short: '在干扰中抓住目标信息。', optional: false, quick: true },
    { key: 'visual_search', index: '05', title: '视觉搜索', en: 'VISUAL SEARCH', icon: 'grid', tone: 'sand', domains: ['搜索策略', '持续注意'], desc: '在蓝色干扰图形中找出橙色圆形；没有目标时选择“没有目标”。', short: '搜索效率、漏答与误报。', optional: false, quick: true },
    { key: 'time_estimation', index: '06', title: '时间估计', en: 'TIME PRODUCTION', icon: 'hourglass', tone: 'plum', domains: ['时间知觉'], desc: '不看计时器，凭感觉估计 3 秒、6 秒或 10 秒有多久。', short: '时间估计偏差与多区间波动。', optional: false, quick: true },
    { key: 'working_memory', index: '07', title: '工作记忆', en: 'ADAPTIVE DIGIT RECALL', icon: 'memory', tone: 'sand', domains: ['工作记忆'], desc: '记住依次出现的数字，再按顺序点出来；序列长度会根据你的表现自动变长或变短（3–10 个）。', short: '自适应阶梯：找到个人的工作记忆阈值。', optional: false, quick: false },
    { key: 'task_switching', index: '08', title: '任务切换', en: 'SWITCHING COST', icon: 'switch', tone: 'mint', domains: ['任务切换'], desc: '根据屏幕上方线索，在“按颜色”与“按形状”之间切换判断规则。', short: '规则切换的准确率与代价。', optional: false, quick: false },
    { key: 'delay_wait', index: '09', title: '延迟等待（可选）', en: 'WAIT & INHIBIT', icon: 'wait', tone: 'amber', domains: ['等待', '冲动控制'], desc: '先等一等，目标变成金色后再点击；可以放弃本轮。', short: '提前行动、放弃与等待。', optional: true, quick: false }
  ];
  const TASK_MAP = {};
  TASK_META.forEach(function (t) { TASK_MAP[t.key] = t; });

  const MODES = {
    quick: {
      key: 'quick', label: '探索性短版', en: 'EXPLORATORY SHORT BATTERY', time: '含准备 / 练习约 8–12 分钟', tone: 'mint',
      summary: '4 个扩样任务 + 精简自评；仅作探索性记录，不作基线，不与标准版直接比较。',
      baseline: false,
      tasks: ['sart', 'flanker', 'visual_search', 'time_estimation'],
      symptomIds: QUICK_SYMPTOM_IDS, ecologyIds: ECOLOGY_FIELDS.filter(function (f) { return f.quick; }).map(function (f) { return f.key; }),
      impactIds: IMPACT_SCENARIOS.map(function (x) { return x.key; }),
      selfReportTime: '约 2–3 分钟'
    },
    standard: {
      key: 'standard', label: '标准版', en: 'STANDARD BATTERY', time: '约 25–40 分钟 · 建议桌面端', tone: 'amber',
      summary: '9 个扩样任务（含自适应工作记忆）+ 完整自评与测试后状态；建议桌面端；满足条件时才可作个人探索性基线。',
      baseline: true,
      tasks: TASK_META.map(function (t) { return t.key; }),
      symptomIds: QUESTIONS.map(function (x) { return x.id; }), ecologyIds: ECOLOGY_FIELDS.map(function (f) { return f.key; }),
      impactIds: IMPACT_SCENARIOS.map(function (x) { return x.key; }),
      selfReportTime: '约 4–5 分钟'
    }
  };

  const SELF_REPORT_SECTIONS = [
    { key: 'symptoms', label: '近半年日常表现', icon: 'chat', hint: '按过去 6 个月的多数场合作答，没有对错。' },
    { key: 'growth', label: '成长经历与旁证', icon: 'history', hint: '12 岁以前的表现，以及来自家人或旧友的补充。' },
    { key: 'ecology', label: '过去 7 天生态日志', icon: 'calendar', hint: '填写最近一周的大致次数，用来连接日常与任务表现。' },
    { key: 'strengths', label: '优势与保护因素', icon: 'spark', hint: '报告不只展示困难，也认真记录你的资源与长处。' },
    { key: 'impact', label: '功能影响与例子', icon: 'layers', hint: '这些困扰在不同生活场景中影响有多大？可以补充一句具体例子。' },
    { key: 'poststate', label: '测试后状态', icon: 'shield', hint: '努力、动机、分心与是否猜题；完成行为任务后填写，生成报告前必填。' }
  ];

  /* ------------------------------ 任务计数与条件（v3 扩样） ----------------------------- */
  const TASK_CONFIG = {
    simple_rt: { quick: null, standard: { practice: 5, main: 40, practiceGate: 0.8 } },
    go_nogo: { quick: null, standard: { practice: 12, main: 100, nogo: 24, practiceNogo: 3, practiceGate: 0.7 } },
    sart: {
      quick: { practice: 10, main: 60, nogo: 15, practiceNogo: 2, practiceGate: 0.6 },
      standard: { practice: 10, main: 80, nogo: 20, practiceNogo: 2, practiceGate: 0.6 }
    },
    flanker: { quick: { practice: 6, main: 40, practiceGate: 0.65 }, standard: { practice: 8, main: 48, practiceGate: 0.65 } },
    visual_search: {
      quick: { practice: 2, main: 16, present: 12, absent: 4, practiceGate: 0.5 },
      standard: { practice: 2, main: 24, present: 18, absent: 6, practiceGate: 0.5 }
    },
    time_estimation: {
      quick: { practice: 2, main: 12, practiceTargets: [2000, 4000], targets: [3000, 6000, 10000, 3000, 6000, 10000, 3000, 6000, 10000, 3000, 6000, 10000], practiceGate: 0.5 },
      standard: { practice: 2, main: 15, practiceTargets: [2000, 4000], targets: [3000, 6000, 10000, 3000, 6000, 10000, 3000, 6000, 10000, 3000, 6000, 10000, 3000, 6000, 10000], practiceGate: 0.5 }
    },
    working_memory: {
      quick: null,
      standard: { practice: 2, main: 18, adaptive: { start: 3, min: 3, max: 10, stepUpAfter: 2 }, practiceGate: 0.5 }
    },
    task_switching: { quick: null, standard: { practice: 8, main: 52, warmup: 4, scored: 48, practiceGate: 0.6 } },
    delay_wait: { quick: null, standard: { practice: 1, main: 4, delays: [3000, 5000, 7000, 8500], practiceGate: 0.4 } }
  };

  const SAMPLE_RULES = {
    simple_rt: { minTrials: 30, minCorrectRt: 20 },
    go_nogo: { minTrials: 80, minGo: 60, minNogo: 20, minCorrectRt: 20 },
    sart: { minTrials: 60, minGo: 40, minNogo: 15, minCorrectRt: 20 },
    flanker: { minTrials: 40, minPerConditionCorrectRt: 8 },
    visual_search: { minTrials: 16, minPresent: 4, minAbsent: 4 },
    time_estimation: { minTrials: 12, minPerTarget: 2 },
    working_memory: { minTrials: 12 },
    task_switching: { minTrials: 40, minSwitch: 16, minRepeat: 16, minPerConditionCorrectRt: 8 },
    delay_wait: { minTrials: 3 }
  };

  /* 练习通过后的规则理解检查（每任务 2 题；必须全对后才可进入正式试次）。 */
  const TASK_QUIZ = {
    simple_rt: [
      { question: '看到圆形变成亮橙色后，应该怎么做？', options: ['马上点击或按空格', '等它变回深色再点', '停止作答'], answer: 0, explain: '圆形变成亮橙色才是目标；出现后请尽快点击或按空格。' },
      { question: '还没变成亮橙色就提前点击，会被记录成什么？', options: ['提前点击，影响数据质量', '完全不影响', '自动算作正确'], answer: 0, explain: '等待时提前点击会记入提前点击；次数过多会使本次任务数据无效。' }
    ],
    go_nogo: [
      { question: '看到圆形，应该？', options: ['点击或按空格', '停住不点'], answer: 0, explain: '圆形是 Go：出现后尽快点击。' },
      { question: '看到方形，应该？', options: ['点击或按空格', '停住不点'], answer: 1, explain: '方形是 No-Go：需要抑制点击，停住不点。' }
    ],
    sart: [
      { question: '看到数字 3 时，应该做什么？', options: ['完全停住：不按 J，也不点「点」按钮', '按 J 或点「点」按钮', '按空格键'], answer: 0, explain: '数字 3 是 No-Go：请完全停住，不按 J，也不点「点」；按空格也不是有效作答。' },
      { question: '看到其他数字（如 2、7、8）时，应该怎么做？', options: ['按 J 或点下方「点」按钮', '按空格键', '完全停住'], answer: 0, explain: '其他数字都是 Go：按 J 或点专用「点」按钮。SART 不用空格；点击舞台也不算作答。' }
    ],
    flanker: [
      { question: '你应该判断哪个箭头？', options: ['正中间的箭头', '最左边的箭头', '两边箭头的多数方向'], answer: 0, explain: '只判断正中间那个箭头的方向，两侧箭头是干扰。' },
      { question: '两侧箭头与中间方向相反时，应按什么作答？', options: ['仍按中间箭头方向', '按两侧箭头方向'], answer: 0, explain: '永远只根据中间箭头作答，不受两侧干扰。' }
    ],
    visual_search: [
      { question: '哪种图形是目标？', options: ['橙色圆形', '蓝绿色方块 / 菱形', '任何圆形'], answer: 0, explain: '目标只有橙色圆形；蓝绿色图形都是干扰项。' },
      { question: '整个网格都没有橙色圆形时，应该？', options: ['点击“没有目标”', '随便点一格', '什么都不做直到超时'], answer: 0, explain: '没有目标时请点击下方的“没有目标”按钮。' }
    ],
    time_estimation: [
      { question: '什么时候按“到了”？', options: ['凭感觉接近目标时长时', '屏幕出现提示时', '读完目标数字就立刻按'], answer: 0, explain: '没有计时器；凭感觉估计目标时长并在差不多到时按“到了”。' },
      { question: '正式测试会显示计时器或倒计时吗？', options: ['不会显示', '会显示秒表'], answer: 0, explain: '正式测试不显示计时器；只能凭自己对时间的感受。' }
    ],
    working_memory: [
      { question: '回忆时要按什么顺序点数字？', options: ['刚才出现的顺序', '从小到大的顺序', '任意顺序'], answer: 0, explain: '必须按刚才数字出现的顺序点出来。' },
      { question: '序列长度会怎么变化？', options: ['根据我的表现自动变长或变短', '始终固定 3 个数字', '始终固定 8 个数字'], answer: 0, explain: '连续答对会变长，答错或漏答会变短（3–10 个数字之间）。' }
    ],
    task_switching: [
      { question: '每个试次应该根据什么判断？', options: ['当前屏幕上方的线索', '始终按颜色判断', '始终按形状判断'], answer: 0, explain: '线索会变：有时按颜色，有时按形状；每次以屏幕上方的线索为准。' },
      { question: '如果线索是“按形状”，看到红色圆形应该选？', options: ['圆形', '方形', '红色'], answer: 0, explain: '线索“按形状”时只看形状：圆形选圆，方形选方，颜色是干扰。' }
    ],
    delay_wait: [
      { question: '什么时候点击？', options: ['等到圆形变成金色后', '一出现就马上点', '任何时候都可以'], answer: 0, explain: '先等待；圆形变成金色后再点击。' },
      { question: '金色目标出现后有多长时间可以点击？', options: ['约 1.8 秒', '只有 0.2 秒', '没有限制'], answer: 0, explain: '金色目标出现后约 1.8 秒内点击有效；提前点击会被记录。' }
    ]
  };

  function taskConfig(key, mode) { return TASK_CONFIG[key] ? TASK_CONFIG[key][mode] : null; }
  function activeTaskKeys(mode) { return (MODES[mode] || MODES.standard).tasks.slice(); }
  function taskMeta(key) { return TASK_MAP[key] || null; }

  /* --------------------------------- 随机工具 -------------------------------- */
  function mulberry32(seed) {
    let a = (Number(seed) || 0) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    const out = arr.slice();
    const rand = rng || Math.random;
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }
  function randInt(min, max, rng) { return Math.floor((rng || Math.random)() * (max - min + 1)) + min; }
  function pick(arr, rng) { return arr[Math.floor((rng || Math.random)() * arr.length)]; }
  function maxRun(seq, value) { let best = 0; let run = 0; for (let i = 0; i < seq.length; i++) { if (seq[i] === value) { run++; if (run > best) best = run; } else run = 0; } return best; }
  function kindSequence(total, nogoCount, maxNogo, maxGo, rng) {
    const base = [];
    for (let i = 0; i < total; i++) base.push(i < nogoCount ? 'nogo' : 'go');
    for (let attempt = 0; attempt < 300; attempt++) {
      const seq = shuffle(base, rng);
      if (maxRun(seq, 'nogo') <= maxNogo && maxRun(seq, 'go') <= maxGo) return seq;
    }
    const seq = [];
    const step = total / Math.max(1, nogoCount);
    for (let i = 0; i < total; i++) seq.push(Math.floor((i + 1) / step) > Math.floor(i / step) ? 'nogo' : 'go');
    return seq;
  }
  function searchLayout(setSize, present, rng) {
    const cells = shuffle(Array.from({ length: 16 }, function (_, i) { return i; }), rng);
    const selected = cells.slice(0, Math.min(16, Math.max(1, setSize)));
    let targetCell = null;
    if (present) targetCell = selected[Math.floor(rng() * selected.length)];
    const layout = Array(16).fill(null);
    selected.forEach(function (c) { layout[c] = (present && c === targetCell) ? 'target' : 'distractor'; });
    return { layout: layout, targetCell: targetCell };
  }
  function digitsSequence(span, rng) {
    const pool = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    return pool.slice(0, span);
  }
  /** v3 自适应工作记忆：由 session seed + 试次号 + 当前 span 确定性生成数字序列（断点恢复可复现）。 */
  function wmDigitsFor(seed, trialIndex, span) {
    const rng = mulberry32((Number(seed) || 0) + (Number(trialIndex) + 1) * 7919 + Number(span) * 104729);
    return digitsSequence(span, rng);
  }
  /** 任务切换 v3：warmup 个适应试次 + 计分试次严格平衡 switch / repeat（计分切换 = 计分总数的一半）。 */
  function switchPlanSequence(total, warmup, rng) {
    const other = function (c) { return c === 'color' ? 'shape' : 'color'; };
    const item = function (cue, isSwitch, isWarmup) {
      return { condition: isSwitch ? 'switch' : 'repeat', switch: isSwitch, cue: cue, color: rng() < 0.5 ? 'red' : 'blue', shape: rng() < 0.5 ? 'circle' : 'square', warmup: isWarmup };
    };
    let prevCue = rng() < 0.5 ? 'color' : 'shape';
    const out = [];
    for (let i = 0; i < warmup; i++) {
      const cue = i === 0 ? prevCue : (rng() < 0.5 ? prevCue : other(prevCue));
      out.push(item(cue, i > 0 && cue !== prevCue, true));
      prevCue = cue;
    }
    const scoredTotal = Math.max(0, total - warmup);
    const flags = [];
    const swCount = Math.floor(scoredTotal / 2);
    for (let i = 0; i < scoredTotal; i++) flags.push(i < swCount);
    shuffle(flags, rng).forEach(function (sw) {
      const cue = sw ? other(prevCue) : prevCue;
      out.push(item(cue, sw, false));
      prevCue = cue;
    });
    return out;
  }

  /** 生成某任务的正式试次计划。相同 seed 生成完全相同的内容，用于断点恢复与测试。 */
  function makePlan(taskKey, mode, seed) {
    const cfg = taskConfig(taskKey, mode);
    const rng = mulberry32(seed);
    const n = cfg ? cfg.main : 0;
    const plan = [];
    if (!cfg) return plan;
    if (taskKey === 'simple_rt') {
      for (let i = 0; i < n; i++) plan.push({ condition: 'target' });
    } else if (taskKey === 'go_nogo') {
      kindSequence(n, cfg.nogo, 2, 6, rng).forEach(function (kind) { plan.push({ condition: kind }); });
    } else if (taskKey === 'sart') {
      const kinds = kindSequence(n, cfg.nogo, 1, 5, rng);
      let prev = -1;
      kinds.forEach(function (kind) {
        let digit;
        if (kind === 'nogo') digit = 3;
        else { const pool = [1, 2, 4, 5, 6, 7, 8, 9].filter(function (d) { return d !== prev; }); digit = pick(pool, rng); }
        prev = digit;
        plan.push({ condition: kind, digit: digit });
      });
    } else if (taskKey === 'flanker') {
      const congruencies = [];
      for (let i = 0; i < n; i++) congruencies.push(i < n / 2 ? 'congruent' : 'incongruent');
      shuffle(congruencies, rng).forEach(function (congruency) {
        plan.push({ condition: congruency, congruency: congruency, direction: rng() < 0.5 ? 'left' : 'right' });
      });
    } else if (taskKey === 'visual_search') {
      const kinds = [];
      for (let i = 0; i < cfg.present; i++) kinds.push(true);
      for (let i = 0; i < cfg.absent; i++) kinds.push(false);
      const si = { present: 0, absent: 0 };
      shuffle(kinds, rng).forEach(function (present) {
        const order = present ? si.present++ : si.absent++;
        const setSize = (order % 2 === 0) ? 8 : 16;
        const lay = searchLayout(setSize, present, rng);
        plan.push({ condition: (present ? 'present_' : 'absent_') + (setSize === 8 ? 'small' : 'large'), present: present, setSize: setSize, targetCell: lay.targetCell, layout: lay.layout, seed: Math.floor(rng() * 1e9) });
      });
    } else if (taskKey === 'time_estimation') {
      shuffle(cfg.targets.slice(), rng).forEach(function (ms) { plan.push({ condition: 'target_' + (ms / 1000) + 's', targetMs: ms }); });
    } else if (taskKey === 'working_memory') {
      for (let i = 0; i < n; i++) plan.push({ condition: 'adaptive', trial: i + 1 });
    } else if (taskKey === 'task_switching') {
      switchPlanSequence(n, cfg.warmup || 0, rng).forEach(function (x) { plan.push(x); });
    } else if (taskKey === 'delay_wait') {
      shuffle(cfg.delays.slice(), rng).forEach(function (ms) { plan.push({ condition: 'wait', delayMs: ms + randInt(0, 700, rng) }); });
    }
    return plan;
  }

  /** 练习计划单独生成，不计入报告，也不要求固定顺序。 */
  function makePracticePlan(taskKey, mode, seed) {
    const cfg = taskConfig(taskKey, mode);
    const rng = mulberry32((Number(seed) || 0) + 7919);
    const plan = [];
    if (!cfg) return plan;
    const n = cfg.practice;
    if (taskKey === 'simple_rt') {
      for (let i = 0; i < n; i++) plan.push({ condition: 'target' });
    } else if (taskKey === 'go_nogo') {
      kindSequence(n, cfg.practiceNogo, 1, 4, rng).forEach(function (kind) { plan.push({ condition: kind }); });
    } else if (taskKey === 'sart') {
      kindSequence(n, cfg.practiceNogo, 1, 3, rng).forEach(function (kind, i) { plan.push({ condition: kind, digit: kind === 'nogo' ? 3 : [1, 4, 7, 2, 5, 8][i % 6] }); });
    } else if (taskKey === 'flanker') {
      for (let i = 0; i < n; i++) { const con = i % 2 === 0 ? 'congruent' : 'incongruent'; plan.push({ condition: con, congruency: con, direction: rng() < 0.5 ? 'left' : 'right' }); }
    } else if (taskKey === 'visual_search') {
      const first = searchLayout(8, true, rng), second = searchLayout(8, false, rng);
      plan.push({ condition: 'practice_present', present: true, setSize: 8, targetCell: first.targetCell, layout: first.layout, seed: 1 });
      plan.push({ condition: 'practice_absent', present: false, setSize: 8, targetCell: null, layout: second.layout, seed: 2 });
    } else if (taskKey === 'time_estimation') {
      (cfg.practiceTargets || [3000]).forEach(function (ms) { plan.push({ condition: 'practice_' + (ms / 1000) + 's', targetMs: ms }); });
    } else if (taskKey === 'working_memory') {
      plan.push({ condition: 'span_2', span: 2, digits: digitsSequence(2, rng) });
      plan.push({ condition: 'span_3', span: 3, digits: digitsSequence(3, rng) });
    } else if (taskKey === 'task_switching') {
      switchPlanSequence(n, 0, rng).forEach(function (x) { plan.push(x); });
    } else if (taskKey === 'delay_wait') {
      plan.push({ condition: 'practice', delayMs: 1800 });
    }
    return plan;
  }

  const DEID_CONSTRAINTS = [
    '你是行为数据解读助手，不是医生。不得诊断或排除 ADHD/多动症，不得说“你就是 / 不是 / 更像 ADHD”，不得使用“确诊、筛查阳性、患病概率、患者、异常、正常人”等结论性措辞。若提 ADHD，只能写“这份材料不能判断是否 ADHD”。',
    '去污名、去浪漫化：禁止“ADHD 是天赋 / 超能力 / 时尚标签 / 人人都有”等说法；禁止把困难归因为“懒 / 不自律 / 想太多 / 矫情 / 不够努力”；不空泛正能量，不保证疗效。',
    '用“你”，不用“患者”。先承接体验，再给 1–2 个模式与具体证据；每个模式必须有至少一个替代解释和不确定性，并明确不能据此下诊断。summary 约 3–5 句、180–450 字。confidence 只表示数据一致性，不是诊断概率；部分有效或无效任务不解释方向。提到疲劳、压力、分心、努力、动机时，只用文字档位，不要复述内部 0–10 编码。',
    '优势必须有用户选择或数据依据，允许为空，不编造不奉承。只给 1–3 个 5–15 分钟、7 天内可做、可随时停止的小实验；睡眠 / 疲劳差时改为休息或记录，不加任务；给 2–5 个可向医生核实的问题。',
    '只根据给定的脱敏结构化数据推理，不编造数据；证据不足时明确说明“依据有限”。v3 不提供七维 0–100 合计指数，不得构造综合分、概率或诊断分，不把描述带、阈值、有效性标签说成常模或临床切点。',
    '持续困扰影响生活时，建议咨询精神科或临床心理科；自伤 / 伤人 / 紧急危险立即提示 120 / 110 或最近急诊；中国大陆非紧急心理支持可拨打 12356，但不能替代危机干预；12–17 岁建议监护人或可信任成年人陪同。',
    '不得给出药物、剂量、购买、加量、减量、换药、停药或自行用药建议；小实验是低风险观察，不是治疗方案。',
    '只返回一个符合给定 schema 的 JSON 对象，不要 Markdown 代码块、不要额外文字。'
  ];

  function ageBand(age) {
    const n = Number(age) || 0;
    if (n < 18) return '12-17';
    if (n <= 24) return '18-24';
    if (n <= 34) return '25-34';
    if (n <= 44) return '35-44';
    if (n <= 54) return '45-54';
    if (n <= 64) return '55-64';
    return '65-75';
  }
  function normalizeName(name) { return String(name || '').trim().toLowerCase().replace(/\s+/g, ' '); }

  global.ADHDV2.Data = {
    VERSION: VERSION, PROTOCOL_VERSION: PROTOCOL_VERSION, RULES_VERSION: RULES_VERSION, STORAGE: STORAGE, LEGACY_STORAGE: LEGACY_STORAGE, V2_STORAGE: V2_STORAGE, LEGAL: LEGAL,
    FREQ_OPTIONS: FREQ_OPTIONS, IMPACT_OPTIONS: IMPACT_OPTIONS, ONSET_OPTIONS: ONSET_OPTIONS,
    DOMAINS: DOMAINS, DOMAIN_MAP: DOMAIN_MAP, QUESTIONS: QUESTIONS, QUESTION_MAP: QUESTION_MAP,
    QUICK_SYMPTOM_IDS: QUICK_SYMPTOM_IDS, IMPACT_SCENARIOS: IMPACT_SCENARIOS,
    ECOLOGY_FIELDS: ECOLOGY_FIELDS, ECOLOGY_MAP: ECOLOGY_MAP, ECOLOGY_SCALES: ECOLOGY_SCALES,
    ecologyScaleIndex: ecologyScaleIndex, ecologyLabel: ecologyLabel, TIMING_LIMITS: TIMING_LIMITS, STRENGTH_OPTIONS: STRENGTH_OPTIONS,
    PRESTATE_DEFAULTS: PRESTATE_DEFAULTS, CAFFEINE_LABELS: CAFFEINE_LABELS, ENV_OPTIONS: ENV_OPTIONS,
    STATE_SCALE_VALUES: STATE_SCALE_VALUES, PRE_STATE_SCALES: PRE_STATE_SCALES, POST_STATE_SCALES: POST_STATE_SCALES,
    stateScaleIndex: stateScaleIndex, stateScaleLabel: stateScaleLabel,
    MEDICATION_OPTIONS: MEDICATION_OPTIONS, INPUT_METHODS: INPUT_METHODS, ORDER_MODES: ORDER_MODES,
    POST_STATE_FIELDS: POST_STATE_FIELDS, GUESSING_OPTIONS: GUESSING_OPTIONS,
    TASK_META: TASK_META, TASK_MAP: TASK_MAP, MODES: MODES,
    SELF_REPORT_SECTIONS: SELF_REPORT_SECTIONS, TASK_CONFIG: TASK_CONFIG, SAMPLE_RULES: SAMPLE_RULES, TASK_QUIZ: TASK_QUIZ, DEID_CONSTRAINTS: DEID_CONSTRAINTS,
    taskConfig: taskConfig, activeTaskKeys: activeTaskKeys, taskMeta: taskMeta,
    mulberry32: mulberry32, shuffle: shuffle, randInt: randInt, pick: pick,
    makePlan: makePlan, makePracticePlan: makePracticePlan, kindSequence: kindSequence, wmDigitsFor: wmDigitsFor, switchPlanSequence: switchPlanSequence,
    ageBand: ageBand, normalizeName: normalizeName
  };
})(typeof window !== 'undefined' ? window : globalThis);
