"""GeminiPrescriptionPipeline: the existing PrescriptionPipeline with Gemini as its cloud vision reader.

Nothing in model/prescription is changed. During run() the pipeline module's ``rx_vision`` reader is swapped for
GeminiReader below (under a lock, restored afterwards). Only the medicine-section crop is sent, as before.
If Gemini fails, the existing Groq/OpenRouter reader is used; if the whole run fails, the plain pipeline runs.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from typing import Any, Dict, List

from model.prescription import pipeline as rx_pipeline
from model.prescription import vision as rx_vision
from model.prescription.pipeline import PrescriptionPipeline

from . import client
from .simplify import gemini_result

log = logging.getLogger("prescription.gemini")
_swap_lock = threading.Lock()


def engine() -> str:
    """"gemini" or "ocr". PRESCRIPTION_ENGINE wins; otherwise gemini when a Gemini key is set."""
    chosen = os.getenv("PRESCRIPTION_ENGINE", "").strip().lower()
    if chosen in ("gemini", "ocr"):
        return chosen
    return "gemini" if client.api_key() else "ocr"


class GeminiReader:
    """Same interface as model.prescription.vision (enabled, read_medicines, plus whatever else is used)."""

    def __getattr__(self, name):            # medicine_crop, parse, SYSTEM ... come from the existing module
        return getattr(rx_vision, name)

    @staticmethod
    def enabled() -> bool:
        return bool(client.api_key()) or rx_vision.enabled()

    @staticmethod
    def read_medicines(image_bgr, med_rows: List[Dict[str, Any]]) -> Dict[str, Any]:
        """{"ok", "medicines", "provider", "model", "ms", "crop", "reason"}. Never raises."""
        if client.api_key():
            crop = rx_vision.medicine_crop(image_bgr, med_rows)
            if crop is None:
                return {"ok": False, "medicines": [], "reason": "medicine section not found; nothing sent"}
            img, rect = crop
            t = time.perf_counter()
            try:
                data = client.read_image(img)
                meta = data.get("_meta") or {}
                return {"ok": True, "medicines": rx_vision.parse(data), "provider": meta.get("vlm_provider"),
                        "model": meta.get("vlm_model"), "ms": round((time.perf_counter() - t) * 1000),
                        "crop": rect, "reason": None}
            except Exception as exc:          # never break the run: fall back to the existing reader
                log.warning("Gemini failed (%s); using the existing vision reader", exc)
        return rx_vision.read_medicines(image_bgr, med_rows)


class GeminiPrescriptionPipeline(PrescriptionPipeline):
    def run(self, image):
        with _swap_lock:
            original = rx_pipeline.rx_vision
            rx_pipeline.rx_vision = GeminiReader()
            try:
                return gemini_result(super().run(image))
            except Exception as exc:
                log.warning("Gemini pipeline failed (%s); running the standard pipeline", type(exc).__name__)
            finally:
                rx_pipeline.rx_vision = original
        return super().run(image)
