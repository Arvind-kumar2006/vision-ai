"""Pydantic models for the Product Label Interpreter API (mirrors model/prescription/schemas.py)."""
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class AllergenHit(BaseModel):
    allergen: str
    label: str
    trigger: str  # the exact word that triggered the rule
    source: str   # ingredients | contains_statement | may_contain_statement


class Allergens(BaseModel):
    contains: List[AllergenHit] = Field(default_factory=list)
    may_contain: List[AllergenHit] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)
    # found | none_detected (ingredients read, nothing found) | unknown (ingredients not read: never "none")
    status: str = "unknown"
    ingredients_read: bool = False
    message: Optional[str] = None


class NutriScoreOut(BaseModel):
    label: str = "Health score (Nutri-Score)"
    grade: Optional[str] = None
    points: Optional[int] = None
    n_points: Optional[int] = None
    p_points: Optional[int] = None
    category: str = "general"
    basis: Optional[str] = None
    breakdown: List[Dict[str, Any]] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)
    algorithm: Optional[str] = None


class ProductLabelResult(BaseModel):
    """Output of label extraction: VLM-primary (schema-less) with OCR fallback, then
    deterministic Nutri-Score/NOVA/allergen/additive analysis."""

    session_id: str
    status: str                      # ok | unreadable (no text found)
    product_name: Optional[str] = None   # typed by the user (optional); never used for values or the score
    message: Optional[str] = None
    ingredients: List[str] = Field(default_factory=list)
    ingredients_text: Optional[str] = None
    nutrition_per_100: Dict[str, float] = Field(default_factory=dict)
    nutrition_basis: Optional[str] = None
    nutrition_per_serving: Dict[str, float] = Field(default_factory=dict)   # shown when per 100 g isn't possible
    nutrition_flags: Dict[str, List[str]] = Field(default_factory=dict)
    # Schema-less: every nutrition row printed on the label, as printed, with per-100 when it can be worked out.
    # [{name, key|None, values:[{value, unit, basis, less_than}], daily_value_pct, per_100:{value, unit, how}, source}]
    nutrition_rows: List[Dict[str, Any]] = Field(default_factory=list)
    serving_size: Optional[Dict[str, Any]] = None
    vlm_status: Optional[str] = None             # "used" | "not used: <reason>"
    field_sources: Dict[str, str] = Field(default_factory=dict)   # read_on_device | vlm | vlm_scaled_from_serving | ai_from_text
    rejected_ai_values: List[Dict[str, Any]] = Field(default_factory=list)
    allergens: Allergens = Field(default_factory=Allergens)
    additives: List[Dict[str, Any]] = Field(default_factory=list)
    nutriscore: NutriScoreOut = Field(default_factory=NutriScoreOut)
    # Optional NOVA / UPF fields (backward-compatible)
    nova_group: Optional[int] = None
    nova: Dict[str, Any] = Field(default_factory=dict)
    upf_markers: List[str] = Field(default_factory=list)
    top_3_ingredients: List[str] = Field(default_factory=list)
    top_3_flags: List[Dict[str, Any]] = Field(default_factory=list)
    hidden_sugars: List[str] = Field(default_factory=list)
    extraction_source: Optional[str] = None  # vlm | ocr_fallback
    quality: Dict[str, Any] = Field(default_factory=dict)
    confidence_warnings: List[str] = Field(default_factory=list)
    sanity: Optional[Dict[str, Any]] = None
    sanity_notes: List[str] = Field(default_factory=list)
    photo_notes: List[str] = Field(default_factory=list)
    ai: Optional[Dict[str, Any]] = None        # {"provider", "model", "ms"} when AI was used
    ai_note: Optional[str] = None              # user-facing AI fallback/busy note
    transcript: List[str] = Field(default_factory=list)
    # Open-ended facts preserve useful printed label content outside the normalized
    # nutrition fields used by Nutri-Score (for example strength, expiry, batch,
    # warnings, storage, and manufacturer).
    label_type: str = "unknown"              # food | medicine | other | unknown
    label_facts: Dict[str, Any] = Field(default_factory=dict)
    notes: List[str] = Field(default_factory=list)
    explanation: Optional[str] = None
    explanation_source: Optional[str] = None   # llm | template
    explanation_status: str = "pending"        # pending (GET .../explanation) | ready | not_applicable
    explanation_note: Optional[str] = None
    # AI health score from everything read on the label: {score 1-10, out_of, verdict, reasons, summary, source, model}
    ai_score: Optional[Dict[str, Any]] = None
    tips: List[str] = Field(default_factory=list)
    disclaimer: str = ""
    preprocessing: List[str] = Field(default_factory=list)
    ocr_engine: str = ""
    timings: Dict[str, int] = Field(default_factory=dict)


class ExplanationResponse(BaseModel):
    session_id: str
    status: str                  # ready
    explanation: str
    source: str                  # llm | template
    note: Optional[str] = None   # e.g. "detailed explanation unavailable right now" when the AI is busy
    ai_score: Optional[Dict[str, Any]] = None   # {score 1-10, out_of, verdict, reasons, ...}; None = use the rule score
