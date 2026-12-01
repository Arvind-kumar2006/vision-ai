"""Schema-less VLM label extraction (primary path).

The VLM returns whatever JSON it can extract from the label image - no fixed schema,
no required keys, no null-filled contract. rows.py / normalizer.py handle any shape.

Which model (cloud only, nothing heavy runs on this computer): Groq qwen/qwen3.8-27b first, then
OpenRouter free vision models, see ``providers()``. If all fail, the pipeline falls back to on-device
RapidOCR and says why.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import time
from typing import Any, Dict, List, Tuple

import cv2
from openai import OpenAI

from model.common.llm import AIBusy, parse_json_loose

log = logging.getLogger("product_label.vlm")

VLM_SYSTEM = """You read photos of food/product labels and copy what is printed into JSON.
Return ONLY one valid JSON object. There is NO fixed schema: choose keys and nesting that fit
this label, and omit anything that is not visible.

Be complete and faithful:
- nutrition: include EVERY row printed (energy, fats, sugars, added sugars, fibre, protein, salt,
  sodium, cholesterol, vitamins, minerals, anything else), with its unit, and say which column each
  value belongs to (per 100 g, per 100 ml, per serving ...). Keep %DV / %RI if printed.
- serving size and servings per pack exactly as printed.
- ingredients: the full list in printed order, including bracketed sub-ingredients and additive
  names/codes (INS / E numbers). Do not stop early.
- allergen statements ("contains", "may contain") as printed.
- anything else printed that matters (product name, brand, net quantity, storage, warnings).
Never invent or calculate values. Fix nothing except obvious character errors (O vs 0)."""

VLM_USER = "Copy everything printed on this label into JSON (your own keys and structure)."

GROQ_BASE_URL = "https://api.groq.com/openai/v1"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_GROQ_VISION_MODEL = "qwen/qwen3.8-27b"          # reads label photos in ~2 s (checked 2026-11-30)
DEFAULT_OPENROUTER_VISION_MODELS = "nvidia/nemotron-3.5-super-vl:free,google/gemma-4-26b-a4b-it:free"


def providers() -> List[Tuple[str, str, str, str]]:
    """[(provider, base_url, api_key, model)] in the order they are tried. Nothing runs on this computer.

    1. VLM_BASE_URL + VLM_MODEL (+ VLM_API_KEY): any OpenAI-compatible server, if set.
    2. Groq (GROQ_API_KEY): GROQ_VISION_MODEL, default qwen/qwen3.8-27b.
    3. OpenRouter (OPENROUTER_API_KEY): each of OPENROUTER_VISION_MODELS (free models only).
    VLM_PROVIDER_ORDER (e.g. "groq,openrouter") changes the order of 2 and 3.
    """
    out: List[Tuple[str, str, str, str]] = []
    base = os.getenv("VLM_BASE_URL", "").strip()
    if base and os.getenv("VLM_MODEL", "").strip():
        out.append(("custom", base, os.getenv("VLM_API_KEY", "").strip() or "none", os.getenv("VLM_MODEL").strip()))
    order = [p.strip().lower() for p in os.getenv("VLM_PROVIDER_ORDER", "groq,openrouter").split(",") if p.strip()]
    for name in order:
        if name == "groq":
            key = os.getenv("GROQ_API_KEY", "").strip()
            model = os.getenv("GROQ_VISION_MODEL", DEFAULT_GROQ_VISION_MODEL).strip()
            if key and model:
                out.append(("Groq", GROQ_BASE_URL, key, model))
        elif name == "openrouter":
            key = os.getenv("OPENROUTER_API_KEY", "").strip()
            models = os.getenv("OPENROUTER_VISION_MODELS", DEFAULT_OPENROUTER_VISION_MODELS)
            for model in (m.strip() for m in models.split(",")):
                if key and model.endswith(":free"):
                    out.append(("OpenRouter", OPENROUTER_BASE_URL, key, model))
    return out


def status() -> Dict[str, Any]:
    chain = providers()
    return {"configured": bool(chain), "models": [f"{p}:{m}" for p, _, _, m in chain],
            "reason": None if chain else "no vision model: add GROQ_API_KEY or OPENROUTER_API_KEY to backend/.env"}


def _data_url(image_bgr) -> str:
    ok, buf = cv2.imencode(".jpg", image_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    if not ok:
        raise ValueError("could not encode image")
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def _strip_fences(text: str) -> str:
    text = re.sub(r"<think>.*?</think>", "", text or "", flags=re.S).strip()
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, flags=re.S | re.I)
    if m:
        return m.group(1).strip()
    return text


def _resize(image_bgr):
    """Long side at most VLM_MAX_SIDE px: label text stays legible and the request stays small."""
    max_side = int(os.getenv("VLM_MAX_SIDE", "1600"))
    h, w = image_bgr.shape[:2]
    scale = max_side / max(h, w)
    return cv2.resize(image_bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else image_bgr


def _call(base: str, key: str, model: str, url: str, system: str = VLM_SYSTEM, user: str = VLM_USER) -> str:
    client = OpenAI(base_url=base, api_key=key, timeout=float(os.getenv("VLM_TIMEOUT_S", "60")), max_retries=0,
                    default_headers={"HTTP-Referer": "http://localhost", "X-Title": "Pehchaan"} if "openrouter" in base else None)
    response = client.chat.completions.create(
        model=model,
        temperature=0,
        max_tokens=int(os.getenv("VLM_MAX_TOKENS", "3000")),
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": [
                {"type": "text", "text": user},
                {"type": "image_url", "image_url": {"url": url}},
            ]},
        ],
    )
    return _strip_fences((response.choices[0].message.content or "").strip())


def extract_label_from_image(image_bgr) -> Dict[str, Any]:
    """Food / product label -> JSON (see VLM_SYSTEM)."""
    return extract_json(image_bgr)


def extract_json(image_bgr, system: str = VLM_SYSTEM, user: str = VLM_USER) -> Dict[str, Any]:
    """Try each vision provider in turn; return the first valid JSON. AIBusy (with every reason) if none works."""
    chain = providers()
    if not chain:
        raise AIBusy([("VLM", status()["reason"])])
    url = _data_url(_resize(image_bgr))
    attempts = []
    for provider, base, key, model in chain:
        t = time.perf_counter()
        try:
            text = _call(base, key, model, url, system, user)
        except Exception as exc:
            code = getattr(exc, "status_code", None) or getattr(getattr(exc, "response", None), "status_code", None)
            reason = f"{type(exc).__name__}" + (f" {code}" if code else "")
            log.warning("VLM %s %s failed: %s", provider, model, reason)
            attempts.append((f"{provider} {model}", reason))
            continue
        data = parse_json_loose(text)
        if not isinstance(data, dict):
            try:
                data = json.loads(text)
            except Exception:
                data = None
        if not isinstance(data, dict) or not data:
            log.warning("VLM %s %s returned no JSON object", provider, model)
            attempts.append((f"{provider} {model}", "invalid json"))
            continue
        ms = round((time.perf_counter() - t) * 1000)
        data.setdefault("_meta", {})
        data["_meta"].update(vlm_model=model, vlm_provider=provider, vlm_ms=ms, vlm_raw_text=text[:4000])
        log.info("VLM extraction ok %s %s in %d ms", provider, model, ms)
        return data
    raise AIBusy(attempts)
