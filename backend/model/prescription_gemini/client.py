"""Gemini API call (REST, no extra package): image + prompt -> parsed JSON dict. Raises on any failure."""
from __future__ import annotations

import base64
import json
import os
import re
import time
from typing import Any, Dict

import cv2
import requests

from .prompt import SYSTEM, USER

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_MODEL = "gemini-2.5-flash"


class GeminiError(RuntimeError):
    pass


def api_key() -> str:
    return os.getenv("GEMINI_API_KEY", "").strip()


def model_name() -> str:
    return os.getenv("GEMINI_MODEL", "").strip() or DEFAULT_MODEL


def _timeout() -> float:
    try:
        return float(os.getenv("GEMINI_TIMEOUT_S", "25"))
    except ValueError:
        return 25.0


def _json_of(text: str) -> Dict[str, Any]:
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        return json.loads(text)
    except ValueError:
        m = re.search(r"\{.*\}", text, re.S)
        if not m:
            raise GeminiError("reply was not JSON")
        return json.loads(m.group(0))


def read_image(image_bgr) -> Dict[str, Any]:
    """{"medicines": [...], "_meta": {...}} from Gemini. Never logs or returns the key."""
    key = api_key()
    if not key:
        raise GeminiError("no GEMINI_API_KEY")
    ok, buf = cv2.imencode(".jpg", image_bgr, [cv2.IMWRITE_JPEG_QUALITY, 92])
    if not ok:
        raise GeminiError("could not encode image")
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM}]},
        "contents": [{"role": "user", "parts": [
            {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.tobytes()).decode()}},
            {"text": USER}]}],
        "generationConfig": {"temperature": 0, "responseMimeType": "application/json"},
    }
    model = model_name()
    t = time.perf_counter()
    last = None
    for attempt in range(2):                       # one retry when Google is busy
        try:
            r = requests.post(API.format(model=model), json=body, timeout=_timeout(),
                              headers={"x-goog-api-key": key, "Content-Type": "application/json"})
        except requests.RequestException as exc:
            raise GeminiError(type(exc).__name__) from None
        if r.status_code in (429, 500, 503) and attempt == 0:
            last = r.status_code
            time.sleep(1.5)
            continue
        if r.status_code != 200:
            raise GeminiError(f"HTTP {r.status_code}")
        break
    else:
        raise GeminiError(f"HTTP {last}")
    try:
        parts = r.json()["candidates"][0]["content"]["parts"]
    except (ValueError, KeyError, IndexError):
        raise GeminiError("empty reply") from None
    text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
    data = _json_of(text)
    if not isinstance(data, dict):
        data = {"medicines": data if isinstance(data, list) else []}
    data["_meta"] = {"vlm_provider": "Gemini", "vlm_model": model, "ms": round((time.perf_counter() - t) * 1000)}
    return data
