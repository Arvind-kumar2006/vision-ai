"""PrescriptionService: runs the prescription pipeline, one photo at a time, and holds drafts for review.

Human-in-the-loop (PDF: "Human-in-the-loop review"): every result is a draft. The person confirms, edits or
removes each medicine, diagnosis and allergy (POST /api/prescription/{id}/review); only then is the FHIR Bundle
marked reviewed. Drafts are kept in memory for up to an hour, never written to disk.
"""
from __future__ import annotations

import logging
import sys
import threading
import time
from collections import OrderedDict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from PIL import Image

from ..config import BACKEND_ROOT

if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from model.prescription import fhir  # noqa: E402
from model.prescription.clinical import cross_check  # noqa: E402
from model.prescription.dosage import normalize as normalize_dosage, validate as validate_dosage  # noqa: E402
from model.prescription.medicine_db import get_index  # noqa: E402
from model.prescription.pipeline import PrescriptionPipeline  # noqa: E402
from model.prescription_fallBack import GeminiPrescriptionPipeline, engine as rx_engine  # noqa: E402
from model.prescription.rxnorm import map_all as rxnorm_map_all  # noqa: E402
from model.prescription.schemas import PrescriptionResult  # noqa: E402

log = logging.getLogger("backend.prescription")

TTL_S = 3600
MAX_DRAFTS = 50


class ReviewError(ValueError):
    pass


class PrescriptionService:
    def __init__(self, pipeline: Optional[PrescriptionPipeline] = None) -> None:
        index = get_index()   # medicine dataset, loaded once (cached index, ~1 s)
        self.medicine_db = f"{len(index.rows)} medicines, {len(index.known)} known brands" if index else "unavailable"
        # Demo mode: Gemini reads the handwriting (PRESCRIPTION_ENGINE=gemini, or a GEMINI_API_KEY is set).
        # PRESCRIPTION_ENGINE=ocr goes back to the standard pipeline. See model/prescription_fallBack.
        if pipeline is None and rx_engine() == "gemini":
            self.pipeline = GeminiPrescriptionPipeline()
            log.info("prescription engine: Gemini")
        else:
            self.pipeline = pipeline or PrescriptionPipeline()
        self._run_lock = threading.Lock()
        self._drafts: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
        self._lock = threading.Lock()
        if pipeline is None and self.pipeline.ner.available:
            # BioBERT takes ~10 s to load: do it now, in the background, not on the first photo
            threading.Thread(target=self._warm_up, daemon=True).start()

    def _warm_up(self) -> None:
        try:
            self.pipeline.ner.drugs(["Tab Paracetamol 500 mg"])
            self.pipeline.ner.diseases(["Dx: fever"])
        except Exception as exc:
            log.warning("BioBERT warm-up failed: %s", exc)

    @property
    def ready(self) -> bool:
        return self.pipeline.ocr.available

    @property
    def status(self) -> str:
        return "ready" if self.ready else "unavailable"

    @property
    def error(self) -> Optional[str]:
        return self.pipeline.ocr.error

    def analyze(self, image: Image.Image) -> PrescriptionResult:
        with self._run_lock:   # one OCR run at a time
            result = self.pipeline.run(image)
        if result.status == "ok":
            with self._lock:
                self._drafts[result.id] = {"created": time.time(), "result": result.model_dump()}
                self._prune()
        return result

    def _prune(self) -> None:
        now = time.time()
        for rid in [k for k, v in self._drafts.items() if now - v["created"] > TTL_S]:
            self._drafts.pop(rid, None)
        while len(self._drafts) > MAX_DRAFTS:
            self._drafts.popitem(last=False)

    def review(self, rid: str, edits: Dict[str, Any]) -> PrescriptionResult:
        """Apply the person's decisions and return the reviewed result with its final FHIR Bundle.

        edits = {"medicines": [{"index", "remove"?, "name"? (one of the candidates), "dosage"? (text as written)}],
                 "diagnoses": [{"index", "remove"?}], "allergies": [{"index", "remove"?}], "allergy_add"?: [str]}
        """
        with self._lock:
            self._prune()
            draft = self._drafts.get(rid)
            if draft is None:
                raise KeyError(rid)
            data = draft["result"]
        meds: List[Dict[str, Any]] = [dict(m) for m in data["medicines"]]
        for e in edits.get("medicines") or []:
            i = int(e.get("index", -1))
            if not 0 <= i < len(meds):
                raise ReviewError(f"No medicine number {i}.")
            m = meds[i]
            if e.get("remove"):
                m["removed"] = True
                continue
            if e.get("name") and e["name"] != (m.get("suggested_name") or m.get("name")):
                cand = next((c for c in m.get("candidates") or [] if c["name"] == e["name"]), None)
                if cand is None:
                    raise ReviewError("Pick one of the medicines offered for this line.")
                m["suggested_name"], m["composition"] = cand["name"], cand.get("composition")
                m["rxnorm"] = rxnorm_map_all([(m["composition"], (m.get("dosage") or {}).get("form"))])[0]
            if e.get("dosage") is not None:
                m["dosage"] = normalize_dosage(str(e["dosage"])[:300], (m.get("dosage") or {}).get("form"))
            m["match_status"] = "matched"            # a person confirmed it
            m["dosage_checks"] = validate_dosage(m, m.get("dosage") or {})
        for key in ("diagnoses",):
            items = [dict(d) for d in data.get(key) or []]
            for e in edits.get(key) or []:
                i = int(e.get("index", -1))
                if 0 <= i < len(items) and e.get("remove"):
                    items[i]["removed"] = True
            data = {**data, key: items}
        allergy = dict(data.get("allergies") or {"status": "not_written", "items": []})
        items = [dict(a) for a in allergy.get("items") or []]
        for e in edits.get("allergies") or []:
            i = int(e.get("index", -1))
            if 0 <= i < len(items) and e.get("remove"):
                items[i]["removed"] = True
        for text in edits.get("allergy_add") or []:
            text = str(text).strip()[:60]
            if text:
                from model.prescription.clinical import _class_of, _is_member
                items.append({"substance": text, "class": _class_of(text) or _is_member(text), "source": "added by reviewer"})
        allergy = {"status": "found" if any(not a.get("removed") for a in items) else allergy.get("status"), "items": items}
        kept = [m for m in meds if not m.get("removed")]
        alerts = cross_check(kept, {"items": [a for a in items if not a.get("removed")]})
        reviewed = {**data, "medicines": meds, "allergies": allergy, "allergy_alerts": alerts,
                    "review_status": "reviewed", "reviewed_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        reviewed["fhir"] = fhir.build(reviewed, reviewed=True)
        result = PrescriptionResult(**reviewed)
        with self._lock:
            self._drafts[rid] = {"created": draft["created"], "result": result.model_dump()}
        return result
