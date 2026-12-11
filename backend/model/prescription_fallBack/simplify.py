"""Gemini engine only: clean up the result of the OCR pipeline and add a short JSON summary (result.simple).

When Gemini read the medicine section, the on-device OCR checks are not a fair test of its reading:
- "Not found in the text that was read" (in_ocr_text) compares Gemini's name with the OCR text, which often misreads
  the same handwriting; Gemini's names are already confirmed against the drug dictionary.
- "Handwriting read" is the OCR's own confidence, not Gemini's.
- "not written; N strengths exist" is shown as information, not as a reason for Low.
Medicines the OCR found but Gemini did not read keep their original checks.
"""
from __future__ import annotations

from typing import Any, Dict, List

from model.prescription.medicine_db import combined_confidence

OCR_ONLY_FACTORS = {"Name in the text read", "Handwriting read"}
READER = 0.95
NOT_FOUND_NOTE = "wasn’t found in the text that was read"
STATUS_WORDS = {"matched": "matched", "known_brand": "known brand", "verify": "check the name",
                "unmatched": "not in the medicine list"}


def _read_by_gemini(m) -> bool:
    return "vision model" in (m.evidence or [])


def _level(status: str, factors: List[Dict[str, Any]]) -> str:
    effects = [f.get("effect") for f in factors]
    if "bad" in effects:
        return "low"
    if status in ("matched", "known_brand") and all(e in ("good", "neutral") for e in effects):
        return "high"
    return "medium"


def _fix_medicine(m) -> None:
    m.in_ocr_text = True
    m.checks = []                       # "hard to read" marks come from the OCR's confidence, not from Gemini
    if m.strength and not any(ch.isdigit() for ch in m.strength):
        m.name = f"{m.name} {m.strength}"   # "Cemax" + "LS": a variant suffix, not a strength
        m.strength = None
    factors = []
    for f in m.confidence_factors or []:
        if f.get("factor") in OCR_ONLY_FACTORS:
            continue
        if f.get("factor") == "Strength" and str(f.get("value", "")).startswith("not written;"):
            f = {**f, "value": str(f["value"]).replace("not written;", "not written on the prescription;"),
                 "effect": "neutral"}
        elif f.get("factor") == "Strength" and not m.strength and f.get("effect") == "bad":
            f = {**f, "value": "not written", "effect": "neutral"}
        factors.append(f)
    factors.append({"factor": "Read by", "value": "Gemini", "effect": "good"})
    m.confidence_factors = factors
    m.confidence_level = _level(m.match_status, factors)
    m.reader_confidence = READER
    m.confidence = combined_confidence(READER, m.match_status, m.match_score, True)


def _simple_medicine(m) -> Dict[str, Any]:
    d = m.dosage or {}
    product = (m.candidates[0].name if m.candidates and m.match_status != "known_brand"
               else (m.known_brand.name if m.known_brand else None))
    return {
        "name": m.suggested_name or m.name,
        "as_written": m.read_as or m.as_written,
        "strength": m.strength,
        "form": m.form or d.get("form"),
        "dose": d.get("dose"),
        "times_per_day": d.get("frequency_per_day"),
        "schedule": d.get("slots"),
        "when": ", ".join(d.get("when") or []) or None,
        "duration": d.get("duration_text"),
        "how_to_take": d.get("text"),
        "product": product,
        "composition": m.composition,
        "uses": m.what_for,
        "status": STATUS_WORDS.get(m.match_status, m.match_status),
        "confidence": m.confidence_level,
        "check": [c.get("text") for c in (m.dosage_checks or []) if c.get("text")],
    }


def gemini_result(result):
    """Clean up a PrescriptionResult that Gemini read; anything else is returned unchanged."""
    if not result.ai or str(result.ai.get("provider") or "").lower() != "gemini":
        return result
    for m in result.medicines:
        if _read_by_gemini(m):
            _fix_medicine(m)
    result.review_notes = [n for n in result.review_notes if NOT_FOUND_NOTE not in n]
    result.review_notes = [
        n.replace(" Every name it read is checked against the text read on this computer and the medicine list.",
                  " Every name it read is checked against the medicine list.")
        for n in result.review_notes if not n.startswith("Not listed (the on-device reader")]
    if not any(m.checks for m in result.medicines):
        result.review_notes = [n for n in result.review_notes if "marked “check”" not in n]
    # "Read as 'panDixsd'; closest ..." about an OCR line that is not in the list any more
    listed = {(m.read_as or m.name).lower() for m in result.medicines}
    result.review_notes = [n for n in result.review_notes
                           if not (n.startswith("Read as '") and n.split("'")[1].lower() not in listed)]
    result.simple = {
        "engine": "gemini",
        "model": result.ai.get("model"),
        "medicines": [_simple_medicine(m) for m in result.medicines if not m.removed],
        "diagnoses": [d.get("text") for d in result.diagnoses if d.get("text")],
        "allergies": result.allergies.get("items") or [],
        "notes": [n for n in result.review_notes if not n.startswith("Only a crop")],
    }
    return result
