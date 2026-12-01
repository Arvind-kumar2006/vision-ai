"""Medical NER with BioBERT (PDF architecture, Option 4: "Medical NER → BioBERT"). Runs on this computer.

Two free BioBERT token-classification models (scripts/setup_medical_models.py puts them in weights/biobert/):
    chemical  drug / chemical names  ("Levofloxacin", "Paracetamol", "Amoxycillin")
    disease   diseases and symptoms  ("hypertension", "fever", "urinary tract infection")

BioBERT was trained on PubMed text, so it recognises generic drug names well but not most Indian brand names
("Dolo", "Pan-D"); those are found by the prescription-line rules and the drug dictionary. In the ensemble
(pipeline.py) an NER hit is one piece of evidence, never enough on its own to confirm a medicine.

Disabled with PRESCRIPTION_NER=off (the tests do this), or when the weights are missing: then ``available`` is
False and every call returns no entities, so the reader still works from rules + dictionary.
"""
from __future__ import annotations

import logging
import os
import re
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

log = logging.getLogger("prescription.ner")

BACKEND_ROOT = Path(__file__).resolve().parents[2]
WEIGHTS = BACKEND_ROOT / "weights" / "biobert"
INT8_WEIGHTS = BACKEND_ROOT / "weights" / "biobert_int8"
INT8_FILE = "model_int8.pt"
KINDS = ("chemical", "disease")
TOKENIZER_FILES = ("config.json", "tokenizer_config.json", "vocab.txt", "special_tokens_map.json")
MIN_SCORE = 0.6
ENTITY_LABELS = {"CHEMICAL", "DISEASE"}        # the disease model calls "outside" "0", the chemical one "O"
FORM_PREFIX = re.compile(r"^\s*(?:tab|tablet|cap|capsule|syp|syr|syrup|inj|injection|t|c)\b\.?\s*", re.I)
NOT_ENTITY = re.compile(r"(?i)(?:known\s+case\s+of|allergic|allergy|and|with|of|c/o|k/c/o|dx|drugs?)")


def _quantize(model):
    """int8 dynamic quantization of the Linear layers (weights int8, activations quantized on the fly, CPU).

    Weights get one scale per output channel: with a single scale per layer, the wide feed-forward layers
    lost real drug names in testing ("Oro T"); per-channel matches the fp32 model. The tiny classifier
    head stays float."""
    import torch
    from torch.ao.quantization import per_channel_dynamic_qconfig, quantize_dynamic
    engines = [e for e in torch.backends.quantized.supported_engines if e != "none"]
    if torch.backends.quantized.engine in (None, "none") and engines:   # macOS starts with no engine picked
        torch.backends.quantized.engine = "fbgemm" if "fbgemm" in engines else engines[0]
    spec = {n: per_channel_dynamic_qconfig for n, m in model.named_modules()
            if isinstance(m, torch.nn.Linear) and n != "classifier"}
    return quantize_dynamic(model, spec, dtype=torch.qint8)


def _cast(state, src, dst):
    """Copy of a state_dict with `src`-dtype tensors cast to `dst`, keeping its _metadata (module versions)."""
    from collections import OrderedDict
    import torch
    out = OrderedDict((k, v.to(dst) if torch.is_tensor(v) and v.dtype == src else v) for k, v in state.items())
    out._metadata = getattr(state, "_metadata", None)
    return out


def quantize_to(src: Path, dst: Path) -> int:
    """Write an int8 copy of the fp32 model in `src` to `dst`; returns the file size in bytes.

    Linear layers become int8; the remaining float tensors (embeddings, LayerNorm) are stored as fp16
    and cast back to fp32 on load, which halves the embedding table without touching the arithmetic.
    """
    import shutil
    import torch
    from transformers import AutoModelForTokenClassification
    model = AutoModelForTokenClassification.from_pretrained(str(src)).eval()
    state = _quantize(model).state_dict()
    state = _cast(state, torch.float32, torch.half)
    dst.mkdir(parents=True, exist_ok=True)
    for fname in TOKENIZER_FILES:
        if (src / fname).exists():
            shutil.copy2(src / fname, dst / fname)
    tmp = dst / (INT8_FILE + ".tmp")
    torch.save(state, tmp)
    tmp.replace(dst / INT8_FILE)
    return (dst / INT8_FILE).stat().st_size


def load_int8(path: Path):
    """Rebuild the architecture from config.json, quantize it, then load the saved int8 weights."""
    import torch
    from transformers import AutoConfig, AutoModelForTokenClassification
    try:
        from transformers.initialization import no_init_weights
    except ImportError:   # transformers 4.x
        from transformers.modeling_utils import no_init_weights
    with no_init_weights():   # skip random init: every weight is overwritten by the saved state below
        model = AutoModelForTokenClassification.from_config(AutoConfig.from_pretrained(str(path))).eval()
    model = _quantize(model)
    state = torch.load(path / INT8_FILE, map_location="cpu", weights_only=False)
    state = _cast(state, torch.float16, torch.float)
    state._metadata = model.state_dict()._metadata   # module versions: quantized Linear needs v2+ to read packed weights
    model.load_state_dict(state)
    return model


class BioBERTNER:
    def __init__(self, weights: Path = WEIGHTS, int8_weights: Path = INT8_WEIGHTS) -> None:
        self.weights = weights
        self.int8_weights = int8_weights
        self._pipes: Dict[str, Any] = {}
        self._lock = threading.Lock()
        self.error: Optional[str] = None

    @property
    def enabled(self) -> bool:
        return os.getenv("PRESCRIPTION_NER", "on").strip().lower() not in ("off", "0", "false", "no")

    def _source(self, kind: str) -> Optional[Path]:
        """The int8 copy when present (~4x smaller), else the original fp32 weights."""
        for root, fname in ((self.int8_weights, INT8_FILE), (self.weights, "pytorch_model.bin")):
            if (root / kind / fname).exists():
                return root / kind
        return None

    @property
    def quantized(self) -> bool:
        return all((self.int8_weights / k / INT8_FILE).exists() for k in KINDS)

    @property
    def available(self) -> bool:
        return self.enabled and all(self._source(k) is not None for k in KINDS)

    def _pipe(self, kind: str):
        with self._lock:
            if kind not in self._pipes:
                from transformers import pipeline   # imported lazily
                path = self._source(kind)
                if path is None:
                    raise FileNotFoundError(f"no BioBERT {kind} weights")
                model = load_int8(path) if (path / INT8_FILE).exists() else str(path)
                self._pipes[kind] = pipeline("token-classification", model=model, tokenizer=str(path),
                                             aggregation_strategy="simple", device=-1)
                log.info("BioBERT %s NER loaded from %s", kind, path)
            return self._pipes[kind]

    def entities(self, texts: List[str], kind: str) -> List[List[Dict[str, Any]]]:
        """Per text: [{"text", "score", "start", "end"}] for one entity kind ("chemical" | "disease")."""
        if not texts:
            return []
        if not self.available:
            return [[] for _ in texts]
        try:
            raw = self._pipe(kind)([t or " " for t in texts])
        except Exception as exc:   # a broken model must never break the reader
            self.error = f"{type(exc).__name__}: {exc}"[:200]
            log.warning("BioBERT %s NER failed: %s", kind, self.error)
            return [[] for _ in texts]
        if texts and raw and isinstance(raw[0], dict):
            raw = [raw]
        out = []
        for text, ents in zip(texts, raw):
            keep = []
            for e in ents:
                if str(e.get("entity_group", "")).upper() not in ENTITY_LABELS or float(e.get("score", 0)) < MIN_SCORE:
                    continue
                start, end = int(e["start"]), int(e["end"])
                while start > 0 and text[start - 1].isalnum():   # BioBERT sometimes tags only a word's tail
                    start -= 1                                      # ("ypertension"): widen to whole words
                while end < len(text) and text[end].isalnum():
                    end += 1
                word =FORM_PREFIX.sub("", text[start:end]).strip(" ,.;:()")
                if word:
                    start = text.find(word, start)
                    end = start + len(word)
                if keep and start < keep[-1]["end"]:   # overlaps the previous piece after widening: merge
                    prev = keep[-1]
                    if end > prev["end"]:
                        prev["end"] = end
                        prev["text"] = text[prev["start"]:end]
                    prev["score"] = max(prev["score"], round(float(e["score"]), 3))
                    continue
                if len(word) >= 3 and not NOT_ENTITY.fullmatch(word):
                    keep.append({"text": word, "score": round(float(e["score"]), 3), "start": start, "end": end})
            out.append(keep)
        return out

    def drugs(self, texts: List[str]) -> List[List[Dict[str, Any]]]:
        return self.entities(texts, "chemical")

    def diseases(self, texts: List[str]) -> List[List[Dict[str, Any]]]:
        return self.entities(texts, "disease")

    def describe(self) -> Dict[str, Any]:
        return {"engine": "BioBERT (alvaroalon2/biobert_chemical_ner, biobert_diseases_ner)",
                "precision": "int8" if self.quantized else "fp32",
                "available": self.available, "enabled": self.enabled, "error": self.error}


_default: Optional[BioBERTNER] = None


def default_ner() -> BioBERTNER:
    global _default
    if _default is None:
        _default = BioBERTNER()
    return _default
