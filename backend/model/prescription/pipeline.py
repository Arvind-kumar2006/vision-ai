"""Prescription pipeline: free, open-source, runs on this computer (PDF Option 4 + the "critical step").

    image -> OpenCV clean-up (common/preprocess.py)
          -> PaddleOCR PP-OCR models via RapidOCR, English + Devanagari (common/ocr.py): text + boxes + confidence
          -> layout rows (layout.py) -> the medicine section (common/redact.py)
          -> Ensemble of three independent signals (no LLM):
               prescription-line rules ("Tab X 500mg 1-0-1", extract.py)
               BioBERT drug NER (ner.py)
               drug dictionary, 254k Indian medicines (medicine_db.py): spelling fix + brand -> generic
             agreement raises confidence; a name with only one weak signal is "verify" or dropped
          -> dosage normalization + validation rules (dosage.py)
          -> diagnoses -> ICD-10-CM, allergies + allergy cross-check (clinical.py; BioBERT disease/drug NER)
          -> RxNorm codes (rxnorm.py; NLM RxNav, only generic names are sent)
          -> FHIR R4 Bundle, draft until a person reviews it (fhir.py, POST /api/prescription/{id}/review)

LayoutLMv3 and Donut (also in the proposal) need thousands of labelled prescriptions to fine-tune; not used yet.
"""
from __future__ import annotations

import logging
import re
from difflib import SequenceMatcher
import time
import uuid
from typing import Any, Dict, List, Optional

from model.common.ocr import OCREngine, default_engine
from model.common.preprocess import PRESCRIPTION_STEPS, preprocess, prescription_variants
from model.common.redact import MEDICINE_START, lines_for_ai

from . import fhir, vision as rx_vision
from .clinical import allergies, cross_check, diagnoses
from .dosage import normalize as normalize_dosage, validate as validate_dosage
from .extract import (list_rows, plain_word_name, ON_LINE, STRENGTH, _is_duplicate, _name_like, basic_medicines, fix_ocr, ground, missed_line_gaps,
                      split_merged_entries, starts_entry, supplement_layout_candidates)
from .ner import BioBERTNER, default_ner
from .rxnorm import map_all as rxnorm_map_all
from .layout import reconstruct_rows
from .medicine_db import match_all
from .schemas import MedicineItem, OcrLine, PrescriptionResult

log = logging.getLogger("prescription.pipeline")

UNREADABLE = "Couldn't read this photo. Try a flatter, brighter photo."
NO_MEDICINE_LINES = ("Text was read, but no medicine lines were recognised. Medicines are found from lines that start "
                     "with Tab, Cap, Syp, Inj, T., C. or a number like 1). Try a closer, flatter photo of the medicines.")
PRIVACY_NOTE = ("The photo and all text are read on this computer. Only generic drug names (for example “paracetamol 650 mg”) "
                "are sent to the US National Library of Medicine's free RxNorm service to get standard drug codes.")
VISION_NOTE = ("Only a crop of the medicine lines (no header, patient name or signature) was sent to {model} to read the "
               "handwriting. Every name it read is checked against the text read on this computer and the medicine "
               "list. Generic drug names go to the US National Library of Medicine's free RxNorm service.")
VISION_DOWN = "The cloud vision reader was unavailable, so only the on-device reader was used."
VISION_LEFT_OUT = ("Not listed (the on-device reader saw them, but neither the vision reader nor the drug dictionary "
                   "confirmed them; check the paper): {lines}")
VISION_SAME = 0.75         # a vision name this close to an OCR medicine (name or its line) is the same medicine
CHECK_BELOW = 0.85          # OCR confidence of a medicine's line below this -> its strength is marked "check"


def _source_row(med: Dict[str, Any], rows: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    from .extract import grounding_score
    scored = [(max(grounding_score(n, r["text"]) for n in [med.get("name", ""), *(med.get("alternatives") or [])]), r)
              for r in rows]
    best = max(scored, key=lambda x: x[0], default=(0, None))
    return best[1] if best[0] >= 0.6 else None


def mark_checks(med: Dict[str, Any], rows: List[Dict[str, Any]], ocr_text: str) -> None:
    """The strength is marked "check" when its line was read with low confidence, or when its number is not in
    the text that was read."""
    row = _source_row(med, rows)
    low = row is None or float(row.get("confidence") or 0) < CHECK_BELOW
    digits_in_text = set(re.findall(r"\d+(?:\.\d+)?", ocr_text))
    checks = [c for c in med.get("checks") or [] if c == "name"]
    nums = re.findall(r"\d+(?:\.\d+)?", str(med.get("strength") or ""))
    if nums and (low or any(n not in digits_in_text for n in nums)):
        checks.append("strength")
    med["checks"] = checks
    med["as_written"] = row["text"] if row else None
    med["ocr_confidence"] = round(float(row.get("confidence") or 0), 2) if row else None


NOT_A_DRUG = re.compile(r"(?i)(?:od|bd|bid|tds|tid|qid|qds|hs|sos|stat|prn|ac|pc|mg|mcg|ml|tab|tabs|cap|caps|syp|"
                        r"inj|drops?|daily|days?|weeks?|food|meals?|before|after|morning|night)")


def ner_confirmed(med: Dict[str, Any]) -> bool:
    if med.get("match_status") == "matched":
        return True
    from rapidfuzz import fuzz
    word = (med.get("read_as") or med.get("name") or "").split()[0].lower()
    ingredients = re.findall(r"[A-Za-z][A-Za-z\-]{3,}", composition_of(med) or "")
    return any(fuzz.ratio(word, ing.lower()) >= 85 for ing in ingredients)


def with_bare_strength(name: str, text: str, strength: Optional[str]) -> str:
    """'Dolo' on the line 'Tab Dolo 650 1-0-1' -> 'Dolo 650': the number is part of the product name, and it tells
    the dictionary which variant (Dolo 650 Tablet, paracetamol 650 mg). Not a schedule, a dose or a duration."""
    if not name or strength or re.search(r"\d", name):
        return name
    m = re.search(re.escape(name) + r"\s+(\d{2,4})(?![\d.]|\s*(?:-|mg|mcg|ml|g\b|iu|days?|d\b|tabs?|caps?|%|/))",
                  text, re.I)
    return f"{name} {m.group(1)}" if m else name


RESCUE_MIN = 84.0      # a BioBERT drug word vs the dictionary's generic names (strict matcher: 92)
RESCUE_LEAD = 10.0     # ... and this far ahead of the next generic


def generic_rescue(med: Dict[str, Any], block: str = "") -> Optional[str]:
    """PDF "drug-name normalization": a misspelt generic that BioBERT recognised as a drug ("Disoxin 0.125mg",
    "Levofloxacm") -> the closest generic in the dictionary (Digoxin, Levofloxacin), only with a clear lead and,
    when a strength is written, only if that generic is sold in that strength. Always "verify", never confirmed."""
    from rapidfuzz import fuzz, process
    from .medicine_db import _candidate, _generic_table, get_index, parse_strengths
    index = get_index()
    word = re.sub(r"[^a-z]", "", (med.get("read_as") or med.get("name") or "").split()[0].lower()) if (
        med.get("read_as") or med.get("name")) else ""
    if index is None or len(word) < 5:
        return None
    table = _generic_table(index)
    top = process.extract(word, list(table), scorer=fuzz.ratio, limit=2)
    if not top or top[0][1] < RESCUE_MIN or (len(top) > 1 and top[0][1] - top[1][1] < RESCUE_LEAD):
        return None
    generic = top[0][0]
    rows = [index.rows[i] for i in table[generic]]
    wanted = parse_strengths(med.get("strength") or "")
    strength_unknown = False
    if wanted:
        with_strength = [r for r in rows if wanted & r["strengths"]]
        if with_strength:
            rows = with_strength
        else:
            # The generic isn't sold in the written strength. Keep the matcher's pick if IT has that strength;
            # if neither has it, the generic BioBERT recognised is the better guess, with the strength to check.
            current = parse_strengths(composition_of(med) or "") | parse_strengths(med.get("suggested_name") or "")
            if wanted & current:
                return None
            strength_unknown = True
    hint = parse_strengths(block)        # "2mg" written on the line under the name: those products first
    rows.sort(key=lambda r: (not (hint & r["strengths"]), len(r["name"])))
    title = generic.title()
    med.update(suggested_name=f"{title} {med['strength']}" if med.get("strength") else title,
               match_status="verify", match_score=round(top[0][1], 1),
               candidates=[_candidate(r, top[0][1], top[0][1]) for r in rows[:3]],
               db_info={"source": "Generic (ingredient) name in the medicine database",
                        "composition": rows[0]["composition"] if rows else title})
    med.setdefault("evidence", []).append("generic name")
    if strength_unknown:
        med["db_info"]["composition"] = f"{title} ({med['strength']})"     # as written; to be checked
        med["checks"] = list(dict.fromkeys((med.get("checks") or []) + ["strength"]))
        return (f"Read as '{word}'. BioBERT marks it as a drug name; the closest generic is {title}, but "
                f"{med['strength']} is not a strength in the medicine list. Check the name and strength.")
    return (f"Read as '{word}'. BioBERT marks it as a drug name; the closest generic is {title}"
            + (f", which is sold in {med['strength']}" if wanted else "") + ". Please confirm.")


def composition_of(med: Dict[str, Any]) -> Optional[str]:
    """Ingredients of the product shown to the person: the suggested product's, else the database entry's."""
    for c in med.get("candidates") or []:
        if c.get("name") == med.get("suggested_name") and c.get("composition"):
            return c["composition"]
    return (med.get("db_info") or {}).get("composition") or ((med.get("known_brand") or {}).get("composition"))


def medicine_block(med: Dict[str, Any], rows: List[Dict[str, Any]]) -> str:
    """The medicine's line plus the schedule / duration lines written under it, up to the next medicine."""
    src = _source_row(med, rows)
    if src is None:
        return med.get("as_written") or med.get("read_as") or ""
    i = next((k for k, r in enumerate(rows) if r is src), None)
    if i is None:
        return src["text"]
    parts = [src["text"]]
    for r in rows[i + 1:i + 4]:
        if starts_entry(r["text"]) or ON_LINE.match(r["text"]):
            break
        parts.append(r["text"])
    return " ".join(parts)


OR_END = re.compile(r"(?i)[\s(]\(?or\)?\s*$")
OCR_FIX_SIMILAR = 0.7


def join_or_lines(vision_meds: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """"2) Tab. Clonazepam (or)" + next line "Lonazep / Clonotril 2mg" is ONE medicine with alternative names."""
    out: List[Dict[str, Any]] = []
    for v in vision_meds:
        prev = out[-1] if out else None
        if prev is not None and OR_END.search(prev.get("line") or prev["name"]):
            prev = dict(prev)
            prev["name"] = f'{prev["name"]} / {v["name"]}'
            for k in ("strength", "form", "dose", "duration"):
                prev[k] = prev.get(k) or v.get(k)
            prev["line"] = f'{prev.get("line") or ""} {v.get("line") or ""}'.strip()
            out[-1] = prev
            continue
        out.append(v)
    return out


def ocr_corrected(vision_meds: List[Dict[str, Any]], med_rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """A name the vision model read that the dictionary does not know exactly, where the OCR line has a lookalike
    word that IS an exact dictionary brand, takes the OCR word: OCR "Lonazep" (clonazepam) beats vision "Lorazep"
    (would match Lorzep, lorazepam). Exact OCR letters are better evidence than a model's guess at handwriting."""
    from .medicine_db import get_index, match_medicine, split_names
    index = get_index()
    if index is None:
        return vision_meds
    words = {w for r in med_rows for w in re.findall(r"[A-Za-z]{4,}", r["text"])}
    exact = lambda n: (lambda m: m["match_status"] == "matched" and (m["match_score"] or 0) >= 99)(
        match_medicine(n, None, index))
    out = []
    for v in vision_meds:
        parts = split_names(v["name"]) or [v["name"]]
        fixed = []
        for p in parts:
            near = sorted(((SequenceMatcher(None, p.lower(), w.lower()).ratio(), w) for w in words
                           if w.lower() != p.lower()), reverse=True)
            near = [w for s, w in near if s >= OCR_FIX_SIMILAR]
            if near and not exact(p):
                p = next((w for w in near if exact(w)), p)
            fixed.append(p)
        if fixed != parts:
            v = {**v, "name": " / ".join(dict.fromkeys(fixed))}
        out.append(v)
    return out


# Short names doctors write for a generic, which the brand dictionary would otherwise fuzzy-match to an unrelated
# brand ("TT" -> "Tmt 40mg"). The whole name only, and after merge_vision, so "Tetanus Toxoid" is never paired
# with an unrelated OCR line by spelling.
ABBREVIATIONS = {"tt": "Tetanus Toxoid", "pcm": "Paracetamol"}


def _abbreviation(name: str, form: Optional[str] = None) -> Optional[str]:
    """The full name for a short written name ("TT", "Inj. TT 0.5cc", "PCM"), else None. A handwritten "TT" is often
    read "IT"; no injection is called IT, so an injection "IT" is taken as TT."""
    low = (name or "").lower()
    key = re.sub(r"^(?:inj|tab|tb|cap)\b\.?|\d+(?:\.\d+)?\s*(?:cc|ml|mg)?\b|[\s.]", "", low)
    if key == "it" and ((form or "").lower().startswith("inj") or low.startswith("inj")):
        key = "tt"
    return ABBREVIATIONS.get(key)


def confirm_unclear(m: Dict[str, Any]) -> None:
    """A name only the vision model read, on a line it said was unclear: the dictionary hit is a guess at a guess
    ("Cefix" for an unreadable line), so the person confirms it instead of seeing "Matched"."""
    from .medicine_db import chosen_product
    if (m.pop("vision_unsure", False) and "prescription line" not in (m.get("evidence") or [])
            and m.get("match_status") in ("matched", "known_brand")):
        m["suggested_name"] = m.get("suggested_name") or chosen_product(m)
        m["match_status"] = "verify"
        m["notes"] = [*(m.get("notes") or []), "The handwriting on this line is unclear. Check the name "
                      "with your doctor or pharmacist."]
    if m.get("variant_mismatch") and not m.get("suggested_name"):
        m["suggested_name"] = chosen_product(m)   # "Chymoral t" -> suggest "Chymoral Forte Tablet"


def expand_abbreviation(m: Dict[str, Any]) -> None:
    full = _abbreviation(m.get("name") or "", m.get("form"))
    if full:
        m["alternatives"] = list(dict.fromkeys([m["name"], *(m.get("alternatives") or [])]))
        m["name"] = full


def merge_vision(meds: List[Dict[str, Any]], vision_meds: List[Dict[str, Any]],
                 med_rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Add the vision model's reading to the on-device medicines.
    Same medicine (name, or the OCR line it came from, >= VISION_SAME): evidence "vision model"; the vision name is
    tried first and the OCR name stays as an alternative, so the dictionary match picks the better reading.
    New medicine: evidence ["vision model"] only, "name" to check; it is kept later only if the dictionary knows it."""
    from .extract import grounding_score
    vision_meds = ocr_corrected(join_or_lines(vision_meds), med_rows)
    used = set()
    for v in vision_meds:
        if _abbreviation(v["name"], v.get("form")):
            # "TT" is too short to fuzzy-pair or to pass _name_like: same entry only if OCR read the same abbreviation
            same = next((k for k, m in enumerate(meds) if k not in used and _abbreviation(m.get("name") or "", m.get("form")) == _abbreviation(v["name"], v.get("form"))), None)
            if same is not None:
                used.add(same)
                meds[same].setdefault("evidence", []).append("vision model")
            else:
                meds.append({"name": v["name"], "alternatives": [], "checks": ["name"], "strength": v.get("strength"),
                             "form": v.get("form"), "as_written": None, "vision_line": v.get("line"),
                             "confidence": 0.6 if v.get("legible") else 0.4, "evidence": ["vision model"],
                             "vision_unsure": not v.get("legible")})
            continue
        if not _name_like(v["name"]):
            continue
        best, best_score = None, 0.0
        for k, m in enumerate(meds):
            if k in used:
                continue
            names = [m.get("name") or "", *(m.get("alternatives") or [])]
            score = max(max(SequenceMatcher(None, v["name"].lower(), n.lower()).ratio() for n in names),
                        grounding_score(v["name"], m.get("as_written") or ""))
            if score > best_score:
                best, best_score = k, score
        if best is not None and best_score >= VISION_SAME:
            used.add(best)
            m = meds[best]
            if v["name"].lower() != (m.get("name") or "").lower():
                m["alternatives"] = list(dict.fromkeys([v["name"], m.get("name") or "", *(m.get("alternatives") or [])][1:]))
                m["name"] = v["name"]
            m.setdefault("evidence", []).append("vision model")
            m["strength"] = m.get("strength") or v.get("strength")
            # the form written on the OCR line ("Tab zocalm 5mg") beats the vision model's guess ("syrup")
            from .medicine_db import parse_form
            m["form"] = m.get("form") or parse_form(m.get("as_written") or "") or v.get("form")
            continue
        if any(SequenceMatcher(None, v["name"].lower(), (m.get("name") or "").lower()).ratio() >= 0.85 for m in meds):
            continue
        meds.append({"name": v["name"], "alternatives": [], "checks": ["name"], "strength": v.get("strength"),
                     "form": v.get("form"), "as_written": None, "vision_line": v.get("line"),
                     "confidence": 0.6 if v.get("legible") else 0.4, "evidence": ["vision model"],
                     "vision_unsure": not v.get("legible")})
    return meds


class PrescriptionPipeline:
    def __init__(self, ocr: Optional[OCREngine] = None, ner: Optional[BioBERTNER] = None,
                 steps=PRESCRIPTION_STEPS, vision: Optional[bool] = None) -> None:
        # Cloud vision on the medicine crop: on by default with the real OCR engine and an API key. Off when a test
        # injects its own OCR (unless asked for), and off with PRESCRIPTION_VISION=0.
        self.vision = (ocr is None) if vision is None else vision
        self.ocr = ocr or default_engine()
        self.ner = ner or default_ner()
        self.steps = tuple(steps)

    def run(self, image) -> PrescriptionResult:
        t0 = time.perf_counter()
        timings: Dict[str, int] = {}
        rid = uuid.uuid4().hex[:12]
        bgr, info = preprocess(image, self.steps)
        timings["preprocess_ms"] = int((time.perf_counter() - t0) * 1000)
        ocr = self.ocr.read(bgr, hindi=True, profile="prescription",
                            preprocessing="+".join(self.steps))
        timings["ocr_ms"] = ocr.get("ms", 0)
        # Handwritten pages are especially sensitive to shadows and faint ink.  Do
        # not pay for extra passes on normal images; retry only when the first OCR
        # result has no medicine-section evidence.  The alternatives are local
        # image transforms, not guesses, and the selected OCR still goes through
        # the same redaction and grounding checks below.
        if ocr.get("ok"):
            initial_rows, _ = lines_for_ai(ocr.get("rows") or [])
        else:
            initial_rows = []
        if not initial_rows:
            best = ocr
            best_score = self._ocr_evidence(best)
            for name, variant in prescription_variants(bgr):
                candidate = self.ocr.read(variant, hindi=True, profile="prescription",
                                          preprocessing="+".join(self.steps) + "+" + name)
                score = self._ocr_evidence(candidate)
                if score > best_score:
                    best, best_score = candidate, score
            if best is not ocr:
                ocr = best
                timings["ocr_ms"] = int(timings["ocr_ms"] + best.get("ms", 0))
        rows = ocr["rows"]
        if ocr["ok"]:
            # Phase 2A: rebuild visual rows from the OCR boxes, arbitrate their candidate readings,
            # and keep low-information boxes as evidence instead of medicine text.
            t = time.perf_counter()
            rows, layout_stats = reconstruct_rows(ocr.get("boxes") or rows, bgr.shape[1], normalize=fix_ocr)
            recovered = self._recover_missed_lines(bgr, ocr, rows)
            if recovered:
                ocr = {**ocr, "boxes": ocr["boxes"] + recovered}
                rows, layout_stats = reconstruct_rows(ocr["boxes"], bgr.shape[1], normalize=fix_ocr)
                timings["recover_ms"] = int((time.perf_counter() - t) * 1000)
            timings["layout_ms"] = layout_stats["layout_ms"]
            timings["arbitration_ms"] = layout_stats["arbitration_ms"]
            timings["group_ms"] = layout_stats["group_ms"]
        base = dict(id=rid, preprocessing=info["steps"], ocr_engine=self.ocr.name)
        if not ocr["ok"]:
            timings["total_ms"] = int((time.perf_counter() - t0) * 1000)
            return PrescriptionResult(**base, status="unreadable", message=UNREADABLE, timings=timings,
                                      review_notes=[UNREADABLE])
        med_rows, withheld = lines_for_ai(rows)
        med_rows = split_merged_entries(med_rows)
        sent = {id(r.get("_src", r)) for r in med_rows}
        ocr_lines = [OcrLine(text=r["raw"], confidence=r["confidence"], sent_to_ai=id(r) in sent) for r in rows]
        ocr_text = "\n".join(r["text"] for r in med_rows)
        raw_text = "\n".join(r["raw"] for r in med_rows)   # numbers are checked against what was actually read
        notes: List[str] = [PRIVACY_NOTE]
        status, message = "ok", None
        meds: List[Dict[str, Any]] = []
        taking: List[str] = []
        if not med_rows:
            notes.append(NO_MEDICINE_LINES)
            status, message = "no_medicines", NO_MEDICINE_LINES
        else:
            t = time.perf_counter()
            meds, taking = self._ensemble(med_rows)
            timings["ner_ms"] = int((time.perf_counter() - t) * 1000)
        vis: Dict[str, Any] = {"ok": False, "medicines": []}
        if med_rows and self.vision and rx_vision.enabled():
            t = time.perf_counter()
            vis = rx_vision.read_medicines(bgr, med_rows)
            timings["ai_ms"] = int((time.perf_counter() - t) * 1000)
            if vis["ok"]:
                notes[0] = VISION_NOTE.format(model=f"{vis['provider']} {vis['model']}")
                meds = merge_vision(meds, vis["medicines"], med_rows)
            else:
                notes.append(VISION_DOWN)
        notes += ground(meds, ocr_text)
        for m in meds:
            mark_checks(m, med_rows, raw_text)
            m.pop("block", None)
            if m.get("as_written") is None and m.get("vision_line"):
                m["as_written"] = m["vision_line"]          # a line the on-device OCR missed, as the vision model read it
        for m in meds:
            expand_abbreviation(m)
        t = time.perf_counter()
        matched, match_notes = match_all(meds) if meds else ([], [])
        timings["match_ms"] = int((time.perf_counter() - t) * 1000)
        notes += match_notes
        # A name only BioBERT found is kept only when the drug dictionary confirms it: a confident brand match, or a
        # generic name spelt like one of the product's ingredients ("Levofloxacm" ~ levofloxacin). Otherwise a word
        # like "TDS" could be turned into an unrelated product.
        matched = [m for m in matched if m.get("evidence") != ["BioBERT"] or ner_confirmed(m)]
        if vis["ok"]:
            # A name only the vision model read must be in the drug dictionary (it can't be checked against the OCR).
            # When the vision model read the section, an OCR-only name that the dictionary doesn't know is OCR noise.
            matched = [m for m in matched if m.get("match_status") != "unmatched"
                       or ("vision model" in (m.get("evidence") or []) and "prescription line" in m["evidence"])
                       or (not vis["medicines"] and "vision model" not in (m.get("evidence") or []))]
            # When the vision model listed medicines, an OCR-only name it did not read and the dictionary does not
            # confirm is usually noise or a second misreading of a medicine already listed. Left out, but named.
            unconfirmed = [m for m in matched if vis["medicines"] and "vision model" not in (m.get("evidence") or [])
                           and m.get("match_status") not in ("matched", "known_brand")
                           and not (m.get("variant_mismatch") and (m.get("match_score") or 0) >= 95)]
            if unconfirmed:
                matched = [m for m in matched if all(m is not u for u in unconfirmed)]
                notes.append(VISION_LEFT_OUT.format(lines="; ".join(
                    f'"{m.get("as_written") or m.get("name")}"' for m in unconfirmed)))
        for m in matched:
            m.pop("vision_line", None)
            confirm_unclear(m)
        for m in matched:
            if "BioBERT" in (m.get("evidence") or []) and m.get("match_status") != "matched":
                note = generic_rescue(m, medicine_block(m, med_rows))
                if note:
                    notes.append(note)
            if m.get("match_status") in ("matched", "known_brand"):
                m.setdefault("evidence", []).append("drug dictionary")
            m["composition"] = composition_of(m)
            if not m.get("strength"):
                # "Serta 50": a bare number in the name that is the product's own strength
                bare = re.search(r"\b(\d+(?:\.\d+)?)\b", m.get("read_as") or m.get("name") or "")
                if bare and m.get("composition") and re.search(
                        r"\(\s*" + re.escape(bare.group(1)) + r"\s*(mg|mcg|g|ml|iu)\b", m["composition"], re.I):
                    m["strength"] = bare.group(1) + re.search(r"\(\s*" + re.escape(bare.group(1))
                                                              + r"\s*(mg|mcg|g|ml|iu)", m["composition"], re.I).group(1).lower()
            block = medicine_block(m, med_rows)
            if not m.get("strength"):
                # written on the line below ("Tab Dothepin / Prothiaden" | "① 75mg"): accepted only when it is
                # the only strength there AND the product (or a candidate) is sold in it
                found = {a + u.lower() for a, u in STRENGTH.findall(block)}
                sold = " ".join([m.get("composition") or ""] + [c.get("composition") or "" for c in m.get("candidates") or []])
                if len(found) == 1:
                    st = next(iter(found))
                    num = re.match(r"[\d.]+", st).group(0)
                    if re.search(r"\(\s*" + re.escape(num) + r"\s*(?:mg|mcg|g|ml|iu)", sold, re.I):
                        m["strength"] = st
            m["dosage"] = normalize_dosage(block, m.get("form"))
            m["dosage_checks"] = validate_dosage(m, m["dosage"])
        t = time.perf_counter()
        for m, rx in zip(matched, rxnorm_map_all([(m.get("composition"), m["dosage"].get("form")) for m in matched])):
            m["rxnorm"] = rx
        timings["rxnorm_ms"] = int((time.perf_counter() - t) * 1000)

        # Diagnoses and allergies come from the whole page (it never leaves this computer).
        t = time.perf_counter()
        all_text = [str(r.get("text") or "") for r in rows if str(r.get("text") or "").strip()]
        dx = diagnoses(all_text, self.ner)
        allergy = allergies(all_text, self.ner)
        alerts = cross_check(matched, allergy)
        timings["clinical_ms"] = int((time.perf_counter() - t) * 1000)
        if any(a["level"] == "conflict" for a in alerts):
            notes.insert(0, "Allergy warning: a medicine on this prescription may clash with an allergy written on it.")
        if any("strength" in (m.get("checks") or []) for m in matched):
            notes.append("Strengths marked “check” were hard to read. Compare them with the prescription.")
        if med_rows and not meds and status == "ok":
            notes.append(NO_MEDICINE_LINES)
        timings["total_ms"] = int((time.perf_counter() - t0) * 1000)
        payload = dict(medicines=matched, diagnoses=dx, allergies=allergy)
        result = PrescriptionResult(
            **base, status=status, message=message,
            medicines=[MedicineItem(**m) for m in matched], already_taking=taking,
            diagnoses=dx, allergies=allergy, allergy_alerts=alerts,
            fhir=fhir.build(payload), review_status="draft",
            reader={"ocr": self.ocr.name, "ner": self.ner.describe(), "drug_dictionary": "Indian Medicine Dataset (254k)",
                    "codes": ["RxNorm (NLM RxNav)", "ICD-10-CM FY2027 (CDC)"],
                    "llm": f"{vis['provider']}:{vis['model']}" if vis["ok"] else None},
            review_notes=list(dict.fromkeys(notes)),
            ai={"provider": vis["provider"], "model": vis["model"], "ms": vis.get("ms"), "sent": "medicine-section crop",
                "crop": list(vis["crop"])} if vis["ok"] else None,
            ocr_lines=ocr_lines, lines_sent_to_ai=len(med_rows) if vis["ok"] else 0,
            lines_kept_private=len(rows) - (len(med_rows) if vis["ok"] else 0), timings=timings)
        log.info("Prescription %s: %d medicine(s), %d diagnosis, allergies=%s, %d ms", rid, len(matched), len(dx),
                 allergy["status"], timings["total_ms"])
        return result

    def _ensemble(self, med_rows: List[Dict[str, Any]]):
        """Medicines from three independent signals. Each medicine lists its evidence."""
        meds, taking = basic_medicines(med_rows)               # 1a. strict rule: form word + strong match
        meds += supplement_layout_candidates(meds, med_rows)   # 1b. medicine-like rows with a dose
        for m in meds:
            src = _source_row(m, med_rows)
            m.setdefault("as_written", src["text"] if src else None)
        for c in list_rows(med_rows):                          # 1c. every other row with medicine evidence
            if any(m.get("as_written") == c["as_written"] for m in meds):
                continue                                       # that row already gave a medicine
            if any(SequenceMatcher(None, c["name"].lower(), (m.get("name") or "").lower()).ratio() >= 0.85 for m in meds):
                continue
            meds.append(c)
        kept = []
        for m in meds:
            alt = plain_word_name(m.get("name") or "", m.get("as_written") or "")
            if alt == "":
                continue            # "Tooth Bleaching & BD", "Headache x 3 days": not a medicine
            if alt:
                m["name"] = alt
            kept.append(m)
        meds = kept
        for m in meds:
            m["evidence"] = ["prescription line"]
            line = m.get("as_written") or (_source_row(m, med_rows) or {}).get("text") or ""
            if not m.get("strength"):
                found = {a + u.lower() for a, u in STRENGTH.findall(line)}
                if len(found) == 1:              # exactly one strength on the medicine's own line
                    m["strength"] = found.pop()
            m["name"] = with_bare_strength(m.get("name") or "", line, m.get("strength"))
        texts = [r["text"] for r in med_rows]
        for row, ents in zip(med_rows, self.ner.drugs(texts)):   # 2. BioBERT drug NER
            if ON_LINE.match(row["text"]):
                continue
            for e in ents:
                word = e["text"]
                if NOT_A_DRUG.fullmatch(word) or len(re.sub(r"[^A-Za-z]", "", word)) < 4 or not _name_like(word):
                    continue
                same = next((m for m in meds if word.lower() in (m.get("name") or "").lower()
                             or (m.get("name") or "").lower().split()[0] in word.lower()), None) if meds else None
                if same is not None:
                    if "BioBERT" not in same["evidence"]:
                        same["evidence"].append("BioBERT")
                    continue
                if _is_duplicate(word, meds):
                    continue
                strength = STRENGTH.search(row["text"][e["end"]:e["end"] + 25])
                meds.append({"name": word, "alternatives": [], "checks": ["name"], "as_written": row["text"],
                             "strength": (strength.group(1) + strength.group(2).lower()) if strength else None,
                             "confidence": e["score"], "evidence": ["BioBERT"]})
        return meds, taking

    MAX_RECOVERY_STRIPS = 3
    STRIP_PAD = 20

    def _recover_missed_lines(self, bgr, ocr: Dict[str, Any], rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Re-read the strip above an orphan schedule line (see missed_line_gaps). The detector sometimes skips a
        whole handwritten line on a full page but finds it in a narrow strip. Only medicine-style lines ("Tab. X",
        "1) X") are added; they then go through the same redaction, AI and grounding as every other line."""
        if ocr.get("rotated") or not ocr.get("boxes"):
            return []    # box coordinates are in the turned image; the strip would be cut from the wrong place
        import cv2
        out: List[Dict[str, Any]] = []
        for y0, y1 in missed_line_gaps(rows)[: self.MAX_RECOVERY_STRIPS]:
            top, bottom = max(0, int(y0)), min(bgr.shape[0], int(y1) + 1)
            if bottom - top < 8:
                continue
            pad = self.STRIP_PAD
            strip = cv2.copyMakeBorder(bgr[top:bottom], pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(255, 255, 255))
            read = self.ocr.read(strip, hindi=False, profile="prescription",
                                 preprocessing="+".join(self.steps) + "+strip")
            for b in read.get("boxes") or []:
                if not MEDICINE_START.search(b["text"]):
                    continue
                x0, by0, x1, by1 = b["box"]
                out.append({**b, "id": f"S{len(out) + 1}",
                            "box": [x0 - pad, by0 - pad + top, x1 - pad, by1 - pad + top]})
        if out:
            log.info("Recovered %d line(s) the detector missed: %s", len(out), [b["text"] for b in out])
        return out

    @staticmethod
    def _ocr_evidence(ocr: Dict[str, Any]) -> tuple:
        """Rank OCR alternatives by prescription-like evidence, not medicine names."""
        rows = ocr.get("rows") or []
        text = "\n".join(str(r.get("text") or "") for r in rows)
        # These are format clues only.  Medicine names are deliberately not used,
        # so the fallback cannot favour a database name or invent a row.
        markers = len(re.findall(r"(?:\b(?:tab|cap|syp|inj|drop|cream|ointment)\b|(?:^|\n)\s*\d\s*[).])",
                                text, re.I))
        strengths = len(re.findall(r"\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g|iu)\b", text, re.I))
        schedules = len(re.findall(r"\b\d\s*[-–—]\s*\d\s*[-–—]\s*\d\b|\b(?:OD|BD|TDS|QID|SOS|HS)\b",
                                  text, re.I))
        rows_with_text = sum(bool(str(r.get("text") or "").strip()) for r in rows)
        confidence = sum(float(r.get("confidence") or 0) for r in rows)
        return (markers * 100 + strengths * 20 + schedules * 20, rows_with_text, confidence)
