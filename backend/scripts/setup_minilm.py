"""Download the MiniLM sentence-embedding model once into backend/weights/minilm/ (~90 MB).

Used by model/product_label/name_match.py to match nutrition row names the regex list does not know
("Total Sugar Content", "Dietary Fiber (g)", "Natrium") to the scorer's keys. The app never downloads
anything at request time; without these files name matching simply falls back to the regex list.

    venv/bin/python scripts/setup_minilm.py            # download + verify
    venv/bin/python scripts/setup_minilm.py --check    # only verify what is there

Model: sentence-transformers/all-MiniLM-L6-v2 (Apache-2.0), ONNX export from the same repo,
pinned to one commit. model.onnx is checked by SHA-256 (Hugging Face LFS id), tokenizer.json by
its git blob SHA-1 (it is a plain git file).
"""
from __future__ import annotations

import argparse
import hashlib
import sys
import urllib.request
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
OUT = BACKEND_ROOT / "weights" / "minilm"
REPO = "sentence-transformers/all-MiniLM-L6-v2"
COMMIT = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"

# (path in repo, local name, hash kind, expected)
FILES = [
    ("onnx/model.onnx", "model.onnx", "sha256", "6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452"),
    ("tokenizer.json", "tokenizer.json", "gitsha1", "cb202bfe2e3c98645018a6d12f182a434c9d3e02"),
]


def digest(path: Path, kind: str) -> str:
    if kind == "gitsha1":
        h = hashlib.sha1(f"blob {path.stat().st_size}\0".encode())
    else:
        h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="verify only, download nothing")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    bad = 0
    for repo_path, name, kind, want in FILES:
        dest = OUT / name
        if dest.exists() and digest(dest, kind) == want:
            print(f"ok        {name} ({dest.stat().st_size / 1e6:.1f} MB)")
            continue
        if args.check:
            print(f"MISSING   {name}")
            bad += 1
            continue
        print(f"download  {name} ...", flush=True)
        tmp = dest.with_suffix(".part")
        urllib.request.urlretrieve(f"https://huggingface.co/{REPO}/resolve/{COMMIT}/{repo_path}", tmp)
        if digest(tmp, kind) != want:
            tmp.unlink()
            print(f"FAILED    {name}: checksum mismatch")
            bad += 1
            continue
        tmp.rename(dest)
        print(f"ok        {name} ({dest.stat().st_size / 1e6:.1f} MB)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
