"""Download the free medical models and code lists for the prescription reader, once.

The app never downloads anything at request time: model/prescription/ner.py and icd10.py only load these files.

    venv/bin/python scripts/setup_medical_models.py              # download (~0.9 GB) + make the int8 copies
    venv/bin/python scripts/setup_medical_models.py --quantize   # only (re)make the int8 copies
    venv/bin/python scripts/setup_medical_models.py --check      # only report what is there

The app prefers weights/biobert_int8/ (~4x smaller on disk and in RAM, same entities); once it exists the
fp32 weights/biobert/ folder is not needed at run time and can be left out of the deployment.

What (all free):
    weights/biobert/chemical   alvaroalon2/biobert_chemical_ner  BioBERT fine-tuned for drug / chemical names
                               (BC5CDR-chem + BC4CHEMD), Apache-2.0
    weights/biobert/disease    alvaroalon2/biobert_diseases_ner  BioBERT fine-tuned for diseases
                               (BC5CDR-disease + NCBI-disease), Apache-2.0
    weights/biobert_int8/*     int8 dynamic-quantized copies of the two models above (made locally)
    data/medical/icd10cm_codes.txt   ICD-10-CM code descriptions FY2027, CDC/NCHS (US public domain)
"""
from __future__ import annotations

import argparse
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
BIOBERT_DIR = BACKEND_ROOT / "weights" / "biobert"
INT8_DIR = BACKEND_ROOT / "weights" / "biobert_int8"
INT8_FILE = "model_int8.pt"
MODELS = {"chemical": "alvaroalon2/biobert_chemical_ner", "disease": "alvaroalon2/biobert_diseases_ner"}
MODEL_FILES = ["config.json", "pytorch_model.bin", "tokenizer_config.json", "vocab.txt", "special_tokens_map.json"]
ICD10_URL = ("https://ftp.cdc.gov/pub/Health_Statistics/NCHS/Publications/ICD10CM/2027/"
             "icd10cm-code-descriptions-2027.zip")
ICD10_OUT = BACKEND_ROOT / "data" / "medical" / "icd10cm_codes.txt"


def _have_model(name: str) -> bool:
    d = BIOBERT_DIR / name
    return (d / "config.json").exists() and (d / "pytorch_model.bin").exists()


def download_models() -> None:
    from huggingface_hub import hf_hub_download
    for name, repo in MODELS.items():
        if _have_model(name):
            print(f"ok      {name}: {repo}")
            continue
        target = BIOBERT_DIR / name
        target.mkdir(parents=True, exist_ok=True)
        for fname in MODEL_FILES:
            try:
                hf_hub_download(repo, fname, local_dir=str(target))
                print(f"got     {repo}/{fname}")
            except Exception as exc:   # vocab / special tokens are optional in some repos
                if fname in ("config.json", "pytorch_model.bin"):
                    raise
                print(f"skip    {repo}/{fname} ({type(exc).__name__})")
        if not (target / "vocab.txt").exists():
            # The NER repos reuse BioBERT's cased vocabulary.
            hf_hub_download("dmis-lab/biobert-base-cased-v1.2", "vocab.txt", local_dir=str(target))
            print(f"got     dmis-lab/biobert-base-cased-v1.2/vocab.txt -> {name}")


def _have_int8(name: str) -> bool:
    return (INT8_DIR / name / INT8_FILE).exists()


def quantize_models(force: bool = False) -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    from model.prescription.ner import quantize_to
    for name in MODELS:
        if _have_int8(name) and not force:
            print(f"ok      int8 {name}")
            continue
        if not _have_model(name):
            print(f"skip    int8 {name}: fp32 weights missing (run without --quantize first)")
            continue
        size = quantize_to(BIOBERT_DIR / name, INT8_DIR / name)
        print(f"made    int8 {name}: {size / 1e6:.0f} MB")


def download_icd10() -> None:
    if ICD10_OUT.exists() and ICD10_OUT.stat().st_size > 1_000_000:
        print(f"ok      {ICD10_OUT.relative_to(BACKEND_ROOT)}")
        return
    ICD10_OUT.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(ICD10_URL, timeout=120) as r:
        data = r.read()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        name = next(n for n in z.namelist() if n.lower().endswith(".txt") and "codes" in n.lower()
                    and "order" not in n.lower() and "addenda" not in n.lower())
        ICD10_OUT.write_bytes(z.read(name))
    print(f"got     {ICD10_OUT.relative_to(BACKEND_ROOT)} ({name})")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--quantize", action="store_true", help="only (re)make the int8 copies")
    args = ap.parse_args()
    if args.quantize:
        quantize_models(force=True)
        return 0
    if args.check:
        ok = all(_have_model(n) or _have_int8(n) for n in MODELS) and ICD10_OUT.exists()
        for n in MODELS:
            print(f"{'ok' if _have_model(n) else 'missing':8}{n} (fp32)")
            print(f"{'ok' if _have_int8(n) else 'missing':8}{n} (int8)")
        print(f"{'ok' if ICD10_OUT.exists() else 'missing':8}icd10cm_codes.txt")
        return 0 if ok else 1
    download_icd10()
    download_models()
    quantize_models()
    return 0


if __name__ == "__main__":
    sys.exit(main())
