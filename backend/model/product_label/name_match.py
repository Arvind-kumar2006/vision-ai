"""Second-chance name matching for nutrition rows, with a small sentence-embedding model (MiniLM).

The regex list in parser.py is tried first and wins whenever it matches. This only runs for row
names it does not know ("Dietary Fiber Content", "Total Sugar", "Sat. Fatty Acids") and compares
the name with a few plain phrases for each scored nutrient. A match needs a high similarity AND a
clear lead over the next nutrient, so near-ties like "fat" / "saturated fat" are left unmatched
rather than guessed. Names closest to a vitamin / mineral phrase are never matched, and names closest to a header or
footnote phrase can be dropped with is_junk().

Files come from scripts/setup_minilm.py (backend/weights/minilm/). If they are missing, or
PEHCHAAN_NAME_MATCH=0, everything here returns None and the regex result stands. The model is
loaded on first use only (~90 MB, CPU, one thread).
"""
from __future__ import annotations

import logging
import os
import re
import threading
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional, Tuple

log = logging.getLogger(__name__)

WEIGHTS = Path(__file__).resolve().parents[2] / "weights" / "minilm"
MIN_SCORE = 0.62     # cosine similarity to the best nutrient phrase
MIN_LEAD = 0.06      # ... and this much above the best phrase of any other group

# parser nutrient name -> phrases. Keys match parser.NAMES so canonical_key can reuse its unit logic.
ANCHORS: Dict[str, List[str]] = {
    "energy": ["energy", "calories", "energy value", "calorific value", "kilocalories"],
    "fat": ["total fat", "fat", "fat content", "total lipids"],
    "saturated_fat": ["saturated fat", "saturated fatty acids", "saturates"],
    "trans_fat": ["trans fat", "trans fatty acids"],
    "mufa": ["monounsaturated fat", "monounsaturated fatty acids"],
    "pufa": ["polyunsaturated fat", "polyunsaturated fatty acids"],
    "carbohydrate": ["total carbohydrate", "carbohydrates", "carbs"],
    "sugars": ["total sugars", "sugar", "sugar content"],
    "added_sugars": ["added sugars", "added sugar"],
    "fibre": ["dietary fibre", "dietary fiber", "fibre", "fiber"],
    "protein": ["protein", "proteins", "protein content"],
    "sodium": ["sodium"],
    "salt": ["salt", "salt equivalent", "sodium chloride"],
    "cholesterol": ["cholesterol"],
    # real nutrients that are never scored: shown in the table, no key
    "_extra": ["vitamin", "vitamin a", "vitamin c", "vitamin d", "calcium", "iron", "potassium", "magnesium",
               "zinc", "phosphorus", "iodine", "folic acid", "niacin", "riboflavin", "thiamine", "starch",
               "polyols", "lactose", "omega 3", "caffeine", "water", "ash", "moisture"],
    # not a nutrient at all: table headers, footnotes, pack text
    "_junk": ["ingredients", "serving size", "servings per pack", "net weight", "daily value", "columns",
              "footnote", "nutrient", "nutrition facts", "nutritional information", "typical values",
              "per 100 g", "per serving", "amount per serving", "price", "best before", "manufactured by",
              "allergens", "storage instructions", "batch number"],
}

_lock = threading.Lock()
_model: Optional[Tuple[object, object]] = None
_failed = False


def available() -> bool:
    if os.environ.get("PEHCHAAN_NAME_MATCH", "1") == "0":
        return False
    return (WEIGHTS / "model.onnx").exists() and (WEIGHTS / "tokenizer.json").exists()


def _load():
    global _model, _failed
    if _model is not None or _failed:
        return _model
    with _lock:
        if _model is not None or _failed:
            return _model
        try:
            import onnxruntime as ort
            from tokenizers import Tokenizer
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 1
            opts.inter_op_num_threads = 1
            session = ort.InferenceSession(str(WEIGHTS / "model.onnx"), opts, providers=["CPUExecutionProvider"])
            tok = Tokenizer.from_file(str(WEIGHTS / "tokenizer.json"))
            tok.enable_truncation(max_length=32)
            tok.enable_padding(pad_id=0, pad_token="[PAD]")
            _model = (session, tok)
        except Exception as exc:  # missing package / corrupt file: regex only
            log.warning("MiniLM name matcher unavailable: %s", exc)
            _failed = True
    return _model


def embed(texts: List[str]):
    """L2-normalised mean-pooled MiniLM embeddings, shape (n, 384)."""
    import numpy as np
    session, tok = _load()
    enc = tok.encode_batch([t.lower() for t in texts])
    ids = np.array([e.ids for e in enc], dtype=np.int64)
    mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
    feeds = {"input_ids": ids, "attention_mask": mask}
    if any(i.name == "token_type_ids" for i in session.get_inputs()):
        feeds["token_type_ids"] = np.zeros_like(ids)
    hidden = session.run(None, feeds)[0]
    m = mask[..., None].astype(np.float32)
    vec = (hidden * m).sum(1) / np.clip(m.sum(1), 1e-9, None)
    return vec / np.clip(np.linalg.norm(vec, axis=1, keepdims=True), 1e-9, None)


@lru_cache(maxsize=1)
def _anchor_matrix():
    groups = [g for g, phrases in ANCHORS.items() for _ in phrases]
    return groups, embed([p for phrases in ANCHORS.values() for p in phrases])


def _clean(name: str) -> str:
    name = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", name)          # "(g)", "[per 100 g]"
    name = re.sub(r"[^A-Za-z\s.\-]", " ", name)
    return re.sub(r"\s+", " ", name).strip(" .-")


@lru_cache(maxsize=2048)
def scores(name: str) -> Tuple[Tuple[str, float], ...]:
    """Best similarity per anchor group, highest first. Empty if the model is not available."""
    text = _clean(name)
    if not text or not available() or _load() is None:
        return ()
    groups, anchors = _anchor_matrix()
    sims = anchors @ embed([text])[0]
    best: Dict[str, float] = {}
    for g, s in zip(groups, sims.tolist()):
        best[g] = max(best.get(g, -1.0), s)
    return tuple(sorted(best.items(), key=lambda kv: kv[1], reverse=True))


@lru_cache(maxsize=2048)
def match_nutrient(name: str) -> Optional[str]:
    """parser nutrient name ("fat", "sodium", ...) for a printed row name, or None when unsure."""
    ranked = scores(name)
    if len(ranked) < 2:
        return None
    (top, s1), (_, s2) = ranked[0], ranked[1]
    if top.startswith("_") or s1 < MIN_SCORE or s1 - s2 < MIN_LEAD:
        return None
    return top


JUNK_SCORE = 0.75    # is_junk needs a stronger match than a nutrient: dropping a real row is worse


@lru_cache(maxsize=2048)
def is_junk(name: str) -> bool:
    """True for a row name that is clearly not a nutrient ("Columns", "Footnote", "Serving Size")."""
    ranked = scores(name)
    if len(ranked) < 2:
        return False
    (top, s1), (_, s2) = ranked[0], ranked[1]
    return top == "_junk" and s1 >= JUNK_SCORE and s1 - s2 >= MIN_LEAD
