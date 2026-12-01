"""Diagnosis extraction (-> ICD-10-CM), allergy detection and allergy cross-checking. Runs on this computer.

PDF: "Diagnosis Extraction", "Allergy Detection", "Allergy cross-checking", "ICD-10".

Diagnosis
    Lines that say what the patient has ("Dx: viral fever", "Imp: URTI", "K/C/O HTN, DM", "c/o fever x 3 days")
    -> BioBERT disease NER + the abbreviations doctors write (data/medical/diagnosis_aliases.json)
    -> ICD-10-CM FY2027 (CDC, public domain; data/medical/icd10cm_codes.txt): an alias gives the code directly;
       otherwise the closest official description (rapidfuzz, >= 90) is offered as a suggestion to confirm.
Allergies
    "Allergic to: penicillin, sulfa", "Allergy - NSAIDs", "NKDA"
    -> BioBERT chemical NER + drug-class words (data/medical/drug_classes.json)
Cross-check
    Every medicine's ingredients (from the drug dictionary) against every allergy: the same ingredient, or a
    member of the same class, is a conflict; a cross-reactive class (penicillin <-> cephalosporin) is a caution.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from rapidfuzz import fuzz, process
from rapidfuzz.utils import default_process

BACKEND_ROOT = Path(__file__).resolve().parents[2]
MEDICAL = BACKEND_ROOT / "data" / "medical"

DX_MARK = re.compile(r"(?:\b(?:dx|diagnosis|diag|prov\.?\s*dx|imp(?:ression)?|k\s*/?\s*c\s*/?\s*o|known\s+case\s+of|"
                     r"c\s*/\s*o|complaints?\s+of|h\s*/\s*o|history\s+of|s\s*/\s*p)\b\s*[:\-.]?)", re.I)
ALLERGY_MARK = re.compile(r"\b(?:allerg\w*|hypersensitiv\w*|intoleran\w*|adverse\s+reaction)\b\s*(?:to|:|-|with)?",
                          re.I)
NO_ALLERGY = re.compile(r"\b(?:nkda|nka|no\s+known\s+(?:drug\s+)?allerg\w*|no\s+(?:drug\s+)?allerg\w*|nil\s+allerg\w*|"
                        r"allerg\w*\s*[:\-]?\s*(?:nil|none|no|not\s+known))\b", re.I)
LIST_SPLIT = re.compile(r"\s*(?:,|;|/|&|\+|\band\b|\bor\b)\s*", re.I)


# ---------------------------------------------------------------- reference data

@lru_cache(maxsize=1)
def icd10() -> Dict[str, str]:
    """{code with dot: description} from the CDC file ('A000    Cholera due to ...')."""
    path = MEDICAL / "icd10cm_codes.txt"
    out: Dict[str, str] = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        code, desc = line[:7].strip(), line[8:].strip()
        if code:
            out[code[:3] + ("." + code[3:] if len(code) > 3 else "")] = desc
    return out


@lru_cache(maxsize=1)
def _descriptions() -> Tuple[List[str], List[str]]:
    data = icd10()
    return list(data.keys()), [d.lower() for d in data.values()]


@lru_cache(maxsize=1)
def aliases() -> Dict[str, str]:
    path = MEDICAL / "diagnosis_aliases.json"
    raw = json.loads(path.read_text(encoding="utf-8"))["aliases"] if path.exists() else {}
    codes = icd10()
    return {k: v for k, v in raw.items() if not codes or v in codes}


@lru_cache(maxsize=1)
def drug_classes() -> Dict[str, Any]:
    path = MEDICAL / "drug_classes.json"
    return json.loads(path.read_text(encoding="utf-8"))["classes"] if path.exists() else {}


# ---------------------------------------------------------------- diagnosis

def _alias_hits(text: str) -> List[Tuple[str, str]]:
    low = " " + re.sub(r"[^a-z0-9' ]+", " ", text.lower()) + " "
    hits = []
    for term in sorted(aliases(), key=len, reverse=True):
        if re.search(r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])", low):
            if not any(term in h for h, _ in hits):        # "viral fever" already covers "fever"
                hits.append((term, aliases()[term]))
    return hits


def icd10_for(term: str) -> Optional[Dict[str, Any]]:
    """A term -> {"code", "description", "how": "alias" | "closest description", "score"} or None."""
    t = term.lower().strip(" .:-")
    if t in aliases():
        code = aliases()[t]
        return {"code": code, "description": icd10().get(code, ""), "how": "common term", "score": 100}
    codes, descs = _descriptions()
    if not descs or len(t) < 4:
        return None
    best = process.extractOne(t, descs, scorer=fuzz.token_set_ratio, processor=default_process, score_cutoff=90)
    if not best:
        return None
    # token_set_ratio rates any description containing all the words at 100: prefer "..., unspecified", then the
    # shortest ("Acute bronchitis, unspecified", not "Acute bronchitis due to echovirus")
    pool = [(i, d) for i, d in enumerate(descs)
            if fuzz.token_set_ratio(t, d, processor=default_process) >= best[1]] if best[1] == 100 else \
        [(best[2], best[0])]
    i, d = min(pool, key=lambda x: ("unspecified" not in x[1], len(x[1])))
    return {"code": codes[i], "description": icd10()[codes[i]], "how": "closest description", "score": round(best[1])}


def diagnoses(rows: List[str], ner) -> List[Dict[str, Any]]:
    """Diagnoses written on the prescription, each with an ICD-10-CM code (always to be confirmed)."""
    dx_rows = [r for r in rows if DX_MARK.search(r) and not ALLERGY_MARK.search(r)]
    out: List[Dict[str, Any]] = []
    seen = set()

    def add(term: str, row: str, source: str):
        key = term.lower().strip(" .,:;-")
        if not key or key in seen or len(key) < 2:
            return
        hit = icd10_for(key)
        if hit is None and source == "abbreviation":
            return
        seen.add(key)
        out.append({"text": term.strip(" .,:;-"), "as_written": row, "source": source,
                    "icd10": hit, "status": "verify"})

    if not dx_rows:
        return out
    for row, ents in zip(dx_rows, ner.diseases(dx_rows)):
        covered = []
        for term, _ in _alias_hits(row):
            add(term, row, "abbreviation")
            covered.append(term)
        for e in ents:
            if not any(c in e["text"].lower() for c in covered):
                add(e["text"], row, "BioBERT")
    return out


# ---------------------------------------------------------------- allergies

def _allergy_text(rows: List[str]) -> Tuple[List[str], bool]:
    """Text after "allergic to", with up to two following list lines, and whether "no known allergy" was written."""
    parts: List[str] = []
    none_written = False
    for i, row in enumerate(rows):
        if NO_ALLERGY.search(row):
            none_written = True
            continue
        m = ALLERGY_MARK.search(row)
        if not m:
            continue
        if re.search(r"\b(?:tab|cap|syp|inj)\b.*\bfor\s+allerg", row, re.I):
            continue                     # "Tab Cetirizine for allergy" is a medicine, not an allergy
        parts.append(row[m.end():])
        for nxt in rows[i + 1:i + 3]:
            if re.fullmatch(r"[A-Za-z][A-Za-z ,/&\-]{2,60}\.?", nxt.strip()) and LIST_SPLIT.search(nxt):
                parts.append(nxt)
            else:
                break
    return parts, none_written


def _class_of(word: str) -> Optional[str]:
    w = word.lower().strip()
    for key, c in drug_classes().items():
        if w in c["aliases"] or w in c["label"].lower():
            return key
    return None


def allergies(rows: List[str], ner) -> Dict[str, Any]:
    texts, none_written = _allergy_text(rows)
    found: List[Dict[str, Any]] = []
    seen = set()

    def add(word: str, source: str):
        w = word.strip(" .,:;-").lower()
        if len(w) < 3 or w in seen or w in ("drugs", "drug", "medicines", "known", "to"):
            return
        seen.add(w)
        found.append({"substance": word.strip(" .,:;-"), "class": _class_of(w), "source": source})

    for text, ents in zip(texts, ner.drugs(texts) if texts else []):
        for e in ents:
            add(e["text"], "BioBERT")
        for piece in LIST_SPLIT.split(re.sub(r"\b(?:drugs?|medicines?|group)\b", "", text, flags=re.I)):
            p = piece.strip(" .,:;-")
            if p and (_class_of(p) or _is_member(p)):
                add(p, "drug list")
    status = "found" if found else ("none_known" if none_written else "not_written")
    return {"status": status, "items": found}


def _is_member(word: str) -> Optional[str]:
    w = word.lower()
    for key, c in drug_classes().items():
        if w in c["members"]:
            return key
    return None


def _ingredients(med: Dict[str, Any]) -> List[str]:
    comp = med.get("composition") or ""
    names = [re.sub(r"\s*\(.*$", "", part).strip().lower() for part in re.split(r"\s*\+\s*", comp) if part.strip()]
    if not names:
        names = [(med.get("suggested_name") or med.get("name") or "").split()[0].lower()]
    return [n for n in names if n]


def cross_check(medicines: List[Dict[str, Any]], allergy: Dict[str, Any]) -> List[Dict[str, Any]]:
    """[{"medicine", "allergy", "level": "conflict" | "caution", "text"}] for every medicine vs every allergy."""
    out = []
    classes = drug_classes()
    for med in medicines:
        label = med.get("suggested_name") or med.get("name")
        for ing in _ingredients(med):
            ing_class = _is_member(ing)
            for a in allergy.get("items") or []:
                sub = a["substance"].lower()
                a_class = a.get("class") or _is_member(sub)
                if fuzz.ratio(ing, sub) >= 90:
                    level, why = "conflict", f"contains {ing}, which the patient is allergic to"
                elif a_class and ing_class == a_class:
                    level, why = "conflict", f"{ing} is one of the {classes[a_class]['label']}"
                elif a_class and ing_class and ing_class in classes[a_class].get("cross_reactive", []):
                    level, why = "caution", (f"{ing} is a {classes[ing_class]['label'][:-1]}; some people allergic to "
                                             f"{classes[a_class]['label']} also react to it")
                else:
                    continue
                out.append({"medicine": label, "allergy": a["substance"], "level": level,
                            "text": f"{label}: {why} ({a['substance']}). Check with the doctor before taking it."})
    return out
