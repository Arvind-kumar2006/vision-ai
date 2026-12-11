"""Dosage normalization and dosage validation (PDF: "Dosage Normalization", "Dosage validation"). Rules only.

Input: the text written for one medicine (its line plus the schedule / duration lines under it).
Output: a structured dose that maps 1:1 onto a FHIR R4 Dosage:

    "Tab Dolo 650 1-0-1 x 5 days after food"
      -> {"dose": "1 tablet", "frequency_per_day": 2, "slots": "1-0-1", "when": ["after food"],
          "duration_days": 5, "as_needed": False, "text": "1 tablet, twice a day (morning and night),
          after food, for 5 days"}

Validation (``validate``) never changes what was written; it adds plain-language checks for the reviewer:
the written strength is not a product of that medicine, an unusually high number of doses a day, a daily
amount above the usual adult maximum for a few common generics (data/medical/dose_limits.json), no schedule.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from .extract import slot_code

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DOSE_LIMITS = BACKEND_ROOT / "data" / "medical" / "dose_limits.json"

# Latin / Indian prescription abbreviations -> times per day
FREQ_WORDS = [
    (r"\b(?:q\.?i\.?d|qds|four\s+times\s+(?:a\s+)?daily|4\s*times\s+a\s+day)\b", 4, None),
    (r"\b(?:t\.?d\.?s|t\.?i\.?d|thrice\s+(?:a\s+)?daily|three\s+times\s+(?:a\s+)?day|3\s*times\s+a\s+day)\b", 3, None),
    (r"\b(?:b\.?d|b\.?i\.?d|twice\s+(?:a\s+)?daily|twice\s+a\s+day|2\s*times\s+a\s+day)\b", 2, None),
    (r"\b(?:o\.?d|once\s+(?:a\s+)?daily|once\s+a\s+day|daily|q\.?d)\b", 1, None),
    (r"\b(?:h\.?s|at\s+bed\s*time|bedtime|at\s+night)\b", 1, "at bedtime"),
    (r"\b(?:stat)\b", None, "once, immediately"),
    (r"\bweekly|once\s+a\s+week\b", None, "once a week"),
]
AS_NEEDED = re.compile(r"\b(?:s\.?o\.?s|p\.?r\.?n|as\s+(?:and\s+when\s+)?(?:needed|required)|if\s+needed)\b", re.I)
WHEN = [
    (re.compile(r"\b(?:a\.?c\.?|before\s+(?:food|meals?|breakfast|lunch|dinner)|empty\s+stomach|b\.?b\.?f)\b", re.I),
     "before food", "AC"),
    (re.compile(r"\b(?:p\.?c\.?|after\s+(?:food|meals?|breakfast|lunch|dinner)|a\.?f)\b", re.I), "after food", "PC"),
    (re.compile(r"\b(?:with\s+(?:food|meals?|milk))\b", re.I), "with food", "C"),
]
DURATION = re.compile(r"(?:x|for|×|\*)?\s*(\d{1,3})\s*(d|days?|dys|w|wks?|weeks?|m|mths?|months?)\b", re.I)
UNIT_DAYS = {"d": 1, "w": 7, "m": 30}
DOSE_QTY = re.compile(r"\b(\d+(?:\.\d+)?|½|half|one|two)\s*(tabs?|tablets?|caps?|capsules?|ml|tsp|drops?|puffs?|sachets?)\b",
                      re.I)
QTY_WORDS = {"½": "0.5", "half": "0.5", "one": "1", "two": "2"}
FORM_UNIT = {"tablet": "tablet", "capsule": "capsule", "syrup": "ml", "drop": "drop", "injection": "dose",
             "cream": "application", "ointment": "application", "gel": "application", "inhaler": "puff"}
SLOT_NAMES = ["morning", "afternoon", "night"]
PLAIN_GRID = re.compile(r"(?<![\d/.])([0-9½])\s*[-–—]\s*([0-9½])\s*[-–—]\s*([0-9½])(?![\d/.])")
UNIT_NAMES = {"tab": "tablet", "tablet": "tablet", "cap": "capsule", "capsule": "capsule", "ml": "ml", "tsp": "teaspoon",
              "drop": "drop", "puff": "puff", "sachet": "sachet"}
# "1x1x1" / "1×0×1": a grid written with x between the slots (x is a separator here, not "skip")
X_GRID = re.compile(r"(?<![\d/.])([0-9½])\s*[x×]\s*([0-9½])\s*[x×]\s*([0-9½])(?![\d/.])", re.I)
TIMES = {1: "once a day", 2: "twice a day", 3: "three times a day", 4: "four times a day"}


def _form_kind(form: Optional[str], text: str) -> Optional[str]:
    blob = f"{form or ''} {text}".lower()
    for word, kind in (("tab", "tablet"), ("cap", "capsule"), ("syr", "syrup"), ("syp", "syrup"), ("drop", "drop"),
                       ("inj", "injection"), ("cream", "cream"), ("oint", "ointment"), ("gel", "gel"),
                       ("inhal", "inhaler"), ("puff", "inhaler")):
        if re.search(r"\b" + word, blob):
            return kind
    return None


def normalize(text: str, form: Optional[str] = None) -> Dict[str, Any]:
    """Structured dose from what was written. Fields that were not written stay None."""
    t = re.sub(r"\s+", " ", text or "").strip()
    out: Dict[str, Any] = {"dose": None, "frequency_per_day": None, "slots": None, "when": [], "when_codes": [],
                           "duration_days": None, "duration_text": None, "as_needed": False, "special": None,
                           "route": None, "text": None, "written": t or None}
    kind = _form_kind(form, t)
    out["form"] = kind
    out["route"] = {"injection": "injection", "cream": "on the skin", "ointment": "on the skin", "gel": "on the skin",
                    "drop": None, "inhaler": "inhaled"}.get(kind or "", "by mouth" if kind else None)

    plain = PLAIN_GRID.search(t)
    xg = None if plain else X_GRID.search(t)
    xd = None
    if xg and re.match(r"\s*(?:d|days?|dys|w|wks?|weeks?)\b", t[xg.end():], re.I):
        xd, xg = xg, None   # "1x3x3 days": 1 dose, 3 times a day, for 3 days
    if xg and not plain and any(g != "0" for g in xg.groups()):
        plain = xg
    slots = "-".join(plain.groups()) if plain and any(g != "0" for g in plain.groups()) else slot_code(t)
    if slots:
        vals = [float(v) if re.fullmatch(r"\d+(?:\.\d+)?", v) else (0.5 if v in ("½",) else 0) for v in slots.split("-")]
        out["slots"] = slots
        out["frequency_per_day"] = sum(1 for v in vals if v > 0)
        per = {v for v in vals if v > 0}
        if len(per) == 1 and not out["dose"]:
            q = per.pop()
            out["_slot_qty"] = q
    else:
        for pattern, n, special in FREQ_WORDS:
            if re.search(pattern, t, re.I):
                out["frequency_per_day"] = n if n else out["frequency_per_day"]
                out["special"] = special
                break
    if xd and not out["frequency_per_day"] and xd.group(2).isdigit() and 1 <= int(xd.group(2)) <= 4:
        out["frequency_per_day"] = int(xd.group(2))
        if xd.group(1).isdigit() and 0 < int(xd.group(1)) <= 4:
            out["_slot_qty"] = float(xd.group(1))
    if AS_NEEDED.search(t):
        out["as_needed"] = True
    for rx, label, code in WHEN:
        if rx.search(t) and label not in out["when"]:
            out["when"].append(label)
            out["when_codes"].append(code)

    dm = None
    for m in DURATION.finditer(t):
        unit = m.group(2).lower()[0]
        # "650 m" is not a duration; a duration needs x/for or a full unit word
        if unit == "m" and not re.search(r"(?:x|for|×)\s*\d|months?|mths?", m.group(0), re.I):
            continue
        if re.search(r"\d\s*(?:mg|mcg|ml|g)\b", t[m.start():m.end() + 3], re.I):
            continue
        dm = m
    if dm:
        n, unit = int(dm.group(1)), dm.group(2).lower()[0]
        out["duration_days"] = n * UNIT_DAYS[unit]
        out["duration_text"] = f"{n} {({'d': 'day', 'w': 'week', 'm': 'month'})[unit]}{'s' if n != 1 else ''}"

    q = next((m for m in DOSE_QTY.finditer(t) if _plausible_qty(m)), None)
    if q:
        qty = QTY_WORDS.get(q.group(1).lower(), q.group(1))
        unit = q.group(2).lower().rstrip("s")
        out["dose"] = f"{qty} {UNIT_NAMES.get(unit, unit)}"
    elif out.get("_slot_qty") and kind:
        qty = out["_slot_qty"]
        unit = FORM_UNIT.get(kind, "dose")
        out["dose"] = f"{qty:g} {unit}" if unit != "ml" else None
    out.pop("_slot_qty", None)
    out["text"] = plain_text(out)
    return out


MAX_QTY = {"tablet": 4, "capsule": 4, "ml": 30, "teaspoon": 4, "drop": 10, "puff": 4, "sachet": 2}


def _plausible_qty(m) -> bool:
    """'1 tab', '5 ml' are doses; '31 Tab' (the end of a date before "Tab Zocalm") is not."""
    raw = QTY_WORDS.get(m.group(1).lower(), m.group(1))
    unit = UNIT_NAMES.get(m.group(2).lower().rstrip("s"), m.group(2).lower().rstrip("s"))
    try:
        return 0 < float(raw) <= MAX_QTY.get(unit, 10)
    except ValueError:
        return False


def plain_text(d: Dict[str, Any]) -> Optional[str]:
    parts: List[str] = []
    if d.get("dose"):
        parts.append(d["dose"])
    if d.get("frequency_per_day"):
        freq = TIMES.get(d["frequency_per_day"], f"{d['frequency_per_day']} times a day")
        if d.get("slots"):
            names = [SLOT_NAMES[i] for i, v in enumerate(d["slots"].split("-")) if v not in ("0",)]
            if 0 < len(names) < 3 or d["frequency_per_day"] == 3:
                freq += f" ({' and '.join(names) if len(names) <= 2 else ', '.join(names)})"
        parts.append(freq)
    if d.get("special"):
        parts.append(d["special"])
    if d.get("as_needed"):
        parts.append("only when needed")
    parts.extend(d.get("when") or [])
    if d.get("duration_text"):
        parts.append(f"for {d['duration_text']}")
    return ", ".join(parts) if parts else None


@lru_cache(maxsize=1)
def dose_limits() -> Dict[str, Any]:
    if DOSE_LIMITS.exists():
        return json.loads(DOSE_LIMITS.read_text(encoding="utf-8"))
    return {"limits": {}}


def _mg(strength: str) -> Optional[float]:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(mg|mcg|g)\b", strength or "", re.I)
    if not m:
        return None
    v, unit = float(m.group(1)), m.group(2).lower()
    return v * 1000 if unit == "g" else v / 1000 if unit == "mcg" else v


def ingredients_mg(composition: Optional[str]) -> List[tuple]:
    """'Paracetamol (650mg) + Caffeine (50mg)' -> [('paracetamol', 650.0), ('caffeine', 50.0)]."""
    out = []
    for name, amount in re.findall(r"([A-Za-z][A-Za-z \-]+?)\s*\(([^)]*)\)", composition or ""):
        mg = _mg(amount)
        if mg is not None:
            out.append((name.strip().lower(), mg))
    return out


def validate(med: Dict[str, Any], dose: Dict[str, Any]) -> List[Dict[str, str]]:
    """Plain-language checks for the reviewer: [{"level": "warning" | "info", "text"}]."""
    checks: List[Dict[str, str]] = []
    name = med.get("suggested_name") or med.get("name") or "This medicine"
    num = re.search(r"\d+(?:\.\d+)?", med.get("strength") or "")
    in_product = bool(num and re.search(r"(?<![\d.])" + re.escape(num.group(0)) + r"\s*(?:mg|mcg|g|ml|iu)",
                                        med.get("composition") or "", re.I))
    if med.get("written_strength_in_brand") is False and med.get("strength") and not in_product:
        checks.append({"level": "warning",
                       "text": f"{med['strength']} is not a strength {name} is sold in. Check the prescription."})
    if not dose.get("frequency_per_day") and not dose.get("as_needed") and not dose.get("special"):
        checks.append({"level": "info", "text": "How often to take it isn't written or couldn't be read."})
    if (dose.get("frequency_per_day") or 0) > 4:
        checks.append({"level": "warning", "text": f"{dose['frequency_per_day']} doses a day is unusual. Check it."})
    composition = med.get("composition") or ((med.get("db_info") or {}).get("composition")
                                             if isinstance(med.get("db_info"), dict) else None)
    per_day = dose.get("frequency_per_day")
    qty = re.match(r"(\d+(?:\.\d+)?)", dose.get("dose") or "")
    units = float(qty.group(1)) if qty and (dose.get("dose") or "").split()[-1] in ("tablet", "capsule") else 1.0
    if per_day and composition:
        for ing, mg in ingredients_mg(composition):
            limit = dose_limits()["limits"].get(ing)
            if limit and mg * units * per_day > limit["max_mg_per_day"]:
                checks.append({"level": "warning",
                               "text": (f"{ing.title()}: {mg * units * per_day:g} mg a day is above the usual adult "
                                        f"maximum of {limit['max_mg_per_day']:g} mg ({limit['source']}). "
                                        "Check with the doctor or pharmacist.")})
    return checks


def fhir_dosage(dose: Dict[str, Any]) -> Dict[str, Any]:
    """FHIR R4 Dosage for one medicine."""
    out: Dict[str, Any] = {"text": dose.get("text") or dose.get("written") or ""}
    timing: Dict[str, Any] = {}
    rep: Dict[str, Any] = {}
    if dose.get("frequency_per_day"):
        rep.update(frequency=dose["frequency_per_day"], period=1, periodUnit="d")
    if dose.get("duration_days"):
        rep["boundsDuration"] = {"value": dose["duration_days"], "unit": "days", "system": "http://unitsofmeasure.org",
                                 "code": "d"}
    if dose.get("when_codes"):
        rep["when"] = dose["when_codes"]
    if rep:
        timing["repeat"] = rep
    if timing:
        out["timing"] = timing
    if dose.get("as_needed"):
        out["asNeededBoolean"] = True
    if dose.get("route"):
        out["route"] = {"text": dose["route"]}
    q = re.match(r"(\d+(?:\.\d+)?)\s+(\w+)", dose.get("dose") or "")
    if q:
        out["doseAndRate"] = [{"doseQuantity": {"value": float(q.group(1)), "unit": q.group(2)}}]
    return out
