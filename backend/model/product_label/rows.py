"""Schema-less nutrition rows: every row printed on the label, as printed.

Nothing here depends on a fixed list of nutrients. A row is any name followed by one or more
amounts ("Vit.D 0mcg 0%", "Fett/lipides 7,2 g 2,1 g", "Includes 0g Added Sugars 0%"). Each row
keeps the printed name, the printed values with their column (per 100 g / per 100 mL / per
serving), the %DV, and the value per 100 g/mL when it can be worked out.

The canonical keys the scorer needs (fat_g, sodium_mg, ...) are attached as an optional
``key`` so the scorer and the table always agree, but a row without a key is still shown.

Two sources feed the same row shape:
- ``rows_from_text``: OCR transcript lines.
- ``rows_from_json``: whatever JSON the vision model returned (any nesting, any key names).
"""
from __future__ import annotations

import re
from typing import Any, Dict, Iterable, List, Optional, Tuple

from .parser import (BASIS_STRIP, INGREDIENT_LINE, REFERENCE_RE, _num, _nutrient_for, detect_bases,
                     find_serving_size, join_split_energy)

UNITS = r"kcal|kj|mg|mcg|µg|μg|ug|g|ml|iu|%"
TOKEN_RE = re.compile(r"(<\s*)?(\d+(?:[.,]\d+)?)\s*(" + UNITS + r")(?![a-zA-Z])", re.I)
# OCR reads "0mcg" as "Omcg" / "O mg": a lone O right before a unit is a zero.
_O_ZERO = re.compile(r"(?<![A-Za-z])[Oo](?=\s*(?:mcg|mg|g|kcal|kj|%)(?![a-zA-Z]))")
_NOT_A_ROW = re.compile(r"serv(?:ing|e)s?\b|\bsize\b|container|net\s*(?:wt|weight|qty|quantity|content)|"
                        r"amount\s*per|daily\s*value|calorie\s*diet|\bper\s*(?:pack|portion)\b|mrp|price|"
                        r"batch|lot\b|best\s*before|use\s*by|\bexp", re.I)
_INCLUDES_PREFIX = re.compile(r"^(?:includes?|incl\.?|including)\s+(?:<?\s*\d+(?:[.,]\d+)?\s*[a-zµ]*\s+)?", re.I)
_INCLUDES = re.compile(r"^(?:includes?|incl\.?|including)$", re.I)
_ROW_NAME_MAX_WORDS = 6
BASIS_LABEL = {"per_100g": "per 100 g", "per_100ml": "per 100 mL", "per_serving": "per serving", "unknown": "as printed"}

# canonical scorer key for a parser nutrient + unit
_ENERGY_UNITS = {"kcal": "energy_kcal", "kj": "energy_kj"}


def _canon_unit(unit: str) -> str:
    u = (unit or "").lower()
    return {"μg": "mcg", "µg": "mcg", "ug": "mcg"}.get(u, u)


def _embedding_match(name: str, unit: str) -> Optional[str]:
    """MiniLM second chance for names the regex list misses ("Total Carbs", "Total Lipid").
    The printed unit must fit: energy only in kcal / kJ, everything else only in g / mg / mcg."""
    if len(name.split()) > _ROW_NAME_MAX_WORDS or _NOT_A_ROW.search(name):
        return None
    from . import name_match
    nutrient = name_match.match_nutrient(name)
    unit = _canon_unit(unit)
    if nutrient == "energy":
        return nutrient if unit in ("", "kcal", "kj", "%") else None
    return nutrient if nutrient and unit in ("", "g", "mg", "mcg", "%") else None


def _is_junk(name: str) -> bool:
    from . import name_match
    return name_match.is_junk(name)


def canonical_key(name: str, unit: str) -> Optional[str]:
    """The scorer's key for a printed row name ("Total Fat" -> fat_g), or None if it isn't scored."""
    name = _INCLUDES_PREFIX.sub("", name)          # "Includes 10g Added Sugars" -> "Added Sugars"
    hit = _nutrient_for(f"{name} 0")
    nutrient = hit[0] if hit else _embedding_match(name, unit)
    if not nutrient:
        return None
    if nutrient in ("mufa", "pufa"):
        return None
    if nutrient == "energy":
        return _ENERGY_UNITS.get(_canon_unit(unit), "energy_kcal")
    if nutrient in ("sodium", "cholesterol"):
        return f"{nutrient}_mg"
    return f"{nutrient}_g"


def to_key_unit(key: str, value: float, unit: str) -> Optional[float]:
    """Convert a printed value to the unit of a canonical key (fat_g in g, sodium_mg in mg ...)."""
    unit = _canon_unit(unit)
    if key.startswith("energy_"):
        want = key.split("_")[1]
        if unit in ("", want):
            return value
        return value / 4.184 if want == "kcal" and unit == "kj" else value * 4.184 if want == "kj" and unit == "kcal" else None
    grams = {"g": 1.0, "mg": 1e-3, "mcg": 1e-6, "": None}.get(unit)
    if unit == "":
        return value
    if grams is None:
        return None
    return value * grams * 1000 if key.endswith("_mg") else value * grams


def _clean_name(text: str) -> str:
    text = re.sub(r"\s+", " ", text or "").strip(" •·*-–:|\t,;/")
    text = re.sub(r"^[\(\[]+|[\(\[]+$", "", text).strip(" •·*-–:|\t,;/")
    return text


def _is_name(text: str) -> bool:
    letters = re.sub(r"[^A-Za-zÀ-ÿ]", "", text)
    return len(letters) >= 2 and len(text.split()) <= _ROW_NAME_MAX_WORDS and text.count(",") <= 1


def _per100(values: List[Dict[str, Any]], serving: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    for v in values:
        if v["basis"] in ("per_100g", "per_100ml"):
            return {"value": v["value"], "unit": v["unit"], "how": "printed"}
    for v in values:
        if v["basis"] == "per_serving" and serving and serving.get("value"):
            return {"value": round(v["value"] * 100.0 / serving["value"], 3), "unit": v["unit"],
                    "how": f"scaled from {serving['value']:g} {serving['unit']} serving"}
    for v in values:
        if v["basis"] == "unknown":
            return {"value": v["value"], "unit": v["unit"], "how": "assumed per 100"}
    return None


def _finish(rows: List[Dict[str, Any]], serving: Optional[Dict[str, Any]], source: str) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    seen = set()
    for r in rows:
        amounts = [v for v in r["values"] if v["unit"] != "%"]
        pcts = [v["value"] for v in r["values"] if v["unit"] == "%"]
        if not amounts:
            continue
        sig = (r["name"].lower(), tuple((v["value"], v["unit"], v["basis"]) for v in amounts))
        if sig in seen:
            continue
        seen.add(sig)
        unit = amounts[0]["unit"]
        key = canonical_key(r["name"], unit)
        if not key and _is_junk(r["name"]):      # "Columns", "Footnote", "Serving Size" read as rows
            continue
        if key and not unit:                    # bare number under a known nutrient: use its usual unit
            default = {"energy_kcal": "kcal", "energy_kj": "kj"}.get(key, key.rsplit("_", 1)[1])
            for v in amounts:
                v["unit"] = v["unit"] or default
            unit = default
        out.append({
            "name": r["name"],
            "key": key,
            "values": amounts,
            "daily_value_pct": pcts[0] if pcts else r.get("daily_value_pct"),
            "per_100": _per100(amounts, serving),
            "source": source,
        })
    return out


# ---------------------------------------------------------------- OCR text

def _split_by_unit(name: str, toks: List[Dict[str, Any]]) -> List[Tuple[str, List[Dict[str, Any]]]]:
    """'Energy 2010 kJ / 480 kcal | 603 kJ / 144 kcal' -> Energy (kJ) [2010, 603], Energy (kcal) [480, 144]."""
    units = [t["unit"] for t in toks if t["unit"] != "%"]
    kinds = list(dict.fromkeys(units))
    if len(kinds) <= 1 or not {"kj", "kcal"}.issuperset(kinds):
        return [(name, toks)]
    out = []
    for kind in kinds:
        series = [t for t in toks if t["unit"] == kind]
        label = "kJ" if kind == "kj" else "kcal"
        out.append((f"{name} ({label})" if label.lower() not in name.lower() else name, series))
    return out


def scan_line(line: str) -> Tuple[List[Tuple[str, List[Dict[str, Any]]]], List[str]]:
    """One transcript line -> ([(row name, [tokens])], [residue text that is not a row])."""
    text = _O_ZERO.sub("0", BASIS_STRIP.sub(" ", line))
    matches = list(TOKEN_RE.finditer(text))
    rows: List[Tuple[str, List[Dict[str, Any]]]] = []
    residue: List[str] = []
    if not matches:
        return rows, ([text.strip()] if text.strip() else [])
    gaps = [text[:matches[0].start()]] + [text[a.end():b.start()] for a, b in zip(matches, matches[1:])]
    tail = text[matches[-1].end():]
    current_name: Optional[str] = None
    current: List[Dict[str, Any]] = []

    def flush():
        if current_name and current:
            rows.append((current_name, list(current)))

    for gap, m in zip(gaps, matches):
        tok = {"value": _num(m.group(2)), "unit": _canon_unit(m.group(3)), "less_than": bool(m.group(1))}
        name = _clean_name(gap)
        if name and _is_name(name):
            # "Includes 0g Added Sugars 0%": the amount belongs to the words after it
            if current_name and _INCLUDES.match(current_name) and current and all(t["unit"] == "%" for t in [tok]):
                current_name = name
                current.append(tok)
                continue
            flush()
            current_name, current = name, [tok]
        elif name and not _is_name(name):
            flush()
            residue.append(name)
            current_name, current = None, []
        else:
            if current_name:
                current.append(tok)
    flush()
    tail_clean = _clean_name(tail)
    if tail_clean:
        residue.append(tail_clean)
    # "Includes" left without the following words keeps its own name
    expanded: List[Tuple[str, List[Dict[str, Any]]]] = []
    for name, toks in rows:
        expanded.extend(_split_by_unit(name, toks))
    return expanded, residue


def rows_from_text(lines: Iterable[str], source: str = "read_on_device") -> Dict[str, Any]:
    """Generic rows from an OCR transcript. Returns {rows, residue_by_line, serving_size, bases}."""
    raw_lines = [l.strip() for l in lines if l and l.strip()]
    joined = join_split_energy(raw_lines)
    bases = detect_bases(joined)
    serving = find_serving_size("\n".join(raw_lines))
    if not bases:
        # US "Nutrition Facts" panels are per serving; otherwise the first column is per 100 (parser rule)
        us_panel = re.search(r"nutrition\s*facts|%\s*daily\s*value|amount\s*per", "\n".join(raw_lines), re.I)
        bases = ["per_serving"] if us_panel and serving else []
    rows: List[Dict[str, Any]] = []
    residue_by_line: List[Tuple[int, str]] = []
    for idx, line in enumerate(joined):
        if INGREDIENT_LINE.match(line) or line.count(",") >= 3 or REFERENCE_RE.search(line):
            continue
        found, residue = scan_line(line)
        for name, toks in found:
            if _NOT_A_ROW.search(name):
                continue
            col = 0
            values = []
            for t in toks:
                if t["unit"] == "%":
                    values.append({**t, "basis": "%"})
                    continue
                basis = bases[col] if col < len(bases) else ("unknown" if not bases else "unknown")
                values.append({**t, "basis": basis})
                col += 1
            rows.append({"name": name, "values": values})
        if found:
            residue_by_line.extend((idx, r) for r in residue)
    return {"rows": _finish(rows, serving, source), "residue": residue_by_line, "serving_size": serving,
            "bases": bases, "lines": joined}


# ---------------------------------------------------------------- vision-model JSON

_BASIS_KEY = [
    ("per_100ml", re.compile(r"100\s*_?\s*ml", re.I)),
    ("per_100g", re.compile(r"100\s*_?\s*g|per\s*_?\s*100(?!\s*_?\s*ml)", re.I)),
    ("per_serving", re.compile(r"serv(?:ing|e)|portion|per\s*_?\s*pack|per\s*_?\s*piece", re.I)),
]
_DV_KEY = re.compile(r"daily|\bdv\b|%|rda|gda|\bri\b|percent", re.I)
_VALUE_KEY = re.compile(r"^(?:value|amount|quantity|qty|val)$", re.I)
_NAME_KEY = re.compile(r"^(?:name|nutrient|label|item|key|component)$", re.I)
_BASIS_FIELD = re.compile(r"^(?:basis|per|column|reference)$", re.I)
_UNIT_KEY = re.compile(r"^(?:unit|units|uom)$", re.I)
_NUTRITION_SECTION = re.compile(r"nutri|nutrient|facts|per_?100|per_?serving|values|composition|analysis", re.I)
_SKIP_SECTION = re.compile(r"ingredient|allergen|contains|ins_?codes|additive|e_?numbers|_meta|product|brand|"
                           r"manufactur|address|storage|barcode|ean|price|mrp|batch|date|net|serving_?size|"
                           r"servings|certif|fssai|licen", re.I)


def _basis_of(key: str) -> Optional[str]:
    k = str(key)
    for basis, rx in _BASIS_KEY:
        if rx.search(k):
            return basis
    return None


def _pretty(key: str) -> str:
    k = re.sub(r"_(?:g|mg|mcg|ug|kcal|kj|ml)$", "", str(key), flags=re.I)
    k = re.sub(r"[_]+", " ", k).strip()
    return k[:1].upper() + k[1:] if k else k


def _unit_hint(key: str) -> str:
    m = re.search(r"(?:_|\(|\s)(g|mg|mcg|ug|kcal|kj|ml)\)?$", str(key), re.I)
    return _canon_unit(m.group(1)) if m else ""


def _parse_amount(value: Any, unit_hint: str = "") -> Optional[Dict[str, Any]]:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return {"value": float(value), "unit": unit_hint, "less_than": False}
    text = _O_ZERO.sub("0", str(value).strip())
    m = TOKEN_RE.search(text)
    if m:
        return {"value": _num(m.group(2)), "unit": _canon_unit(m.group(3)), "less_than": bool(m.group(1))}
    m = re.fullmatch(r"(<\s*)?(\d+(?:[.,]\d+)?)", text)
    if m:
        return {"value": _num(m.group(2)), "unit": unit_hint, "less_than": bool(m.group(1))}
    return None


def _row_dict(obj: Dict[str, Any], basis: str, add, nested=None) -> bool:
    """{"name": "Fat", "value": 12, "unit": "g", "per_serving": "3 g", "daily_value": "4%"}"""
    name_k = next((k for k in obj if _NAME_KEY.match(str(k))), None)
    if not name_k or not isinstance(obj.get(name_k), str):
        return False
    name = obj[name_k]
    unit = next((str(obj[k]) for k in obj if _UNIT_KEY.match(str(k)) and obj[k]), "")
    stated = next((_basis_of(str(obj[k])) for k in obj if _BASIS_FIELD.match(str(k)) and isinstance(obj[k], str)), None)
    basis = stated or basis
    for k, v in obj.items():
        if k == name_k or _UNIT_KEY.match(str(k)) or _BASIS_FIELD.match(str(k)):
            continue
        if _DV_KEY.search(str(k)):
            amt = _parse_amount(v, "%")
            if amt:
                add(name, {**amt, "unit": "%", "basis": "%"})
            continue
        b = _basis_of(k) or (basis if _VALUE_KEY.match(str(k)) else None)
        if b is None:
            if nested and isinstance(v, (dict, list)):
                nested(v)                     # {"name": "Total Fat", ..., "sub_nutrients": [{...}]}
            continue
        if isinstance(v, dict):
            for kk, vv in v.items():
                amt = _parse_amount(vv, _canon_unit(unit) or _unit_hint(kk))
                if amt:
                    add(name, {**amt, "basis": _basis_of(kk) or b})
            continue
        amt = _parse_amount(v, _canon_unit(unit))
        if amt:
            add(name, {**amt, "basis": b})
    return True


def rows_from_json(raw: Dict[str, Any], serving: Optional[Dict[str, Any]], default_basis: str,
                   source: str = "vlm") -> List[Dict[str, Any]]:
    """Every nutrient-looking amount in arbitrary JSON, grouped by printed name."""
    order: List[str] = []
    grouped: Dict[str, Dict[str, Any]] = {}

    def add(name: str, value: Dict[str, Any]) -> None:
        name = _clean_name(name)
        if not name or _NOT_A_ROW.search(name):
            return
        g = grouped.setdefault(name.lower(), {"name": name, "values": []})
        if name.lower() not in order:
            order.append(name.lower())
        g["values"].append(value)

    def walk(obj: Any, name: Optional[str], basis: str, in_section: bool) -> None:
        if isinstance(obj, dict):
            if _row_dict(obj, basis, add, lambda child: walk(child, None, basis, True)):
                return
            for k, v in obj.items():
                ks = str(k)
                if not in_section and _SKIP_SECTION.search(ks) and not _NUTRITION_SECTION.search(ks):
                    continue
                kb = _basis_of(ks)
                section = in_section or bool(_NUTRITION_SECTION.search(ks))
                if _DV_KEY.search(ks) and name:
                    amt = _parse_amount(v, "%")
                    if amt and not isinstance(v, (dict, list)):
                        add(name, {**amt, "unit": "%", "basis": "%"})
                        continue
                if kb and not re.search(r"[a-z]{4,}", re.sub(r"per|serving|serve|portion|amount|value|quantity|100|ml|g|_", "", ks, flags=re.I)):
                    walk(v, name, kb, section)            # a basis key: {"per_100g": {...}} / {"fat": {"per_serving": ..}}
                elif _VALUE_KEY.match(ks) and name:
                    walk(v, name, basis, section)
                elif _NUTRITION_SECTION.search(ks) and isinstance(v, (dict, list)):
                    walk(v, None, kb or basis, True)       # a section key: {"nutrition": {...}}
                else:
                    walk(v, ks, kb or basis, section)
            return
        if isinstance(obj, list):
            for item in obj:
                if isinstance(item, str) and name is None:
                    # ["Fat 12 g", "Sugars 3 g"]
                    found, _ = scan_line(item)
                    for n, toks in found:
                        for t in toks:
                            add(n, {**t, "basis": "%" if t["unit"] == "%" else basis})
                else:
                    walk(item, name, basis, in_section)
            return
        if name is None or not in_section and not canonical_key(_pretty(name), _unit_hint(name)):
            return
        amt = _parse_amount(obj, _unit_hint(name))
        if amt and (amt["unit"] or canonical_key(_pretty(name), "")):
            add(_pretty(name), {**amt, "basis": basis})

    walk(raw, None, default_basis, False)
    rows = [grouped[k] for k in order]
    return _finish(rows, serving, source)


def per100_from_rows(rows: List[Dict[str, Any]]) -> Tuple[Dict[str, float], Dict[str, str], Dict[str, List[str]]]:
    """Scorer inputs from the rows: {canonical key: value per 100 in the key's unit}."""
    per100: Dict[str, float] = {}
    sources: Dict[str, str] = {}
    flags: Dict[str, List[str]] = {}
    for r in rows:
        key, p = r.get("key"), r.get("per_100")
        if not key or not p or key in per100:
            continue
        v = to_key_unit(key, float(p["value"]), p["unit"])
        if v is None:
            continue
        per100[key] = round(v, 4)
        scaled = p["how"].startswith("scaled")
        sources[key] = f"{r['source']}_scaled_from_serving" if scaled else r["source"]
        if p["how"] == "assumed per 100":
            flags.setdefault(key, []).append("column header not read; value assumed to be per 100 g")
    return per100, sources, flags


def add_missing_rows(rows: List[Dict[str, Any]], per100: Dict[str, float], sources: Dict[str, str]) -> None:
    """Make sure every value the scorer uses is also listed (the table is always a superset)."""
    have = {r.get("key") for r in rows}
    names = {"energy_kcal": ("Energy", "kcal"), "energy_kj": ("Energy", "kJ"), "fat_g": ("Fat", "g"),
             "saturated_fat_g": ("Saturated fat", "g"), "trans_fat_g": ("Trans fat", "g"),
             "carbohydrate_g": ("Carbohydrate", "g"), "sugars_g": ("Sugars", "g"),
             "added_sugars_g": ("Added sugars", "g"), "fibre_g": ("Fibre", "g"), "protein_g": ("Protein", "g"),
             "salt_g": ("Salt", "g"), "sodium_mg": ("Sodium", "mg"), "cholesterol_mg": ("Cholesterol", "mg")}
    for key, value in per100.items():
        if key in have or key not in names:
            continue
        name, unit = names[key]
        src = sources.get(key, "")
        rows.append({"name": name, "key": key, "values": [], "daily_value_pct": None,
                     "per_100": {"value": value, "unit": unit,
                                 "how": "read by AI from the text" if src == "ai_from_text"
                                 else "scaled from serving" if src.endswith("scaled_from_serving") else "printed"},
                     "source": src or "read_on_device"})
