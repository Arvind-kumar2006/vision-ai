"""RxNorm mapping (PDF: "RxNorm/SNOMED Mapping", "Drug Dictionary Validation"), via NLM's free RxNav API.

Only generic ingredient names and strengths are sent ("paracetamol 650 mg tablet"), never the photo, the
prescription text, brand names, or anything about the patient. Answers are cached on disk
(data/cache/rxnorm.json), so each ingredient is looked up once.

Per medicine:
    ingredients  [{"name", "rxcui", "rxnorm_name"}]          RxNorm ingredient (TTY=IN), e.g. 161 acetaminophen
    clinical_drug {"rxcui", "name"} | None                    single-ingredient product with strength and form,
                                                              e.g. 198444 "acetaminophen 650 MG Oral Tablet"
SNOMED CT is not used: it needs a licence (in India, free after registering with NRCeS).

RXNORM=off disables lookups (the tests do this); without network the result simply has no RxNorm codes.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

log = logging.getLogger("prescription.rxnorm")

BACKEND_ROOT = Path(__file__).resolve().parents[2]
CACHE = BACKEND_ROOT / "data" / "cache" / "rxnorm.json"
API = "https://rxnav.nlm.nih.gov/REST"
TIMEOUT_S = 5
SYSTEM = "http://www.nlm.nih.gov/research/umls/rxnorm"
FORM_WORDS = {"tablet": "Oral Tablet", "capsule": "Oral Capsule", "syrup": "Oral Solution", "injection": "Injection",
              "suspension": "Oral Suspension", "cream": "Topical Cream", "gel": "Topical Gel", "drop": "Drops"}

_lock = threading.Lock()
_cache: Optional[Dict[str, Any]] = None


def enabled() -> bool:
    return os.getenv("RXNORM", "on").strip().lower() not in ("off", "0", "false", "no")


def _load() -> Dict[str, Any]:
    global _cache
    if _cache is None:
        try:
            _cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
        except Exception:
            _cache = {}
    return _cache


def _save() -> None:
    try:
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_text(json.dumps(_cache, indent=0, sort_keys=True), encoding="utf-8")
    except Exception as exc:
        log.warning("RxNorm cache not saved: %s", exc)


def _get(path: str, **params) -> Optional[Dict[str, Any]]:
    url = f"{API}/{path}?{urllib.parse.urlencode(params)}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Pehchaan-student-project"}),
                                    timeout=TIMEOUT_S) as r:
            return json.load(r)
    except Exception as exc:
        log.info("RxNav %s failed: %s", path, type(exc).__name__)
        return None


def _cached(key: str, fetch) -> Any:
    with _lock:
        cache = _load()
        if key in cache:
            return cache[key]
    value = fetch()
    if value is not None:
        with _lock:
            _load()[key] = value
            _save()
    return value


def ingredient(name: str) -> Optional[Dict[str, str]]:
    """'Paracetamol' -> {"rxcui": "161", "rxnorm_name": "acetaminophen"}; None if RxNorm has no such ingredient."""
    key = f"in:{name.lower()}"

    def fetch():
        data = _get("rxcui.json", name=name, search=2)
        if data is None:
            return None                      # network problem: not cached, tried again next time
        ids = (data.get("idGroup") or {}).get("rxnormId") or []
        if not ids:
            return {}
        props = (_get(f"rxcui/{ids[0]}/properties.json") or {}).get("properties") or {}
        return {"rxcui": ids[0], "rxnorm_name": props.get("name") or name.lower()}

    value = _cached(key, fetch)
    return value or None


def clinical_drug(rx_name: str, strength: str, form: Optional[str]) -> Optional[Dict[str, str]]:
    """('acetaminophen', '650 mg', 'tablet') -> {"rxcui": "198444", "name": "acetaminophen 650 MG Oral Tablet"}."""
    form_words = FORM_WORDS.get((form or "").lower(), "")
    term = f"{rx_name} {strength} {form_words}".strip()
    key = f"scd:{term.lower()}"
    number = re.search(r"\d+(?:\.\d+)?", strength or "")

    def fetch():
        data = _get("approximateTerm.json", term=term, maxEntries=5)
        if data is None:
            return None
        for c in (data.get("approximateGroup") or {}).get("candidate") or []:
            name = c.get("name") or ""
            if c.get("source") == "RXNORM" and rx_name.lower() in name.lower() and number \
                    and re.search(r"\b" + re.escape(number.group(0)) + r"\s*MG\b", name, re.I) \
                    and (not form_words or form_words.split()[-1].lower() in name.lower()):
                return {"rxcui": c["rxcui"], "name": name}
        return {}

    value = _cached(key, fetch)
    return value or None


def _parts(composition: Optional[str]) -> List[Tuple[str, Optional[str]]]:
    """'Paracetamol (650mg) + Caffeine (50mg)' -> [('Paracetamol', '650 mg'), ('Caffeine', '50 mg')]."""
    out = []
    for name, amount in re.findall(r"([A-Za-z][A-Za-z \-]+?)\s*\(([^)]*)\)", composition or ""):
        m = re.search(r"(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|iu|%)", amount, re.I)
        out.append((name.strip(), f"{m.group(1)} {m.group(2).lower()}" if m else None))
    if not out and composition:
        out = [(c.strip(), None) for c in re.split(r"\+|,", composition) if c.strip()]
    return out


def map_medicine(composition: Optional[str], form: Optional[str]) -> Dict[str, Any]:
    parts = _parts(composition)
    ingredients = []
    for name, strength in parts:
        hit = ingredient(name)
        ingredients.append({"name": name, "strength": strength, "rxcui": hit["rxcui"] if hit else None,
                            "rxnorm_name": hit["rxnorm_name"] if hit else None})
    scd = None
    if len(ingredients) == 1 and ingredients[0]["rxnorm_name"] and ingredients[0]["strength"]:
        scd = clinical_drug(ingredients[0]["rxnorm_name"], ingredients[0]["strength"], form)
    return {"ingredients": ingredients, "clinical_drug": scd}


def map_all(items: List[Tuple[Optional[str], Optional[str]]]) -> List[Dict[str, Any]]:
    """[(composition, form)] -> one mapping each. Lookups run in parallel; nothing is sent when disabled."""
    if not enabled():
        return [{"ingredients": [], "clinical_drug": None} for _ in items]
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(lambda it: map_medicine(*it), items))
