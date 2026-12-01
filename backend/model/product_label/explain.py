"""Plain-language explanation and generic tips, from the parsed label data only.

Guarantees, enforced in code (not just in the prompt):
- The LLM only ever sees the parsed facts, wrapped in delimited data blocks.
- Every number in an LLM answer must appear in those facts; otherwise the text is
  discarded (explanation -> deterministic template).
- Tips are generated deterministically from the Nutri-Score/NOVA breakdown; no product recommendations.
"""
from __future__ import annotations

import json
import logging
import os
import re
from typing import Any, Dict, List, Optional

from model.common.llm import LLM, AIBusy, data_block, default_llm, numbers_supported, parse_json_loose

log = logging.getLogger("product_label.explain")

UNAVAILABLE_NOTE = "detailed explanation unavailable right now"
# "treat" is a medical claim, except the food sense: "a treat", "an occasional treat"
FORBIDDEN = re.compile(r"\b(recommend|instead try|buy|switch to|better brand|cure|(?<!a )(?<!occasional )treat|prevent|detox)\w*",
                       re.I)

EXPLAIN_SYSTEM = """You tell a shopper, in very simple everyday words, how good a packaged food is for their health.
Use ONLY the facts in the FACTS block. Do not add any health claim, product name or brand that is not in FACTS.
Do not recommend products. Do not give medical advice.
Write 2 or 3 SHORT sentences (under 50 words total), plain text, no lists:
1. How good it is for health, using health_verdict (e.g. "Not very healthy." or "A healthy choice.").
2. The main reasons, from main_reasons (skip this sentence if main_reasons is empty), in everyday words (e.g. "It has a lot of salt and calories.").
   No numbers, no grams, no calculations, no score points, no formulas.
3. Allergens in a few words, following allergen_status exactly: if "unknown", say allergens are unknown because the
   ingredients couldn't be read (never say there are none); "no common allergens" only when it is "none_detected".
If health_verdict is null, sentence 1 says simply that no health score can be given and why, using
score_unavailable_reason. Never say the nutrition facts are missing or unreadable when nutrition_read is true.
Mention the processing level only if nova.group is set (4 = "heavily processed").
If product_name_typed_by_shopper is set, you may call the product by that name."""


def facts_for_llm(result: Dict[str, Any]) -> Dict[str, Any]:
    """The only data the LLM may use: parsed fields only."""
    ns = result.get("nutriscore") or {}
    nova = result.get("nova") or {}
    facts = {
        "data_source": "the printed label (photo)",
        "product_name_typed_by_shopper": result.get("product_name"),
        "ingredients": result.get("ingredients"),
        "top_3_ingredients": result.get("top_3_ingredients") or nova.get("top_3_ingredients") or [],
        "hidden_sugars": result.get("hidden_sugars") or nova.get("hidden_sugars_found") or [],
        "nutrition_per_100": result.get("nutrition_per_100"),
        "nutrition_basis": result.get("nutrition_basis"),
        "allergens": {k: [{"allergen": a["label"], "because_of": a["trigger"]} for a in v]
                      for k, v in (result.get("allergens") or {}).items() if k in ("contains", "may_contain")},
        "allergen_status": _allergen_status_fact(result),
        "ingredients_read": (result.get("allergens") or {}).get("ingredients_read", bool(result.get("ingredients_text"))),
        "additives": [{"code": a.get("code"), "name": a.get("name"), "classes": a.get("classes")}
                      for a in result.get("additives") or []],
        "nutriscore": {"grade": ns.get("grade"), "points": _total_points(ns), "category": ns.get("category"),
                       "fewer_points_is_better": True,
                       "breakdown": [[b.get("component"), _round(b.get("value")), b.get("points")]
                                     for b in ns.get("breakdown") or []],
                       "biggest_minus_points": _biggest_negatives(ns)},
        "health_verdict": HEALTH_VERDICT.get(ns.get("grade")),
        "nutrition_read": bool(result.get("nutrition_per_100") or result.get("nutrition_per_serving")),
        "score_unavailable_reason": None if ns.get("grade") else _no_score_reason(result),
        "main_reasons": _plain_reasons(ns),
        "nova": {
            "group": result.get("nova_group") or nova.get("nova_group"),
            "upf_markers": result.get("upf_markers") or nova.get("upf_markers_found") or [],
        },
        "data_quality_notes": (result.get("sanity_notes") or []) + (result.get("confidence_warnings") or []),
    }
    return facts


HEALTH_VERDICT = {"A": "a healthy choice", "B": "fairly healthy", "C": "okay in moderation",
                  "D": "not very healthy; best eaten only now and then", "E": "unhealthy; best eaten rarely"}
PLAIN_NAMES = {"salt": "a lot of salt", "sugars": "a lot of sugar", "saturated_fat": "a lot of saturated fat",
               "saturates_to_lipids": "a lot of saturated fat", "energy": "a lot of calories",
               "energy_from_saturates": "a lot of saturated fat", "non_nutritive_sweeteners": "sweeteners"}


def _no_score_reason(result: Dict[str, Any]) -> str:
    """One plain sentence on why there is no health score (never claims values are missing when they were read)."""
    if not result.get("nutrition_per_100") and result.get("nutrition_per_serving"):
        return "No health score: the label gives values per serving but not the serving's weight."
    if result.get("nutrition_per_100"):
        return "No health score: too few nutrition values were read."
    return "No health score: the nutrition table wasn't read."


def _plain_reasons(ns: Dict[str, Any]) -> List[str]:
    out: List[str] = []
    for b in sorted((b for b in ns.get("breakdown") or [] if b.get("kind") == "negative" and (b.get("points") or 0) >= 3),
                    key=lambda b: -(b.get("points") or 0)):
        name = PLAIN_NAMES.get(b.get("component"), str(b.get("component", "")).replace("_", " "))
        if name not in out:
            out.append(name)
    return out[:3]


def _round(v: Any) -> Any:
    return round(v, 1) if isinstance(v, float) else v


def _total_points(ns: Dict[str, Any]) -> Any:
    return ns.get("score") if ns.get("score") is not None else ns.get("points")


def _biggest_negatives(ns: Dict[str, Any]) -> List[str]:
    top = sorted((b for b in ns.get("breakdown") or [] if b.get("kind") == "negative" and (b.get("points") or 0) > 0),
                 key=lambda b: -(b.get("points") or 0))[:2]
    return [str(b.get("component", "")).replace("_", " ") for b in top]


def _salt_from_sodium(result: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """When the label prints sodium (not salt), Nutri-Score uses salt = sodium x 2.5."""
    per100 = result.get("nutrition_per_100") or {}
    notes = (result.get("nutriscore") or {}).get("notes") or []
    if not any(str(n).startswith("salt = sodium") for n in notes) or per100.get("sodium_mg") is None:
        return None
    salt = next((b.get("value") for b in (result.get("nutriscore") or {}).get("breakdown") or []
                 if b.get("component") == "salt"), None)
    pts = next((b.get("points") for b in (result.get("nutriscore") or {}).get("breakdown") or []
                if b.get("component") == "salt"), None)
    return {"sodium_mg": per100["sodium_mg"], "multiplier": 2.5, "salt_g": _round(salt), "salt_points": pts}


ALLERGEN_STATUS_FACTS = {
    "unknown": "unknown: the ingredients list could not be read, so allergens are unknown (NOT 'none')",
    "none_detected": "none_detected: the ingredients were read and no common allergens were found",
    "found": "found: see allergens",
}
ALLERGENS_UNKNOWN_ANSWER = "Allergens unknown: the ingredients list couldn't be read. Check the pack."
NO_ALLERGEN_CLAIM = re.compile(
    r"\b(?:no|zero|without|free\s+(?:of|from))\b[^.?!]{0,40}\ballergen"
    r"|\ballergen[\s-]*free\b"
    r"|\ballergens?\b[^.?!]{0,30}\b(?:none|not\s+(?:present|found|listed|detected))\b", re.I)
ABSENCE_CLAIM = re.compile(
    r"\b(?:does\s*n[o']t|do\s*n[o']t|does\s+not|is\s+not\s+made\s+with)\s+(?:\w+\s+){0,2}(?:contain|include|have)"
    r"|\bfree\s+(?:of|from)\b|\b[a-z]+[\s-]free\b"
    r"|\bno\s+(?:\w+\s+){0,2}(?:allergens?|nuts?|milk|dairy|lactose|gluten|wheat|soy|soya|eggs?|peanuts?|sesame|fish|"
    r"shellfish|crustaceans?|mustard|sulphites?|sulfites?)\b", re.I)


def _allergen_status(result: Dict[str, Any]) -> str:
    al = result.get("allergens") or {}
    if al.get("status"):
        return al["status"]
    if al.get("contains") or al.get("may_contain"):
        return "found"
    return "none_detected" if (result.get("ingredients_text") or "").strip() else "unknown"


def _allergen_status_fact(result: Dict[str, Any]) -> str:
    return ALLERGEN_STATUS_FACTS[_allergen_status(result)]


def allergen_claim_ok(text: str, result: Dict[str, Any]) -> bool:
    status = _allergen_status(result)
    ingredients_read = (result.get("allergens") or {}).get("ingredients_read", status != "unknown")
    if status != "none_detected" and NO_ALLERGEN_CLAIM.search(text or ""):
        return False
    if not ingredients_read and ABSENCE_CLAIM.search(text or ""):
        return False
    return True


def tips_from_breakdown(nutriscore: Dict[str, Any], per100: Dict[str, Any], has_sweeteners: bool) -> List[str]:
    """Generic, deterministic tips. No product recommendations."""
    tips: List[str] = []
    unit = "100 mL" if (nutriscore or {}).get("category") == "beverage" else "100 g"
    parts = {b["component"]: b for b in (nutriscore or {}).get("breakdown") or []}
    rules = [
        ("sugars", 4, "sugars_g", "High in sugar."),
        ("saturated_fat", 4, "saturated_fat_g", "High in saturated fat."),
        ("saturates_to_lipids", 4, "saturated_fat_g", "Most of the fat is saturated fat."),
        ("salt", 5, "salt_g", "High in salt."),
        ("energy", 6, "energy_kj", "High in calories: watch the portion size."),
    ]
    if per100.get("energy_kcal") is not None:
        rules[-1] = ("energy", 6, "energy_kcal", "High in calories: watch the portion size.")
    for comp, min_points, key, text in rules:
        b = parts.get(comp)
        if b and b.get("points", 0) >= min_points:
            value = per100.get(key, b.get("value"))
            tips.append(text.format(v=f"{round(value, 1):g}" if isinstance(value, (int, float)) else value, u=unit))
    fibre = parts.get("fibre")
    if fibre and fibre.get("value") is not None and fibre.get("points") == 0 and nutriscore.get("category") != "beverage":
        tips.append(f"Low in fibre: products with more fibre per {unit} score better.")
    if has_sweeteners and nutriscore.get("category") == "beverage":
        tips.append("Contains non-nutritive sweeteners, which lower the Nutri-Score of drinks.")
    return tips


def template_explanation(result: Dict[str, Any]) -> str:
    ns = result.get("nutriscore") or {}
    nova_group = result.get("nova_group") or (result.get("nova") or {}).get("nova_group")
    parts: List[str] = []
    if ns.get("grade"):
        reasons = _plain_reasons(ns)
        verdict = HEALTH_VERDICT.get(ns["grade"], "")
        parts.append(verdict[:1].upper() + verdict[1:] + f" (Nutri-Score {ns['grade']}).")
        if reasons:
            parts.append("It has " + " and ".join(reasons) + ".")
    else:
        parts.append(_no_score_reason(result))
    if nova_group and int(nova_group) == 4:
        parts.append("It is heavily processed.")
    contains = [a["label"] for a in (result.get("allergens") or {}).get("contains", [])]
    may = [a["label"] for a in (result.get("allergens") or {}).get("may_contain", [])]
    if contains:
        parts.append("Contains: " + ", ".join(contains) + ".")
    if may:
        parts.append("May contain: " + ", ".join(may) + ".")
    status = _allergen_status(result)
    if status == "unknown":
        parts.append(ALLERGENS_UNKNOWN_ANSWER)
    elif status == "found" and not (result.get("allergens") or {}).get("ingredients_read", True):
        parts.append("Other allergens may be present (ingredients couldn't be read).")
    return " ".join(parts)


def ai_explanation_enabled() -> bool:
    """The AI writes the explanation by default (validated; template only as fallback).
    Set LABEL_EXPLAIN_AI=0 to always use the rule-based template."""
    return os.getenv("LABEL_EXPLAIN_AI", "1").strip().lower() not in ("0", "false", "no", "off")


SCORE_SYSTEM = """You rate how good a packaged food is for everyday health, for a shopper, in very simple words.
Use ONLY the facts in the FACTS block (read from the printed label). Look at everything: the nutrition values
(per serving and/or per 100 g, and % daily value when printed), the ingredients, added sugars, additives,
processing level (nova.group) and allergens. Do not invent values. Do not add any product name or brand
that is not in FACTS. Do not recommend products. Do not give medical advice.
If rule_based_nutriscore is set, your score must agree with it roughly
(A: 8-10, B: 6-9, C: 4-7, D: 2-5, E: 1-4).
Reply with ONE JSON object only:
{"score": <whole number 1-10, 10 = very good for health>,
 "reasons": [<up to 3 very short phrases, e.g. "lots of added sugar", "no fat", "low in salt">],
 "summary": "<2 or 3 SHORT sentences, under 50 words, plain words, no numbers>"}
The summary says how good it is for health and why, then allergens in a few words following allergen_status
exactly: if it starts with "unknown", say allergens are unknown because the ingredients couldn't be read
(never say there are none); say "no common allergens" only when it starts with "none_detected".
Never write numbers, grams, percentages or calculations in reasons or summary."""

AI_SCORE_VERDICT = [(9, "Very good for health"), (7, "Good for health"), (5, "Okay in moderation"),
                    (3, "Not very good for health"), (1, "Poor for health")]
GRADE_SCORE_BAND = {"A": (8, 10), "B": (6, 9), "C": (4, 7), "D": (2, 5), "E": (1, 4)}


def ai_score_verdict(score: int) -> str:
    return next(words for floor, words in AI_SCORE_VERDICT if score >= floor)


def score_facts(result: Dict[str, Any]) -> Dict[str, Any]:
    """Everything read from the label that matters for health: per serving AND per 100 g, as printed."""
    ns = result.get("nutriscore") or {}
    nova = result.get("nova") or {}
    rows = []
    for r in result.get("nutrition_rows") or []:
        vals = [f"{v.get('value')}{v.get('unit') or ''} {v.get('basis') or ''}".strip()
                for v in r.get("values") or [] if v.get("value") is not None]
        if vals or r.get("daily_value_pct") is not None:
            rows.append({"name": r.get("name"), "values": vals, "daily_value_pct": r.get("daily_value_pct")})
    return {
        "product_name_typed_by_shopper": result.get("product_name"),
        "ingredients": result.get("ingredients") or [],
        "hidden_sugars": result.get("hidden_sugars") or nova.get("hidden_sugars_found") or [],
        "nutrition_rows_as_printed": rows,
        "nutrition_per_100": result.get("nutrition_per_100") or {},
        "nutrition_per_serving": result.get("nutrition_per_serving") or {},
        "serving_size": result.get("serving_size"),
        "additives": [{"code": a.get("code"), "name": a.get("name"), "classes": a.get("classes")}
                      for a in result.get("additives") or []],
        "allergens": {k: [a["label"] for a in v]
                      for k, v in (result.get("allergens") or {}).items() if k in ("contains", "may_contain")},
        "allergen_status": _allergen_status_fact(result),
        "nova": {"group": result.get("nova_group") or nova.get("nova_group"),
                 "upf_markers": result.get("upf_markers") or nova.get("upf_markers_found") or []},
        "rule_based_nutriscore": ns.get("grade"),
    }


def _has_label_data(result: Dict[str, Any]) -> bool:
    return bool(result.get("nutrition_per_100") or result.get("nutrition_per_serving")
                or result.get("nutrition_rows") or result.get("ingredients"))


def parse_ai_score(text: str, result: Dict[str, Any], facts: str) -> Optional[Dict[str, Any]]:
    """The AI's JSON, checked in code. None when anything is off (the caller falls back to the rules)."""
    data = parse_json_loose(text)
    if not data:
        return None
    score = data.get("score")
    if isinstance(score, float) and score.is_integer():
        score = int(score)
    if isinstance(score, str) and score.strip().isdigit():
        score = int(score.strip())
    if not isinstance(score, int) or isinstance(score, bool) or not 1 <= score <= 10:
        return None
    grade = (result.get("nutriscore") or {}).get("grade")
    if grade in GRADE_SCORE_BAND:
        lo, hi = GRADE_SCORE_BAND[grade]
        if not lo <= score <= hi:
            return None
    reasons = [str(r).strip().rstrip(".") for r in data.get("reasons") or [] if isinstance(r, str) and r.strip()][:3]
    reasons = [r for r in reasons if len(r) <= 60]
    summary = str(data.get("summary") or "").strip()
    if not summary or len(summary) > 400:
        return None
    written = " ".join([summary, *reasons])
    if not numbers_supported(written, facts) or FORBIDDEN.search(written) or not allergen_claim_ok(written, result):
        return None
    return {"score": score, "out_of": 10, "verdict": ai_score_verdict(score), "reasons": reasons,
            "summary": summary}


class Explainer:
    """One AI call gives the health score (1-10) and the short summary, both checked in code.
    The rule-based template (and the rule Nutri-Score) is the fallback when the AI is off, busy or rejected."""

    def __init__(self, llm: Optional[LLM] = None, use_ai: Optional[bool] = None) -> None:
        self.use_ai = ai_explanation_enabled() if use_ai is None else use_ai
        self.llm = llm if llm is not None else (default_llm() if self.use_ai else LLM([]))

    def explain(self, result: Dict[str, Any]) -> Dict[str, Any]:
        def fallback(note: Optional[str]) -> Dict[str, Any]:
            return {"text": template_explanation(result), "source": "template", "note": note, "ai_score": None}

        if not self.use_ai or not _has_label_data(result):
            return fallback(None)
        if not self.llm.available:
            return fallback("no AI provider configured")
        facts = json.dumps(score_facts(result), ensure_ascii=False, default=str)
        try:
            reply = self.llm.complete(SCORE_SYSTEM, data_block("FACTS", facts, 9000), 500, json_mode=True)
        except AIBusy:
            return fallback(UNAVAILABLE_NOTE)
        ai = parse_ai_score(reply.get("text") or "", result, facts)
        if not ai:
            log.info("AI score rejected by the checks")
            return fallback("AI score rejected (bad score, unsupported number, recommendation or allergen claim)")
        ai["source"] = reply.get("provider") or "ai"
        ai["model"] = reply.get("model")
        return {"text": ai["summary"], "source": "llm", "note": None, "ai_score": ai}
