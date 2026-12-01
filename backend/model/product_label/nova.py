"""Deterministic NOVA processing classification (heuristic, rule-based)."""
from __future__ import annotations

import re
from typing import Dict, List, Sequence

UPF_MARKERS = {
    "emulsifier": [r"\bins\s*-?\s*322\b", r"\be\s*-?\s*322\b", r"\bins\s*-?\s*471\b", r"\be\s*-?\s*471\b", r"\blecithin\b", r"mono\s*-?\s*and\s*diglycer"],
    "thickener": [r"\bins\s*-?\s*415\b", r"\be\s*-?\s*415\b", r"\bxanthan\b", r"\bguar gum\b", r"\bcarrageenan\b"],
    "flavour_enhancer": [r"\bins\s*-?\s*621\b", r"\be\s*-?\s*621\b", r"monosodium glutamate", r"\bmsg\b"],
    "artificial_sweetener": [r"\bsucralose\b", r"\baspartame\b", r"\bacesulfame\b", r"\bsaccharin\b", r"\bsteviol", r"\bneotame\b", r"\bins\s*-?\s*9\d{2}\b"],
    "maltodextrin": [r"\bmaltodextrin\b"],
    "invert_syrup": [r"invert sugar", r"invert syrup", r"glucose syrup", r"high fructose", r"corn syrup"],
    "palm_or_hydrogenated": [r"palmolein", r"palm olein", r"palm oil", r"hydrogenated", r"interesterified"],
    "protein_isolate": [r"protein isolate", r"hydroly[sz]ed protein"],
    "artificial_colour_flavour": [r"artificial flavou?r", r"nature identical", r"synthetic colou?r", r"\bins\s*-?\s*1\d{2}\b"],
}

SUGAR_ALIASES = [
    "sugar", "sucrose", "glucose", "fructose", "dextrose", "maltose", "lactose",
    "invert sugar", "invert syrup", "corn syrup", "glucose syrup", "high fructose",
    "jaggery", "molasses", "honey", "malt extract", "rice syrup", "golden syrup",
    "cane sugar", "brown sugar",
]
REFINED_FLOUR_ALIASES = ["maida", "refined wheat flour", "refined flour", "wheat flour"]
PALM_ALIASES = ["palm oil", "palmolein", "palm olein", "hydrogenated"]


def _cosmetic(ins_codes: Sequence[str], additives: Sequence[Dict[str, object]] | None) -> bool:
    """True unless every code is a known additive whose classes are all non-cosmetic."""
    if additives is None:
        return True
    by_code = {re.sub(r"^(?:INS|E)\s*", "", str(a.get("code", "")), flags=re.I).upper(): a for a in additives}
    for code in ins_codes:
        a = by_code.get(re.sub(r"^(?:INS|E)\s*", "", code, flags=re.I).upper())
        classes = set((a or {}).get("classes") or [])
        if not a or not classes or classes & COSMETIC_CLASSES:
            return True
    return False


def _has_any(text: str, patterns: Sequence[str]) -> bool:
    return any(re.search(p, text, re.I) for p in patterns)


# NOVA group 4 is about "cosmetic" additives. A preservative or antioxidant on its own
# (e.g. erythorbic acid in canned peanuts) makes a food processed (group 3), not ultra-processed.
COSMETIC_CLASSES = {"colour", "emulsifier", "sweetener", "thickener", "stabiliser", "flavour-enhancer",
                    "gelling-agent", "glazing-agent", "humectant", "foaming-agent", "bulking-agent",
                    "anti-foaming-agent", "carrier", "firming-agent", "sequestrant", "flour-treatment-agent"}


def classify_nova(ingredients_ordered: Sequence[str] | None, ins_codes: Sequence[str] | None = None,
                  additives: Sequence[Dict[str, object]] | None = None) -> Dict[str, object]:
    ingredients = [str(i).strip() for i in (ingredients_ordered or []) if str(i).strip()]
    ins_codes = [str(c).strip().upper() for c in (ins_codes or []) if str(c).strip()]
    blob = " | ".join(ingredients + ins_codes)

    markers: List[str] = []
    for name, patterns in UPF_MARKERS.items():
        if _has_any(blob, patterns):
            markers.append(name)

    hidden_sugars: List[str] = []
    seen_sugar = set()
    for ing in ingredients:
        low = ing.lower()
        if any(a in low for a in SUGAR_ALIASES):
            k = re.sub(r"[^a-z0-9]+", " ", low).strip()
            if k not in seen_sugar:
                seen_sugar.add(k)
                hidden_sugars.append(ing)

    top_3 = ingredients[:3]
    top_3_flags: List[Dict[str, str]] = []
    for ing in top_3:
        low = ing.lower()
        flags = []
        if any(a in low for a in SUGAR_ALIASES):
            flags.append("sugar")
        if any(a in low for a in REFINED_FLOUR_ALIASES):
            flags.append("refined_flour")
        if any(a in low for a in PALM_ALIASES):
            flags.append("palm_oil")
        for flag in flags:
            top_3_flags.append({"ingredient": ing, "flag": flag})

    if not ingredients and not ins_codes:
        nova_group = None
    elif markers or (ins_codes and _cosmetic(ins_codes, additives)):
        nova_group = 4
    elif ins_codes:
        nova_group = 3
    elif len(ingredients) <= 3 and not markers:
        nova_group = 1
    else:
        nova_group = 3

    return {
        "nova_group": nova_group,
        "upf_markers_found": sorted(set(markers)),
        "top_3_ingredients": top_3,
        "top_3_flags": top_3_flags,
        "hidden_sugars_found": hidden_sugars,
    }
