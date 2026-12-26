#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""澄明注意力与执行功能自我观察工具 v3 · 本地服务器 + 可选 AI 代理

仅监听 127.0.0.1。默认不发起外部网络请求；只有 /api/ai/analyze 被浏览器在用户明确同意后调用时，
才会用环境变量 / .env 或单次请求中提供的 Key 访问用户选择的大模型接口。
服务端从不保存或记录 API Key，不记录请求正文。
"""
from __future__ import annotations

import argparse
import functools
import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
DEFAULT_PORT = 8765
APP_MARKER = "澄明注意力"
VERSION = "3.0.1"


def load_dotenv() -> None:
    """零依赖 .env 加载：只补充尚未存在的环境变量；.env 不随包分发。"""
    path = ROOT / ".env"
    if not path.is_file():
        return
    try:
        for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            if line.startswith("export "):
                line = line[7:].strip()
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except Exception:
        pass


def ai_env() -> dict:
    key = os.environ.get("ADHD_LLM_API_KEY") or os.environ.get("DEEPSEEK_API_KEY") or os.environ.get("OPENAI_API_KEY") or ""
    base = os.environ.get("ADHD_LLM_BASE_URL") or ""
    model = os.environ.get("ADHD_LLM_MODEL") or ""
    if not base:
        base = "https://api.deepseek.com/v1" if (os.environ.get("DEEPSEEK_API_KEY") and not os.environ.get("ADHD_LLM_API_KEY") and not os.environ.get("OPENAI_API_KEY")) else "https://api.openai.com/v1"
    if not model:
        model = "deepseek-chat" if "deepseek" in base.lower() else "gpt-4o-mini"
    provider = "deepseek" if "deepseek" in base.lower() else ("openai" if "openai" in base.lower() else "openai-compatible")
    return {"key": key, "baseUrl": base, "model": model, "provider": provider}


def public_ai_config() -> dict:
    e = ai_env()
    return {"configured": bool(e["key"]), "baseUrl": e["baseUrl"], "model": e["model"], "provider": e["provider"], "keySource": "env" if e["key"] else "none"}


SYSTEM_PROMPT = """你是“澄明注意力与执行功能自我观察工具”的可选 AI 解读助手，不是医生，也不进行诊断。你读到的是一份脱敏汇总数据；请用温和、清楚、尊重用户自主权的中文帮助用户理解“这次数据可能提示什么、不能说明什么、下一步可以怎样选择”。

硬性规则（必须全部遵守；所有字段都适用）：
1. 【不诊断】不得诊断或排除 ADHD/多动症，不得说“你就是 / 不是 / 更像 ADHD”，不得使用“确诊、筛查阳性、患病概率、患者、异常、正常人”等结论性措辞。若提到 ADHD，只能写“这份材料不能判断是否 ADHD”。不得把自评、任务表现、描述带或有效性标签等同于疾病、能力缺陷或人格评价。用“你”，不用“患者”。
2. 【去污名、去浪漫化】禁止“ADHD 是天赋 / 超能力 / 时尚标签 / 潮流标签 / 人人都有的小毛病”等说法；禁止把困难归因为“懒 / 不自律 / 想太多 / 矫情 / 不够努力 / 没意志力”。不空泛正能量，不保证疗效或改善，不把任何小实验包装成治疗、诊断或药物建议。
3. 【语气结构】先承接用户的体验，再给出 1–2 个可观察模式和具体证据；每个模式至少写一个替代解释和不确定性；明确说明不能据此下诊断；最后给用户可以自己选择的小步或求助提醒。summary 约 3–5 句、180–450 字，像在对一个人说话，不要像判分报告。
4. 【证据与不一致】只引用汇总中真实存在的数据，不编造缺失数字。自评与任务不一致时，只描述差异和替代解释（不同测量看不同侧面、状态、努力、情境），不得暗示“装病 / 没病 / 很严重”。confidence 只表示数据一致性，不是诊断概率；“高”要克制。部分有效或无效任务不解释其方向或能力含义；不要用 0–100 总分或雷达框架。状态表达：不要复述内部 0–10 编码；提到疲劳、压力、分心、努力、动机时使用文字档位（疲劳：精神充足 / 有点累 / 明显疲劳 / 很疲惫 / 几乎撑不住；压力：很轻松 / 有一点压力 / 压力不小 / 压力很大 / 快扛不住了；分心：很容易专注 / 偶尔走神 / 有些分心 / 经常分心 / 几乎没法专注；努力：几乎没有投入 / 投入较少 / 一般 / 比较投入 / 非常投入；动机：完全没动力 / 动力较少 / 一般 / 比较有动力 / 非常有动力）。
5. 【优势与实验】优势必须来自用户自己的选择或数据依据，允许为空，不编造不奉承。给 1–3 个 5–15 分钟、7 天内可做、可随时停止的小实验；如果摘要显示睡眠差或高度疲劳，改成休息、记录或降低负担，不要再加任务。给 2–5 个可带去问医生 / 临床心理专业人员的问题。
6. 【安全】若困扰持续并影响工作、学习、关系或生活，建议咨询精神科或临床心理科；若有自伤、伤人风险或紧急危险，明确提示立即拨打 120 / 110 或前往最近急诊；中国大陆非紧急心理支持可拨打 12356，并说明不能替代危机干预；12–17 岁建议让监护人或可信任的成年人陪同。不要给出药物、剂量、停药、加量、减量、购买或自行用药建议，不要推荐具体药物或保健品。
7. 【数据边界】任务、自评条目、阈值、描述带、有效性规则均为未经验证的演示性规则，不是临床常模、百分位或诊断切点。v3 不提供七维 0–100 合计指数；不得自行构造综合分、概率或诊断分。你看到的是脱敏汇总，不包含原始试次、自由文本或可识别身份信息；不要假装看过未提供的内容。不要使用“测试结果证明 / 说明你就是”等句式；只说“这份材料不能判断是否 ADHD”。
8. 只返回一个 JSON 对象，必须严格符合以下 schema（不得有额外字段，不要 Markdown 代码块或任何解释文字）：
{
  "summary": "string",
  "micro_behavior_patterns": [{"pattern":"string","evidence":["string"],"confidence":"低|中|高","alternative_explanations":["string"]}],
  "cross_scenario_hypotheses": ["string"],
  "protective_factors": ["string"],
  "questions_for_clinician": ["string"],
  "practical_experiments": [{"action":"string","observe":"string","duration":"7天"}],
  "red_flags_not_medical": "string"
}
"""

FORBIDDEN_PAYLOAD_KEYS = {
    "name", "profile", "profileKey", "id", "createdAt", "completedAt", "updatedAt", "generatedAt", "exportedAt",
    "collateralNote", "strengthNotes", "example", "examples", "samples", "trajectories", "plan", "trials",
    "apiKey", "rawTrials", "seed", "freeText", "notes"
}


def _walk_payload_keys(obj) -> list[str]:
    found = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_PAYLOAD_KEYS:
                found.append(k)
            found.extend(_walk_payload_keys(v))
    elif isinstance(obj, list):
        for v in obj:
            found.extend(_walk_payload_keys(v))
    return found


def _strip_text(value, limit=600):
    return value if not isinstance(value, str) or len(value) <= limit else value[:limit]


def sanitize_payload(payload):
    """白名单重建 + 敏感字段扫描。返回 (clean_payload, error)。"""
    if not isinstance(payload, dict):
        return None, "payload 必须是对象"
    if len(json.dumps(payload, ensure_ascii=False).encode("utf-8")) > int(os.environ.get("ADHD_AI_MAX_PAYLOAD_BYTES", "96000")):
        return None, "payload 超出大小限制"
    forbidden = sorted(set(_walk_payload_keys(payload)))
    if forbidden:
        return None, "payload 包含未脱敏字段：" + ", ".join(forbidden)
    allowed = ["schemaVersion", "mode", "ageBand", "validity", "tasks", "microSummary", "selfReport", "ecology", "strengths", "preState", "timing"]
    missing = [k for k in allowed if k not in payload]
    if missing:
        return None, "payload 缺少字段：" + ", ".join(missing)
    clean = {k: payload[k] for k in allowed}
    if clean.get("schemaVersion") != VERSION:
        return None, "schemaVersion 不匹配"
    if clean.get("mode") not in ("quick", "standard"):
        return None, "mode 不合法"
    if not isinstance(clean.get("tasks"), dict) or not clean.get("tasks"):
        return None, "tasks 不合法"
    if not isinstance(clean.get("strengths"), list):
        return None, "strengths 不合法"
    clean["constraints"] = [
        "你是行为数据解读助手，不是医生。不得诊断或排除 ADHD/多动症，不得说“你就是 / 不是 / 更像 ADHD”，不得使用“确诊、筛查阳性、患病概率、患者、异常、正常人”等结论性措辞。若提 ADHD，只能写“这份材料不能判断是否 ADHD”。",
        "去污名、去浪漫化：禁止“ADHD 是天赋 / 超能力 / 时尚标签 / 人人都有”等说法；禁止把困难归因为“懒 / 不自律 / 想太多 / 矫情 / 不够努力”；不空泛正能量，不保证疗效。",
        "用“你”，不用“患者”。先承接体验，再给 1–2 个模式与具体证据；每个模式必须有至少一个替代解释和不确定性，并明确不能据此下诊断。summary 约 3–5 句、180–450 字。confidence 只表示数据一致性，不是诊断概率；部分有效或无效任务不解释方向。提到疲劳、压力、分心、努力、动机时，只用文字档位，不要复述内部 0–10 编码。",
        "优势必须有用户选择或数据依据，允许为空，不编造不奉承。只给 1–3 个 5–15 分钟、7 天内可做、可随时停止的小实验；睡眠 / 疲劳差时改为休息或记录，不加任务；给 2–5 个可向医生核实的问题。",
        "只根据给定的脱敏结构化数据推理，不编造数据；证据不足时明确说明“依据有限”。v3 不提供七维 0–100 合计指数，不得构造综合分、概率或诊断分，不把描述带、阈值、有效性标签说成常模或临床切点。",
        "持续困扰影响生活时，建议咨询精神科或临床心理科；自伤 / 伤人 / 紧急危险立即提示 120 / 110 或最近急诊；中国大陆非紧急心理支持可拨打 12356，但不能替代危机干预；12–17 岁建议监护人或可信任成年人陪同。",
        "不得给出药物、剂量、购买、加量、减量、换药、停药或自行用药建议；小实验是低风险观察，不是治疗方案。",
        "只返回一个符合给定 schema 的 JSON 对象，不要 Markdown 代码块、不要额外文字。",
    ]
    # 限制字符串长度，任何意外长文本都截断（正常脱敏载荷不含自由文本）
    def shorten(v):
        if isinstance(v, dict):
            return {k: shorten(x) for k, x in v.items()}
        if isinstance(v, list):
            return [shorten(x) for x in v]
        return _strip_text(v)
    return shorten(clean), None


def _validate_str_list(value, name, min_items=0, max_items=15, max_len=600):
    if not isinstance(value, list) or not (min_items <= len(value) <= max_items):
        raise ValueError(f"{name} 必须是长度 {min_items}–{max_items} 的数组")
    for x in value:
        if not isinstance(x, str) or not x.strip() or len(x) > max_len:
            raise ValueError(f"{name} 的元素必须是非空字符串（≤{max_len} 字）")
    return [x.strip() for x in value]


def validate_ai_analysis(data) -> dict:
    if not isinstance(data, dict):
        raise ValueError("AI 返回不是 JSON 对象")
    expected = {"summary", "micro_behavior_patterns", "cross_scenario_hypotheses", "protective_factors", "questions_for_clinician", "practical_experiments", "red_flags_not_medical"}
    keys = set(data.keys())
    if keys != expected:
        extra = sorted(keys - expected)
        missing = sorted(expected - keys)
        raise ValueError("AI JSON 字段不符合 schema" + ("；额外字段: " + ",".join(extra) if extra else "") + ("；缺失字段: " + ",".join(missing) if missing else ""))
    summary = data.get("summary")
    if not isinstance(summary, str) or not (180 <= len(summary) <= 450):
        raise ValueError("summary 必须是约 180–450 字（3–5 句）的字符串")
    if not (3 <= len([x for x in re.split(r"[。！？!?]+", summary) if x.strip()]) <= 5):
        raise ValueError("summary 需要约 3–5 句")
    patterns = data.get("micro_behavior_patterns")
    if not isinstance(patterns, list) or not (1 <= len(patterns) <= 2):
        raise ValueError("micro_behavior_patterns 需要 1–2 项")
    clean_patterns = []
    for p in patterns:
        if not isinstance(p, dict) or set(p.keys()) != {"pattern", "evidence", "confidence", "alternative_explanations"}:
            raise ValueError("micro_behavior_patterns 的每一项必须且只能包含 pattern/evidence/confidence/alternative_explanations")
        if not isinstance(p["pattern"], str) or not (2 <= len(p["pattern"]) <= 400):
            raise ValueError("pattern 不合法")
        if p["confidence"] not in ("低", "中", "高"):
            raise ValueError("confidence 只能是 低/中/高")
        ev = p["evidence"]
        if not isinstance(ev, list) or not (1 <= len(ev) <= 8) or any(not isinstance(x, str) or not x.strip() or len(x) > 400 for x in ev):
            raise ValueError("evidence 必须包含 1–8 条非空证据")
        alt = p["alternative_explanations"]
        if not isinstance(alt, list) or not (1 <= len(alt) <= 8) or any(not isinstance(x, str) or not x.strip() or len(x) > 300 for x in alt):
            raise ValueError("alternative_explanations 必须包含 1–8 条非空解释")
        clean_patterns.append({"pattern": p["pattern"].strip(), "evidence": [x.strip() for x in ev], "confidence": p["confidence"], "alternative_explanations": [x.strip() for x in alt]})
    exps = data.get("practical_experiments")
    if not isinstance(exps, list) or not (1 <= len(exps) <= 3):
        raise ValueError("practical_experiments 需要 1–3 项")
    clean_exps = []
    for e in exps:
        if not isinstance(e, dict) or set(e.keys()) != {"action", "observe", "duration"}:
            raise ValueError("practical_experiments 的每一项必须且只能包含 action/observe/duration")
        if any(not isinstance(e[k], str) or not e[k].strip() or len(e[k]) > 500 for k in ("action", "observe")) or not isinstance(e["duration"], str) or not (1 <= len(e["duration"]) <= 40):
            raise ValueError("practical_experiments 字段不合法")
        clean_exps.append({"action": e["action"].strip(), "observe": e["observe"].strip(), "duration": e["duration"].strip()})
    red = data.get("red_flags_not_medical")
    if not isinstance(red, str) or len(red) > 1500:
        raise ValueError("red_flags_not_medical 不合法")
    out = {
        "summary": summary.strip(), "micro_behavior_patterns": clean_patterns,
        "cross_scenario_hypotheses": _validate_str_list(data.get("cross_scenario_hypotheses"), "cross_scenario_hypotheses", 0, 12, 500),
        "protective_factors": _validate_str_list(data.get("protective_factors"), "protective_factors", 0, 12, 400),
        "questions_for_clinician": _validate_str_list(data.get("questions_for_clinician"), "questions_for_clinician", 2, 5, 500),
        "practical_experiments": clean_exps,
        "red_flags_not_medical": red.strip() or "本内容不是医疗建议；如持续困扰，请咨询当地专业人员。"
    }
    return out


DIAG_TERMS = re.compile(r"ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍", re.I)
NEGATIONS = re.compile(r"不是|并非|不等于|不等同|不能|无法|未必|不代表|不能说明|并不|没有|未必是|并不是|不能据此|不能用于|非诊断|不等于是")
ASSERTIONS = re.compile(r"就是|确诊|诊断为|患有|得了|可以确定|肯定是|必然是|说明你|表明你")
# 新增守卫：排除诊断 / 暗示诊断 / 浪漫化 / 人人都有 / 懒惰归因 / 空泛正能量 / 保证疗效。
DIAG_EXCLUSION = re.compile(r"(?:没有|没患|不是|并非|排除|未患|不存在|不具有|没得|无)\s*(?:患|有|得)?\s*(?:ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍)", re.I)
DIAG_LIKELY = re.compile(r"(?:更像|更似|比较像|像是|倾向于|偏向|典型|符合|可能是|也许是|疑似|差不多是|属于|患有|得了|有一点|有点|有些)\s*(?:的)?\s*(?:ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍)|(?:ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍)[^。；;！!？?\n]{0,10}(?:倾向|特征|典型|表现|概率|风险|筛查阳性|可能|可疑)", re.I)
DIAG_UNIVERSAL = re.compile(r"(?:每个人|人人|所有人|大家|谁都会|谁都有)[^。；;！!？?\n]{0,12}(?:都会|都有|都有点|多少都有|都会有|多多少少)[^。；;！!？?\n]{0,8}(?:ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍)", re.I)
DIAG_UNCERTAIN = re.compile(r"(?:不能排除|不排除|不能完全排除|无法排除)[^。；;！!？?\n]{0,8}(?:ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍)", re.I)
ROMANTIC = re.compile(r"(?:ADHD|多动症|注意力缺陷多动障碍|注意缺陷多动障碍)[^。；;！!？?\n]{0,12}(?:天赋|超能力|时尚标签|潮流标签|时尚单品|天赋异禀|上天的礼物|特别的礼物|与众不同的礼物)", re.I)
ROMANTIC_NEGATED = re.compile(r"(?:不是|并非|不等于|不是所谓|不能把|不该把|不要把|别把|拒绝|反对)[^。；;！!？?\n]{0,12}(?:天赋|超能力|时尚标签|潮流标签|时尚单品|天赋异禀|上天的礼物|特别的礼物|与众不同的礼物)", re.I)
LAZY = re.compile(r"(?:懒|懒惰|不自律|不够努力|不够自律|想太多|矫情|找借口|缺乏意志力|故意拖延)", re.I)
LAZY_NEGATED = re.compile(r"(?:不是|并非|不应|不能|不代表|不等于|别|不要|拒绝|反对)[^。；;！!？?\n]{0,14}(?:懒|懒惰|不自律|不够努力|不够自律|想太多|矫情|找借口|缺乏意志力|故意拖延|归因|归咎|归罪)", re.I)
VACUOUS_POSITIVE = re.compile(r"(?:一切都会(?:好起来|过去的?)|你一定能(?:行|成功|做到)|只要努力就一定能|相信自己就一定能|你是最棒的|你值得所有美好|没有什么是做不到的|加油.{0,4}(?:一切都会|你一定|你能行)|保持乐观就(?:能|可以)|想开点就好了)")
GUARANTEE = re.compile(r"(?:保证|承诺|一定能|必定)[^。；;！!？?\n]{0,12}(?:改善|有效|变好|恢复|治愈|缓解)|(?:能治好|能治愈|根治|治愈率|有效率)|\d+\s*%\s*(?:治愈|改善|有效)")
CONCLUSION_TERMS = re.compile(r"确诊|筛查阳性|患病概率|患者|异常|正常人", re.I)
DRUG_TERMS = re.compile(r"专注达|择思达|哌甲酯|托莫西汀|兴奋剂|阿托莫西汀|安非他明|右旋安非他明|利他林|药物|吃药|用药|剂量|\d+\s*(?:mg|毫克|片)", re.I)
DRUG_ADVICE = re.compile(r"(建议|可以|应该|需要|考虑|不妨|试试|推荐|最好|务必|记得).{0,18}(服用|服药|吃药|使用|加量|减量|换用|购买).{0,24}(专注达|择思达|哌甲酯|托莫西汀|兴奋剂|药物|吃药|用药|mg|毫克|片)|(服用|口服|加量|减量|换用|吃).{0,16}(专注达|择思达|哌甲酯|托莫西汀|兴奋剂|\d+\s*(?:mg|毫克)|[一二三四五六七八九十半]+片)", re.I)


def policy_guard(analysis: dict) -> None:
    """拦截诊断 / 排除诊断、暗示诊断、浪漫化、懒惰归因、空泛正能量与保证疗效 / 用药建议。

    在句子层面运行并保留“这份材料不能判断是否 ADHD”“ADHD 不是天赋”这类边界句。
    命中即拒绝，由前端回退本地报告。
    """
    texts = [analysis.get("summary", ""), analysis.get("red_flags_not_medical", "")]
    texts += analysis.get("cross_scenario_hypotheses", []) + analysis.get("protective_factors", []) + analysis.get("questions_for_clinician", [])
    for p in analysis.get("micro_behavior_patterns", []):
        texts += [p.get("pattern", "")] + p.get("evidence", []) + p.get("alternative_explanations", [])
    for e in analysis.get("practical_experiments", []):
        texts += [e.get("action", ""), e.get("observe", ""), e.get("duration", "")]
    full = "\n".join(texts)
    for sentence in re.split(r"[。；;！!？?\n]+", full):
        if not sentence.strip():
            continue
        if DIAG_TERMS.search(sentence) and ASSERTIONS.search(sentence) and not NEGATIONS.search(sentence):
            raise ValueError("AI 输出包含肯定性诊断 / 排除诊断表述，已被策略检查拦截")
        if DIAG_EXCLUSION.search(sentence):
            raise ValueError("AI 输出包含排除诊断表述，已被策略检查拦截")
        if DIAG_LIKELY.search(sentence) or DIAG_UNCERTAIN.search(sentence):
            raise ValueError("AI 输出包含暗示诊断表述，已被策略检查拦截")
        if DIAG_UNIVERSAL.search(sentence):
            raise ValueError("AI 输出包含“人人都有 ADHD”式浪漫化 / 泛化表述，已被策略检查拦截")
        if ROMANTIC.search(sentence) and not ROMANTIC_NEGATED.search(sentence):
            raise ValueError("AI 输出包含 ADHD 浪漫化 / 天赋化表述，已被策略检查拦截")
        if LAZY.search(sentence) and not LAZY_NEGATED.search(sentence):
            raise ValueError("AI 输出包含懒惰 / 不自律归因，已被策略检查拦截")
        if VACUOUS_POSITIVE.search(sentence):
            raise ValueError("AI 输出包含空泛正能量，已被策略检查拦截")
        if GUARANTEE.search(sentence) and not re.search(r"不|勿|不是|不能|未必|无法|不要", sentence):
            raise ValueError("AI 输出包含保证疗效 / 改善的表述，已被策略检查拦截")
        if CONCLUSION_TERMS.search(sentence) and not NEGATIONS.search(sentence):
            raise ValueError("AI 输出包含结论性诊断措辞（确诊 / 患者 / 异常 等），已被策略检查拦截")
        if DRUG_ADVICE.search(sentence) and not re.search(r"不要|不得|不应|切勿|避免|禁止|勿|不可以|不能", sentence):
            raise ValueError("AI 输出包含用药或剂量建议，已被策略检查拦截")


class UpstreamError(Exception):
    def __init__(self, code, message, http_status=502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status


def _base_chat_url(base_url: str) -> str:
    b = (base_url or "").strip().rstrip("/")
    if not b:
        raise UpstreamError("invalid_base_url", "未配置 Base URL", 400)
    parsed = urllib.parse.urlparse(b)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise UpstreamError("invalid_base_url", "Base URL 必须是 http:// 或 https:// 开头的有效地址", 400)
    if b.endswith("/chat/completions"):
        return b
    return b + "/chat/completions"


def call_upstream(base_url: str, model: str, api_key: str, payload: dict, timeout: float) -> tuple[dict, dict]:
    url = _base_chat_url(base_url)
    if not model:
        raise UpstreamError("invalid_model", "未配置模型名称", 400)
    # 若目标是公网地址而没有 Key，则报错；本机 OpenAI-compatible 服务可不带 Key。
    host = (urllib.parse.urlparse(url).hostname or "").lower()
    if not api_key and host not in ("127.0.0.1", "localhost", "::1"):
        raise UpstreamError("missing_api_key", "未配置 API Key。请在报告页填写临时 Key，或在服务端设置 ADHD_LLM_API_KEY。", 400)
    user_content = "以下是脱敏的结构化评估汇总。请严格按 system 中的 JSON schema 返回，不要输出任何额外文字。\n" + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    body_base = {"model": model, "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_content}], "temperature": 0.2, "max_tokens": 2400, "stream": False}
    # Outbound HTTP header values must stay ASCII; use the romanized product name.
    headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "Chengming v3 Attention Self-Observation/3.0.1 (local)"}
    if api_key:
        headers["Authorization"] = "Bearer " + api_key
    started = time.time()

    def do_request(use_rf: bool):
        body = dict(body_base)
        if use_rf:
            body["response_format"] = {"type": "json_object"}
        req = urllib.request.Request(url, data=json.dumps(body, ensure_ascii=False).encode("utf-8"), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read(4 * 1024 * 1024)
            return json.loads(raw.decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = e.read(6000).decode("utf-8", errors="replace")
            except Exception:
                pass
            raise UpstreamError("upstream_http_" + str(e.code), "上游模型接口返回 HTTP " + str(e.code) + "：" + detail[:500], 502)
        except (socket.timeout, TimeoutError):
            raise UpstreamError("upstream_timeout", "上游模型接口超时", 504)
        except urllib.error.URLError as e:
            raise UpstreamError("upstream_unreachable", "无法连接上游模型接口：" + str(getattr(e, "reason", e))[:300], 502)
        except json.JSONDecodeError:
            raise UpstreamError("upstream_invalid_json", "上游模型接口返回了无法解析的内容", 502)

    try:
        data = do_request(True)
    except UpstreamError as e:
        # 有些 OpenAI-compatible 接口不支持 response_format，只在该错误提到它时重试一次。
        if e.code == "upstream_http_400" and ("response_format" in e.message.lower() or "json_object" in e.message.lower()):
            data = do_request(False)
        else:
            raise
    try:
        content = data["choices"][0]["message"]["content"]
    except Exception:
        raise UpstreamError("upstream_bad_shape", "上游模型返回格式不符合 OpenAI-compatible 规范", 502)
    if isinstance(content, list):
        content = "".join([p.get("text", "") for p in content if isinstance(p, dict)])
    if not isinstance(content, str) or not content.strip():
        raise UpstreamError("empty_ai_content", "上游模型没有返回内容", 502)
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text.strip())
    try:
        parsed = json.loads(text)
    except Exception:
        start_i, end_i = text.find("{"), text.rfind("}")
        if start_i >= 0 and end_i > start_i:
            try:
                parsed = json.loads(text[start_i:end_i + 1])
            except Exception:
                raise UpstreamError("ai_invalid_json", "AI 返回的内容不是有效 JSON，已自动回退本地报告", 502)
        else:
            raise UpstreamError("ai_invalid_json", "AI 返回的内容不是有效 JSON，已自动回退本地报告", 502)
    try:
        analysis = validate_ai_analysis(parsed)
        policy_guard(analysis)
    except ValueError as e:
        msg = str(e)
        code = "ai_policy_violation" if ("拦截" in msg) else "ai_schema_invalid"
        raise UpstreamError(code, msg + "，已自动回退本地报告", 422)
    meta = {"model": data.get("model") or model, "provider": "openai-compatible", "durationMs": int((time.time() - started) * 1000)}
    return analysis, meta


class AssessmentServer(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address) -> None:
        if sys.exc_info()[0] in (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            return
        super().handle_error(request, client_address)


class AssessmentHandler(SimpleHTTPRequestHandler):
    """静态文件处理器 + 本地 AI 代理。禁止缓存，便于更新后立即生效。"""

    def guess_type(self, path):  # noqa: D401
        content_type = super().guess_type(path)
        if content_type in ("text/html", "text/css", "text/javascript", "application/javascript", "application/json", "image/svg+xml"):
            return content_type + "; charset=utf-8"
        return content_type

    def end_headers(self) -> None:  # noqa: D401
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        try:
            if len(args) >= 2 and str(args[1]).startswith(("4", "5")):
                sys.stderr.write("[HTTP %s] %s\n" % (args[1], str(format % args)[:500]))
        except Exception:
            pass

    def _send_json(self, status: int, data: dict) -> None:
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass

    def do_GET(self):  # noqa: N802
        path = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        if path == "/api/ai/config":
            self._send_json(200, public_ai_config())
            return
        # 静态服务不允许读取任何以点开头的文件 / 目录（.env、.env.example、.git 等）。
        if any(part.startswith(".") for part in path.split("/") if part):
            self.send_error(404, "Not Found")
            return
        super().do_GET()

    def do_POST(self):  # noqa: N802
        if urllib.parse.urlparse(self.path).path != "/api/ai/analyze":
            self._send_json(404, {"ok": False, "error": {"code": "not_found", "message": "未找到接口", "fallbackLocal": True}})
            return
        max_bytes = int(os.environ.get("ADHD_AI_MAX_REQUEST_BYTES", "140000"))
        try:
            length = int(self.headers.get("Content-Length") or "0")
            if length <= 0 or length > max_bytes:
                self._send_json(413, {"ok": False, "error": {"code": "request_too_large", "message": "请求为空或过大", "fallbackLocal": True}})
                return
            raw = self.rfile.read(length)
            try:
                req = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send_json(400, {"ok": False, "error": {"code": "invalid_json", "message": "请求不是有效 JSON", "fallbackLocal": True}})
                return
            if not isinstance(req, dict):
                raise ValueError("请求必须是 JSON 对象")
            payload, err = sanitize_payload(req.get("payload"))
            if err:
                self._send_json(400, {"ok": False, "error": {"code": "payload_rejected", "message": err + "。为保护隐私，请求未被发送。", "fallbackLocal": True}})
                return
            env = ai_env()
            api_key = str(req.get("apiKey") or "").strip() or env["key"]
            base_url = str(req.get("baseUrl") or "").strip() or env["baseUrl"]
            model = str(req.get("model") or "").strip() or env["model"]
            timeout = max(5.0, min(120.0, float(os.environ.get("ADHD_AI_TIMEOUT_SECONDS", "45"))))
            try:
                analysis, meta = call_upstream(base_url, model, api_key, payload, timeout)
            except UpstreamError as e:
                self._send_json(e.http_status, {"ok": False, "error": {"code": e.code, "message": e.message, "fallbackLocal": True}})
                return
            self._send_json(200, {"ok": True, "analysis": analysis, "meta": meta, "fallbackUsed": False})
        except Exception as exc:  # 不把请求内容或密钥写进日志
            self._send_json(500, {"ok": False, "error": {"code": "internal_error", "message": "本地 AI 代理内部错误：" + type(exc).__name__, "fallbackLocal": True}})


def make_server(port: int, attempts: int = 30) -> ThreadingHTTPServer:
    handler = functools.partial(AssessmentHandler, directory=str(ROOT))
    last_error: Exception | None = None
    for candidate in range(port, port + attempts):
        try:
            return AssessmentServer((HOST, candidate), handler)
        except OSError as exc:
            last_error = exc
            continue
    raise OSError("在端口 %s–%s 范围内没有可用端口：%s" % (port, port + attempts - 1, last_error))


def existing_app_url(port: int) -> str | None:
    url = "http://%s:%s/" % (HOST, port)
    try:
        with urllib.request.urlopen(url, timeout=0.8) as response:
            if response.status != 200:
                return None
            body = response.read(4096).decode("utf-8", errors="ignore")
            if APP_MARKER in body and "assets/js/app.js" in body:
                return url
    except Exception:
        pass
    return None


def find_app_browser():
    if os.name != "nt":
        return None
    candidates = []
    for env_name, relative in [
        ("PROGRAMFILES(X86)", r"Microsoft\Edge\Application\msedge.exe"), ("PROGRAMFILES", r"Microsoft\Edge\Application\msedge.exe"),
        ("LOCALAPPDATA", r"Microsoft\Edge\Application\msedge.exe"), ("PROGRAMFILES", r"Google\Chrome\Application\chrome.exe"),
        ("PROGRAMFILES(X86)", r"Google\Chrome\Application\chrome.exe"), ("LOCALAPPDATA", r"Google\Chrome\Application\chrome.exe"),
    ]:
        base = os.environ.get(env_name)
        if not base:
            continue
        candidate = Path(base) / relative
        if candidate.is_file():
            candidates.append(candidate)
    if not candidates:
        return None
    executable = candidates[0]
    return executable, ("edge" if "msedge" in executable.name.lower() else "chrome")


def open_browser(url: str) -> bool:
    """优先用 Edge / Chrome 独立应用窗口打开（专用配置）；失败再回退默认浏览器。"""
    found = find_app_browser()
    if found:
        executable, browser = found
        local_app_data = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        profile_dir = Path(local_app_data) / "ChengmingAttention" / ("EdgeProfile" if browser == "edge" else "ChromeProfile")
        try:
            profile_dir.mkdir(parents=True, exist_ok=True)
            args = [str(executable), "--app=" + url, "--user-data-dir=" + str(profile_dir), "--no-first-run", "--no-default-browser-check", "--disable-sync", "--start-maximized", "--disable-features=msEdgeFirstRunExperience,msEdgeSidebarV2,msEdgeDiscover,msEdgeReadAloud"]
            subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return True
        except Exception:
            pass
    try:
        if webbrowser.open(url, new=2):
            return True
    except Exception:
        pass
    try:
        if os.name == "nt":
            os.startfile(url)  # type: ignore[attr-defined]
            return True
    except Exception:
        pass
    return False


def main() -> int:
    load_dotenv()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    parser = argparse.ArgumentParser(description="澄明注意力与执行功能自我观察工具 v3 · 本地服务器")
    parser.add_argument("--port", type=int, default=int(os.environ.get("ADHD_PORT") or DEFAULT_PORT), help="起始端口（默认 8765 或环境变量 ADHD_PORT）")
    parser.add_argument("--no-browser", action="store_true", help="启动后不自动打开浏览器")
    args = parser.parse_args()

    existing = existing_app_url(args.port)
    if existing:
        print()
        print("  澄明注意力测评已经在运行：%s" % existing)
        if not args.no_browser:
            print("  如果页面尚未打开，下面会自动为它打开一个独立窗口。")
            print()
            sys.stdout.flush()
            open_browser(existing)
        else:
            print()
            sys.stdout.flush()
        return 0

    server = make_server(args.port)
    url = "http://%s:%s/" % (HOST, server.server_address[1])
    cfg = public_ai_config()
    print()
    print("  澄明注意力与执行功能自我观察工具 v%s" % VERSION)
    print("  ------------------------------------------------")
    print("  测评地址：%s" % url)
    print("  默认本地、默认不上传；仅在你明确同意启用 AI 时才会发送白名单脱敏摘要；AI 解读默认关闭。")
    print("  本地 AI 代理：%s" % ("已配置（Key 来自环境变量/.env，不显示）" if cfg["configured"] else "未配置 Key（仍可使用本地报告，或在报告页临时填写）"))
    print("  请保持本窗口开启；按 Ctrl+C 或关闭窗口即可停止。")
    print()
    sys.stdout.flush()
    if not args.no_browser:
        threading.Timer(0.45, lambda: open_browser(url)).start()
    try:
        server.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        print("\n  已停止测评服务。")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
