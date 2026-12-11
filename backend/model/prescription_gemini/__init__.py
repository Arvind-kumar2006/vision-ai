"""Gemini reader for prescriptions (demo mode).

Gemini replaces only the cloud vision step of the existing pipeline (model/prescription/vision.py). OCR, the drug
dictionary, the "to confirm" rules and the result format are the existing ones. Switch: PRESCRIPTION_ENGINE
(gemini / ocr); by default gemini when GEMINI_API_KEY is set. If Gemini fails, the existing Groq/OpenRouter reader
is used instead.
"""
from .pipeline import GeminiPrescriptionPipeline, engine

__all__ = ["GeminiPrescriptionPipeline", "engine"]
