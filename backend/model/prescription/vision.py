"""Cloud vision reader for the medicine section of a prescription (optional, step 4).

Why: on handwritten pages the OCR misreads or skips medicine names ("Las|x" for Lasix, "Pan 40" skipped). A vision
model reads handwriting much better. To keep the page private, only a CROP of the medicine section is sent: the rows
that ``lines_for_ai`` kept (no header, no patient block, no doctor's signature), padded by a few line heights so a
line the OCR skipped is still inside.

Providers: the same chain as the food-label reader (Groq qwen/qwen3.8-27b, then OpenRouter free vision models), see
``model.product_label.vlm_extractor.providers``. Nothing heavy runs on this computer.

The vision model is ONE more signal, not the answer: its names go through the same grounding, drug dictionary and
review rules as the OCR names (pipeline.py). If no key is set, PRESCRIPTION_VISION=0, or every provider is busy,
the pipeline runs OCR-only exactly as before.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2

from model.common.llm import AIBusy
from model.product_label import vlm_extractor

log = logging.getLogger("prescription.vision")

SYSTEM = """You read a cropped photo of the medicine section of a doctor's prescription (often handwritten, often
Indian brand names) and copy the medicines into JSON.
Return ONLY one JSON object: {"medicines": [{"name": ..., "strength": ..., "form": ..., "dose": ..., "duration": ...,
"line": ..., "legible": ...}]}
- name: the medicine name exactly as written (brand or generic), without the form word. Fix only obvious letter
  shapes; never replace it with a different medicine you think is more likely.
- strength: as written ("40 mg", "650", "5 ml"), else null. form: tablet / capsule / syrup / injection / drops /
  cream / gel / ointment / mouthwash / powder ... as written ("Tab" -> tablet), else null.
- dose: the schedule as written ("1-0-1", "BD", "after food"), else null. duration: as written ("x 5 days"), else null.
- line: the whole line as you read it.
- legible: true if you can clearly read the name, false if you are guessing.
One entry per medicine, in the written order. Do NOT include tests/investigations (CBC, X-ray), advice, diagnoses,
complaints, the doctor's or patient's details. If the crop has no medicines, return {"medicines": []}.
How to read the page:
- Go line by line from top to bottom and do not skip any line. Doctors often number the medicines (1, 2, 3 or
  circled numbers): every number is one entry, so return one entry per number and check that none is missing.
- An entry can be squeezed in at the right end of another line or between lines (a later number written beside an
  earlier one): read it as its own entry.
- Short names are real medicines too: "Inj TT 0.5cc" (tetanus toxoid), "Tab PCM", "Inj B12". Keep the form word of
  each line with that line only; never move "Inj" or "Tab" from one line to another.
- If you can't read a name confidently, copy the letters you see and set legible to false; don't swap in a
  better-known brand."""

USER = "List the medicines written in this part of the prescription as JSON."

TOP_PAD_LINES = 1.5      # crop starts this many line heights above the first medicine row
BOTTOM_PAD_LINES = 3.0   # ... and ends this far below the last one (schedule lines, a final line the OCR skipped)


def enabled() -> bool:
    return os.getenv("PRESCRIPTION_VISION", "1").strip().lower() not in ("0", "false", "no", "off") \
        and bool(vlm_extractor.providers())


def _boxes(rows: List[Dict[str, Any]]) -> List[List[float]]:
    out = []
    for r in rows:
        src = r.get("_src", r)
        for b in [src.get("box"), *[x.get("box") for x in (src.get("boxes") or [])]]:
            if b and len(b) == 4 and b[3] > b[1] and b[2] > b[0]:
                out.append([float(v) for v in b])
    return out


def medicine_crop(image_bgr, med_rows: List[Dict[str, Any]]) -> Optional[Tuple[Any, Tuple[int, int, int, int]]]:
    """The medicine section: full page width, from just above the first medicine row to a few lines below the last.
    None when there are no medicine rows (then nothing is sent: the section can't be located safely)."""
    boxes = _boxes(med_rows)
    if not boxes:
        return None
    h, w = image_bgr.shape[:2]
    heights = sorted(b[3] - b[1] for b in boxes)
    lh = heights[len(heights) // 2]
    y0 = max(0, int(min(b[1] for b in boxes) - TOP_PAD_LINES * lh))
    y1 = min(h, int(max(b[3] for b in boxes) + BOTTOM_PAD_LINES * lh))
    if y1 - y0 < 8:
        return None
    return image_bgr[y0:y1, 0:w], (0, y0, w, y1)


def _clean(v: Any) -> Optional[str]:
    v = " ".join(str(v).split()) if v not in (None, "", [], {}) else ""
    return v if v and v.lower() not in ("null", "none", "n/a", "-") else None


def parse(data: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Any reasonable reply shape -> [{name, strength, form, dose, duration, line, legible}]."""
    items = data.get("medicines") if isinstance(data, dict) else None
    if items is None and isinstance(data, dict):
        items = next((v for v in data.values() if isinstance(v, list)), [])
    out = []
    for it in items or []:
        if isinstance(it, str):
            it = {"name": it}
        if not isinstance(it, dict):
            continue
        name = _clean(it.get("name") or it.get("medicine") or it.get("drug"))
        if not name:
            continue
        name = re.sub(r"(?i)^(tab|tabs|tablet|cap|caps|capsule|syp|syrup|inj|injection)\.?\s+", "", name).strip()
        legible = it.get("legible")
        out.append({"name": name, "strength": _clean(it.get("strength")), "form": _clean(it.get("form")),
                    "dose": _clean(it.get("dose") or it.get("frequency")), "duration": _clean(it.get("duration")),
                    "line": _clean(it.get("line")) or name,
                    "legible": legible if isinstance(legible, bool) else str(legible).lower() != "false"})
    return out


def _cache_path(url_bytes: bytes) -> Optional[Path]:
    d = os.getenv("PRESCRIPTION_VISION_CACHE", "").strip()
    if not d:
        return None
    return Path(d) / (hashlib.sha256(url_bytes).hexdigest()[:24] + ".json")


def read_medicines(image_bgr, med_rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    """{"ok", "medicines", "provider", "model", "ms", "crop", "reason"}. Never raises."""
    if not enabled():
        return {"ok": False, "medicines": [], "reason": "off or no vision key"}
    crop = medicine_crop(image_bgr, med_rows)
    if crop is None:
        return {"ok": False, "medicines": [], "reason": "medicine section not found; nothing sent"}
    img, rect = crop
    ok, buf = cv2.imencode(".png", img)
    cache = _cache_path(buf.tobytes() if ok else b"")
    if cache and cache.exists():
        data = json.loads(cache.read_text())
    else:
        t = time.perf_counter()
        try:
            data = vlm_extractor.extract_json(img, SYSTEM, USER)
        except AIBusy as exc:
            log.warning("prescription vision unavailable: %s", exc)
            return {"ok": False, "medicines": [], "reason": str(exc), "crop": rect}
        except Exception as exc:                      # never break the OCR path
            log.warning("prescription vision failed: %s", type(exc).__name__)
            return {"ok": False, "medicines": [], "reason": type(exc).__name__, "crop": rect}
        data.setdefault("_meta", {})["ms"] = round((time.perf_counter() - t) * 1000)
        if cache:
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(data))
    meta = data.get("_meta") or {}
    return {"ok": True, "medicines": parse(data), "provider": meta.get("vlm_provider"), "model": meta.get("vlm_model"),
            "ms": meta.get("ms") or meta.get("vlm_ms"), "crop": rect, "reason": None}
