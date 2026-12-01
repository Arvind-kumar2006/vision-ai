"""Normalize schema-less VLM/OCR extraction output into deterministic scoring inputs.

Accepts any reasonable JSON shape: dict/list/nested/string values, varied key names,
per-100/per-serving layouts, kJ/kcal, salt/sodium, etc. Missing sections are allowed.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .parser import SERVING_RE, split_ingredients

KCAL_PER_KJ = 1 / 4.184
ATWATER_TOLERANCE = 0.15

NUTRIENT_ALIASES = {
    "energy_kcal": [r"energy\s*kcal", r"\bkcal\b", r"calories?", r"energy"],
    "energy_kj": [r"energy\s*kj", r"\bkJ\b"],
    "protein_g": [r"protein"],
    "fat_g": [r"total\s*fat", r"\bfat\b", r"lipids?"],
    "saturated_fat_g": [r"saturated\s*fat", r"saturates?", r"sat\.?\s*fat"],
    "trans_fat_g": [r"trans\s*fat"],
    "carbohydrate_g": [r"total\s*carbohydrate", r"carbohydrate", r"carbs?"],
    "sugars_g": [r"total\s*sugars?", r"sugars?"],
    "added_sugars_g": [r"added\s*sugars?"],
    "fibre_g": [r"dietary\s*fib(?:re|er)", r"fib(?:re|er)"],
    "salt_g": [r"\bsalt\b"],
    "sodium_mg": [r"\bsodium\b"],
}

_BASIS_100G = re.compile(r"per\s*100\s*g|100\s*g\b|/100\s*g", re.I)
_BASIS_100ML = re.compile(r"per\s*100\s*ml|100\s*ml\b|/100\s*ml", re.I)
_BASIS_SERVING = re.compile(r"per\s*serv(?:ing|e)|serving|portion", re.I)


@dataclass
class NormalizedLabel:
    nutrition_basis: str = "unknown"
    printed_basis: str = "unknown"
    serving_size_text: Optional[str] = None
    serving_size_g_or_ml: Optional[float] = None
    serving_unit: Optional[str] = None
    per100: Dict[str, float] = field(default_factory=dict)
    per_serving: Dict[str, float] = field(default_factory=dict)
    field_sources: Dict[str, str] = field(default_factory=dict)
    nutrition_flags: Dict[str, List[str]] = field(default_factory=dict)
    ingredients_text: Optional[str] = None
    ingredients: List[str] = field(default_factory=list)
    ins_codes: List[str] = field(default_factory=list)
    allergen_text: Optional[str] = None
    confidence_warnings: List[str] = field(default_factory=list)
    raw_nutrients: Dict[str, Any] = field(default_factory=dict)
    product_name: Optional[str] = None


def _norm_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(name or "").lower()).strip()


def _parse_number(value: Any) -> Optional[Tuple[float, str]]:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value), ""
    text = str(value).strip().lower().replace(",", ".")
    m = re.search(r"(<\s*)?(-?\d+(?:\.\d+)?)\s*(kcal|kj|mg|mcg|µg|ug|g|ml)?\b", text)
    if not m:
        return None
    return float(m.group(2)), (m.group(3) or "")


def canonical_nutrient_key(raw_key: str) -> Optional[str]:
    k = _norm_key(raw_key)
    if not k:
        return None
    for canonical, aliases in NUTRIENT_ALIASES.items():
        for alias in aliases:
            if re.search(alias, k, re.I):
                if canonical == "fat_g" and any(x in k for x in ("saturated", "saturat", "trans", "sat fat", "sat. fat")):
                    continue
                if canonical == "sugars_g" and "added" in k:
                    continue
                if canonical == "carbohydrate_g" and any(x in k for x in ("sugar", "fibre", "fiber")):
                    continue
                if canonical == "energy_kcal" and "kj" in k:
                    continue
                if canonical == "energy_kj" and "kcal" in k:
                    continue
                return canonical
    return None


def _to_canonical(canonical: str, value: float, unit: str) -> Optional[Tuple[str, float]]:
    unit = (unit or "").lower()
    if canonical == "energy_kcal":
        if unit == "kj":
            return "energy_kcal", round(value * KCAL_PER_KJ, 4)
        return "energy_kcal", float(value)
    if canonical == "energy_kj":
        if unit == "kcal":
            return "energy_kj", round(value * 4.184, 4)
        return "energy_kj", float(value)
    if canonical == "sodium_mg":
        if unit in ("g",):
            return "sodium_mg", round(value * 1000.0, 4)
        if unit in ("mg", ""):
            return "sodium_mg", float(value)
    if canonical == "salt_g":
        if unit == "mg":
            return "salt_g", round(value / 1000.0, 6)
        return "salt_g", float(value)
    if unit == "mg":
        return canonical, round(value / 1000.0, 6)
    if unit in ("mcg", "µg", "ug"):
        return canonical, round(value / 1_000_000.0, 8)
    return canonical, float(value)


def extract_ins_codes(*texts: Any) -> List[str]:
    joined = "\n".join(str(t) for t in texts if t)
    codes: List[str] = []
    for m in re.finditer(r"\b(?:INS|E)\s*-?\s*(\d{3,4}[a-z]?(?:\([ivx]+\))?)\b", joined, re.I):
        raw = m.group(1).replace(" ", "").upper()
        prefix = "INS" if "ins" in m.group(0).lower() else "E"
        codes.append(f"{prefix} {raw}")
    for m in re.finditer(r"\b(?:emulsifiers?|stabili[sz]ers?|thickeners?|preservatives?|acidity regulators?|colou?rs?|antioxidants?|raising agents?|humectants?|flavou?r enhancers?)\w*\s*[\(:]([^)]+)", joined, re.I):
        for n in re.finditer(r"\b(\d{3,4}[a-z]?)\b", m.group(1), re.I):
            codes.append(f"INS {n.group(1).upper()}")
    out, seen = [], set()
    for c in codes:
        k = c.upper().replace(" ", "")
        if k and k not in seen:
            seen.add(k)
            out.append(c.upper().replace("INS", "INS").replace("E ", "E"))
    return out


def _serving_size(raw: Dict[str, Any]) -> Tuple[Optional[str], Optional[float], Optional[str]]:
    candidates = []
    for v in find_all(raw, re.compile(r"serv(?:ing|e)[\s_]?size|portion[\s_]?size|^serving$", re.I)):
        if isinstance(v, dict):
            num = v.get("value") or v.get("amount") or v.get("weight") or v.get("size")
            unit = v.get("unit") or ""
            v = v.get("text") or (f"{num} {unit}".strip() if num is not None else _as_text(v))
        if v not in (None, "", [], {}):
            candidates.append(_as_text(v) if not isinstance(v, (int, float)) else f"{v} g")
    for k in ("nutrition_basis", "basis"):
        if isinstance(raw.get(k), str):
            candidates.append(raw[k])
    for v in raw.values():
        if isinstance(v, str) and len(v) < 120 and _BASIS_SERVING.search(v):
            candidates.append(v)
    blob = " | ".join(candidates)
    m = SERVING_RE.search(blob)
    text = candidates[0].strip() if candidates else None
    if m:
        groups = [g for g in m.groups() if g]
        if groups:
            try:
                return text or m.group(0).strip(), float(groups[0].replace(",", ".")), groups[1].lower()
            except Exception:
                pass
    for c in candidates:
        m2 = re.search(r"(\d+(?:[.,]\d+)?)\s*(g|ml)\b", c, re.I)
        if m2:
            return c.strip(), float(m2.group(1).replace(",", ".")), m2.group(2).lower()
    return text, None, None


def _detect_basis(raw: Dict[str, Any], text_blob: str) -> str:
    basis = str(raw.get("nutrition_basis") or raw.get("basis") or raw.get("per") or "").lower()
    blob = basis + " " + text_blob.lower()
    if _BASIS_100ML.search(blob):
        return "per 100 mL"
    if _BASIS_100G.search(blob):
        return "per 100 g"
    if _BASIS_SERVING.search(blob):
        return "per serving"
    return "unknown"


def _flatten_nutrient_entries(obj: Any, prefix: str = "") -> List[Tuple[str, Any]]:
    out: List[Tuple[str, Any]] = []
    if obj is None:
        return out
    if isinstance(obj, dict):
        # row-like dict: {"name":..., "value":...} or {"nutrient":..., "amount":...}
        name_keys = {"name", "nutrient", "label", "key"}
        value_keys = {"value", "amount", "quantity", "per_100g", "per100g", "per_100", "per100"}
        if name_keys.intersection(obj.keys()) and value_keys.intersection(obj.keys()):
            name = next(str(obj[k]) for k in ("name", "nutrient", "label", "key") if k in obj)
            value = next(obj[k] for k in ("value", "amount", "quantity", "per_100g", "per100g", "per_100", "per100") if k in obj)
            unit = obj.get("unit") or obj.get("uom") or ""
            out.append((name, f"{value} {unit}".strip()))
            # also capture per serving/per 100 nested
            for k in ("per_100g", "per100g", "per_100ml", "per100ml", "per_serving", "serving"):
                if k in obj and k not in ("value",):
                    out.append((f"{name} {k}", obj[k]))
            return out
        for k, v in obj.items():
            kk = f"{prefix} {k}".strip()
            if isinstance(v, (dict, list)):
                out.extend(_flatten_nutrient_entries(v, kk))
            else:
                out.append((kk, v))
        return out
    if isinstance(obj, list):
        for item in obj:
            out.extend(_flatten_nutrient_entries(item, prefix))
        return out
    if prefix:
        out.append((prefix, obj))
    return out


def _collect_nutrient_candidates(raw: Dict[str, Any]) -> List[Tuple[str, Any]]:
    candidates = []
    keys = ["nutrients", "nutrition", "nutrition_facts", "nutritionFacts", "nutrition_info",
            "nutrition_information", "nutrition_per_100", "per_100g", "per100g", "per_100ml",
            "per_serving", "serving", "values"]
    for k in keys:
        if k in raw:
            candidates.extend(_flatten_nutrient_entries(raw[k], k))
    # also scan top-level for nutrient-like keys
    for k, v in raw.items():
        if canonical_nutrient_key(k):
            candidates.append((k, v))
    return candidates


def atwater_check(per100: Dict[str, float]) -> List[str]:
    kcal = per100.get("energy_kcal")
    if kcal is None and per100.get("energy_kj") is not None:
        kcal = per100["energy_kj"] * KCAL_PER_KJ
    p, c, f = per100.get("protein_g"), per100.get("carbohydrate_g"), per100.get("fat_g")
    if kcal is None or any(v is None for v in (p, c, f)):
        return []
    computed = 4 * float(p) + 4 * float(c) + 9 * float(f)
    if max(computed, float(kcal)) < 40:
        return []
    diff = abs(computed - float(kcal)) / max(float(kcal), 1.0)
    if diff > ATWATER_TOLERANCE:
        return [f"Atwater check: computed {computed:.1f} kcal vs declared {float(kcal):.1f} kcal ({diff:.0%} difference); values may be approximate."]
    return []


def normalize_vlm_output(raw: Dict[str, Any] | None) -> NormalizedLabel:
    raw = raw if isinstance(raw, dict) else {}
    out = NormalizedLabel()
    blob = json_like(raw)
    out.serving_size_text, out.serving_size_g_or_ml, out.serving_unit = _serving_size(raw)
    out.nutrition_basis = _detect_basis(raw, blob)
    out.printed_basis = out.nutrition_basis     # as printed; nutrition_basis becomes "per 100 g" after scaling

    for raw_key, raw_val in _collect_nutrient_candidates(raw):
        canonical = canonical_nutrient_key(raw_key)
        if not canonical:
            continue
        parsed = _parse_number(raw_val)
        if not parsed:
            continue
        value, unit = parsed
        mapped = _to_canonical(canonical, value, unit)
        if not mapped:
            continue
        key, val = mapped
        k_norm = _norm_key(raw_key)
        is_serving = bool(_BASIS_SERVING.search(k_norm)) or ("per_serving" in k_norm) or ("serving" in k_norm and "100" not in k_norm)
        is_per100 = bool(_BASIS_100G.search(k_norm) or _BASIS_100ML.search(k_norm) or "per 100" in k_norm or "per100" in k_norm)
        target = out.per_serving if is_serving and not is_per100 else out.per100
        if out.nutrition_basis == "per serving" and not is_per100:
            target = out.per_serving
        if key not in target:
            target[key] = round(float(val), 4)
            out.field_sources[key] = "vlm"
            out.raw_nutrients[str(raw_key)] = raw_val

    # Scale per-serving to per100 when serving size is known.
    if out.per_serving and out.serving_size_g_or_ml and out.serving_size_g_or_ml > 0:
        factor = 100.0 / out.serving_size_g_or_ml
        for k, v in out.per_serving.items():
            if k not in out.per100:
                out.per100[k] = round(float(v) * factor, 4)
                out.field_sources[k] = "vlm_scaled_from_serving"
                out.nutrition_flags.setdefault(k, []).append(
                    f"scaled from per serving ({float(v):g} per {out.serving_size_g_or_ml:g}{out.serving_unit or 'g'})")
        out.nutrition_basis = "per 100 mL" if out.serving_unit == "ml" else "per 100 g"

    if out.per100 and out.nutrition_basis == "unknown":
        out.nutrition_basis = "per 100 g"

    # Ingredients / allergens / codes / name: found under any key name, at any depth (schema-less).
    ing = find_value(raw, _ING_KEY)
    if isinstance(ing, list):
        ing = ", ".join(_ingredient_item(x) for x in ing if x)
    if isinstance(ing, dict):
        ing = ing.get("text") or ing.get("value") or ", ".join(_ingredient_item(v) for v in ing.values() if v)
    if isinstance(ing, str) and ing.strip():
        out.ingredients_text = re.sub(r"\s+", " ", ing).strip()
        out.ingredients = split_ingredients(out.ingredients_text)

    parts: List[str] = []
    for rx, prefix in ((_MAY_KEY, "May contain: "), (_ALLERGEN_KEY, "Contains: ")):
        v = find_value(raw, rx, skip=_ING_KEY if rx is _ALLERGEN_KEY else None)
        text = _as_text(v)
        if text:
            parts.append(text if re.search(r"contain|traces?", text, re.I) else prefix + text)
    if parts:
        out.allergen_text = " ".join(dict.fromkeys(parts))

    codes = [_as_text(v) for v in find_all(raw, _CODE_KEY)]
    out.ins_codes = extract_ins_codes(*codes, out.ingredients_text, out.allergen_text)

    name = find_value(raw, _NAME_KEY)
    if isinstance(name, str) and name.strip():
        out.product_name = name.strip()[:120]

    out.confidence_warnings = atwater_check(out.per100)
    return out


_ING_KEY = re.compile(r"ingredi|zutaten|ingrédients|ingredientes|composition", re.I)
_ALLERGEN_KEY = re.compile(r"allerg|^contains$|contains_?statement", re.I)
_MAY_KEY = re.compile(r"may_?contain|traces|cross_?contam", re.I)
_CODE_KEY = re.compile(r"ins_?codes?|e_?numbers?|additives?|^ins$", re.I)
_NAME_KEY = re.compile(r"^(?:product_?name|name|product|title)$", re.I)


def find_all(obj: Any, rx: re.Pattern, skip: Optional[re.Pattern] = None) -> List[Any]:
    """Values of every key matching rx, depth first (keys under _meta are ignored)."""
    out: List[Any] = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            ks = str(k)
            if ks == "_meta" or (skip and skip.search(ks)):
                continue
            if rx.search(ks):
                out.append(v)
            else:
                out.extend(find_all(v, rx, skip))
    elif isinstance(obj, list):
        for item in obj:
            out.extend(find_all(item, rx, skip))
    return out


def find_value(obj: Any, rx: re.Pattern, skip: Optional[re.Pattern] = None) -> Any:
    for v in find_all(obj, rx, skip):
        if v not in (None, "", [], {}):
            return v
    return None


def _as_text(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, str):
        return v.strip()
    if isinstance(v, list):
        return ", ".join(t for t in (_as_text(x) for x in v) if t)
    if isinstance(v, dict):
        return ", ".join(f"{k}: {t}" if not str(k).isdigit() else t for k, t in ((k, _as_text(x)) for k, x in v.items()) if t)
    return str(v)


def _ingredient_item(x: Any) -> str:
    """'Wheat flour', {"name": "Cocoa", "percent": "12%"}, {"name": "Emulsifier", "sub": ["322"]}."""
    if isinstance(x, dict):
        name = next((str(x[k]) for k in x if re.match(r"name|ingredient|item|text", str(k), re.I) and x[k]), "")
        rest = [_as_text(v) for k, v in x.items() if not re.match(r"name|ingredient|item|text", str(k), re.I)]
        rest = [r for r in rest if r]
        return f"{name} ({', '.join(rest)})" if name and rest else name or ", ".join(rest)
    return _as_text(x)


def json_like(raw: Dict[str, Any]) -> str:
    try:
        import json
        return json.dumps(raw, ensure_ascii=False)
    except Exception:
        return str(raw)
