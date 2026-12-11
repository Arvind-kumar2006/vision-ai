"""Read-aloud translation.

POST /api/speech/translate   {text, lang, keep} -> {text, lang}
The phone sends the English sentences of a result and gets them back in Hindi (hi) or Kannada (kn), checked so
numbers and the protected terms (medicine names, strengths) are unchanged. If translation isn't possible the
English text comes back with lang "en", and the phone reads that.
"""
import logging
from typing import List

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/speech", tags=["speech"])
log = logging.getLogger("backend.speech")


class TranslateRequest(BaseModel):
    text: str = Field(..., max_length=6000)
    lang: str = "hi"                                  # hi | kn
    keep: List[str] = Field(default_factory=list, max_length=60)   # terms to copy unchanged


class TranslateResponse(BaseModel):
    text: str
    lang: str


@router.post("/translate", response_model=TranslateResponse)
def translate(body: TranslateRequest, request: Request) -> TranslateResponse:
    try:
        out = request.app.state.speech_translator.translate(body.text, body.lang, body.keep)
    except Exception:
        log.exception("Speech translation failed")
        out = None
    return TranslateResponse(text=out, lang=body.lang) if out else TranslateResponse(text=body.text, lang="en")
