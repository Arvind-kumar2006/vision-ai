"""
Gradio app for Hugging Face Spaces deployment.

Wraps the existing FastAPI backend services into a Gradio interface,
so the entire backend (captioning, prescription reader, product label,
plant identification) runs as a single Hugging Face Space.

Launch:  python app_gradio.py
Or via Spaces: set this as `app_file: app_gradio.py` in README.md metadata.
"""
from __future__ import annotations

import json
import logging
import os
import sys
import time
from pathlib import Path
from typing import Optional

import gradio as gr
import numpy as np
import torch
from PIL import Image

# ---------------------------------------------------------------------------
# Gradio 4.44 ships gradio_client 1.3.0, whose JSON-schema -> Python type
# helper crashes when a component schema contains a boolean (for example
# ``additionalProperties: true``). That breaks ``get_api_info()`` and the
# Space page. Upstream fix: gradio-app/gradio#11722.
# ---------------------------------------------------------------------------
try:
    from gradio_client import utils as _gradio_client_utils

    if not getattr(_gradio_client_utils, "_vision_ai_bool_schema_patch", False):
        _original_get_type = _gradio_client_utils.get_type
        _original_json_schema_to_python_type = (
            _gradio_client_utils.json_schema_to_python_type
        )

        def _get_type_with_bool_schema(schema):
            if isinstance(schema, bool):
                return "boolean"
            return _original_get_type(schema)

        def _json_schema_to_python_type_with_bool_schema(schema):
            if isinstance(schema, bool):
                return "boolean"
            return _original_json_schema_to_python_type(schema)

        _gradio_client_utils.get_type = _get_type_with_bool_schema
        _gradio_client_utils.json_schema_to_python_type = (
            _json_schema_to_python_type_with_bool_schema
        )
        _gradio_client_utils._vision_ai_bool_schema_patch = True
except Exception:  # pragma: no cover - only needed on Gradio 4.x
    pass

# ZeroGPU support for Hugging Face Spaces free tier
try:
    import spaces
except ImportError:
    class spaces:
        @staticmethod
        def GPU(fn=None, duration=None):
            if fn is None:
                return lambda f: f
            return fn

# huggingface_hub is used to download weights at startup (see download_weights())
try:
    import huggingface_hub  # noqa: F401
except ImportError:
    pass

# ---------------------------------------------------------------------------
# Ensure the backend root is on sys.path so internal imports work.
# ---------------------------------------------------------------------------
BACKEND_ROOT = Path(__file__).resolve().parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Load .env if present (optional, Spaces uses Secrets instead)
try:
    from dotenv import load_dotenv
    load_dotenv(BACKEND_ROOT / ".env")
except ImportError:
    pass

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("gradio_app")

# ---------------------------------------------------------------------------
# Download CATR / SAT model weights if not already present.
# - If HF_WEIGHTS_REPO is set, downloads from your Hugging Face model repo.
# - Otherwise, automatically downloads the official CATR v3 checkpoint (~322 MB).
# ---------------------------------------------------------------------------
HF_WEIGHTS_REPO = os.getenv("HF_WEIGHTS_REPO", "")
CATR_OFFICIAL_URL = "https://github.com/saahiluppal/catr/releases/download/0.2/weight493084032.pth"

def download_weights():
    """Ensure CATR checkpoint is available, downloading if necessary."""
    weights_dir = BACKEND_ROOT / "weights"
    weights_dir.mkdir(exist_ok=True)
    catr_pth = weights_dir / "catr_v3_coco.pth"

    if catr_pth.exists() and catr_pth.stat().st_size > 100_000_000:
        log.info("CATR model checkpoint already present (%s).", catr_pth.name)
        return

    # 1. Try Hugging Face Hub if HF_WEIGHTS_REPO is specified
    if HF_WEIGHTS_REPO and HF_WEIGHTS_REPO != "YOUR_USERNAME/vision-ai-weights":
        try:
            from huggingface_hub import hf_hub_download
            log.info("Downloading CATR checkpoint from Hugging Face Hub: %s ...", HF_WEIGHTS_REPO)
            hf_hub_download(
                repo_id=HF_WEIGHTS_REPO,
                filename="catr_v3_coco.pth",
                local_dir=str(weights_dir),
                repo_type="model",
            )
            if catr_pth.exists() and catr_pth.stat().st_size > 100_000_000:
                log.info("CATR weights successfully downloaded from Hugging Face Hub.")
                return
        except Exception as exc:
            log.warning("Could not download CATR from HF Hub (%s): %s", HF_WEIGHTS_REPO, exc)

    # 2. Download from official CATR release
    log.info("Downloading CATR v3 weights (~322 MB) from official release URL...")
    try:
        import urllib.request
        req = urllib.request.Request(
            CATR_OFFICIAL_URL,
            headers={"User-Agent": "VisionAI-Spaces/1.0"}
        )
        with urllib.request.urlopen(req) as response, open(catr_pth, "wb") as out_file:
            total_size = int(response.info().get("Content-Length", 0))
            chunk_size = 2 * 1024 * 1024  # 2 MB chunks
            downloaded = 0
            while True:
                chunk = response.read(chunk_size)
                if not chunk:
                    break
                out_file.write(chunk)
                downloaded += len(chunk)
                if total_size > 0 and (downloaded % (20 * 1024 * 1024) < chunk_size):
                    pct = (downloaded / total_size) * 100
                    log.info("CATR download progress: %d MB / %d MB (%.1f%%)",
                             downloaded // (1024 * 1024), total_size // (1024 * 1024), pct)
        log.info("CATR weights downloaded successfully to %s", catr_pth)
    except Exception as exc:
        log.error("Failed to download CATR weights: %s", exc)
        if catr_pth.exists():
            catr_pth.unlink()

download_weights()

# ---------------------------------------------------------------------------
# Run OCR model setup if weights/ocr/ is missing
# ---------------------------------------------------------------------------
ocr_dir = BACKEND_ROOT / "weights" / "ocr"
if not ocr_dir.exists() or not list(ocr_dir.glob("*.onnx")):
    import subprocess
    log.info("Running OCR model setup...")
    try:
        subprocess.run([sys.executable, str(BACKEND_ROOT / "scripts" / "setup_ocr_models.py")], check=True)
    except Exception as exc:
        log.error("OCR model setup encountered an error: %s", exc)

# ---------------------------------------------------------------------------
# Load services (same objects the FastAPI app uses)
# ---------------------------------------------------------------------------
from app.services.caption_service import CaptionService
from app.services.prescription_service import PrescriptionService
from app.services.product_label_service import ProductLabelService
from app.services.plant_service import PlantService

log.info("Loading services...")
caption_service = CaptionService()
prescription_service = PrescriptionService()
product_label_service = ProductLabelService()
plant_service = PlantService()

# Pre-load BOTH BLIP and CATR models so both are warm and ready immediately
for model_name in ["blip", "catr"]:
    try:
        engine = caption_service.get(model_name)
        log.info("Caption model '%s' ready: %s", model_name, engine.ready)
    except Exception as exc:
        log.warning("Could not pre-warm caption model '%s': %s", model_name, exc)

log.info("All services loaded.")


# ======================================================================
# 1. IMAGE CAPTIONING
# ======================================================================
# Keep duration as low as safely possible: ZeroGPU checks the requested
# duration against the visitor's daily GPU quota, so 60s allows only ~5
# captions/day for a free visitor. Captioning itself takes a few seconds.
@spaces.GPU(duration=30)
def caption_image(image: Image.Image, model: str = "blip",
                  beam_size: int = 3, max_len: int = 30) -> str:
    """Generate a caption for an uploaded image."""
    if image is None:
        return "⚠️ Please upload an image."
    image = image.convert("RGB")
    try:
        engine = caption_service.get(model)
        # On ZeroGPU, ensure model is mapped to active CUDA context
        if torch.cuda.is_available() and hasattr(engine, "device") and str(engine.device) == "cpu":
            try:
                engine.device = torch.device("cuda")
                if hasattr(engine, "model") and engine.model is not None:
                    engine.model = engine.model.to("cuda")
            except Exception as e:
                log.warning("Could not dynamically move %s to CUDA: %s", model, e)
        if not engine.ready:
            return f"⚠️ Caption model '{model}' is not available: {engine.error}"
        started = time.perf_counter()
        result = caption_service.caption(image, beam_size=beam_size, max_len=max_len, model=model)
        elapsed = round((time.perf_counter() - started) * 1000)
        caption_text = result["caption"]
        model_used = result.get("model", model)
        return (
            f"**Caption:** {caption_text}\n\n"
            f"*Model: {model_used} · Beam size: {beam_size} · "
            f"Inference: {elapsed} ms*"
        )
    except Exception as exc:
        log.exception("Caption generation failed")
        return f"❌ Error: {exc}"


# ======================================================================
# 2. PRESCRIPTION READER
# ======================================================================
def read_prescription(image: Image.Image) -> str:
    """Read a prescription photo and extract medicines."""
    if image is None:
        return "⚠️ Please upload a prescription image."
    image = image.convert("RGB")
    if not prescription_service.ready:
        return f"⚠️ Prescription reader is not available: {prescription_service.error}"
    try:
        result = prescription_service.analyze(image)
        # result is a PrescriptionResult pydantic model
        return json.dumps(result.model_dump() if hasattr(result, "model_dump") else result.dict(),
                          indent=2, ensure_ascii=False, default=str)
    except Exception as exc:
        log.exception("Prescription analysis failed")
        return f"❌ Error: {exc}"


# ======================================================================
# 3. PRODUCT LABEL INTERPRETER
# ======================================================================
def interpret_label(image: Image.Image, product_name: str = "") -> str:
    """Read a food/product label photo and interpret it."""
    if image is None:
        return "⚠️ Please upload a label image."
    image = image.convert("RGB")
    if not product_label_service.ready:
        return "⚠️ Label reader is not available (OCR models installed?)."
    try:
        result = product_label_service.interpret(image, product_name or None)
        return json.dumps(result if isinstance(result, dict) else
                          (result.model_dump() if hasattr(result, "model_dump") else result.dict()),
                          indent=2, ensure_ascii=False, default=str)
    except Exception as exc:
        log.exception("Product label interpretation failed")
        return f"❌ Error: {exc}"


# ======================================================================
# 4. PLANT IDENTIFICATION
# ======================================================================
def identify_plant(image: Image.Image, organ: str = "auto") -> str:
    """Identify a plant from a photo (requires PLANTNET_API_KEY)."""
    if image is None:
        return "⚠️ Please upload a plant image."
    image = image.convert("RGB")
    if not plant_service.ready:
        return "⚠️ Plant identification is not available (PLANTNET_API_KEY not set)."
    try:
        result = plant_service.identify([image], organ)
        return json.dumps(result if isinstance(result, dict) else
                          (result.model_dump() if hasattr(result, "model_dump") else result.dict()),
                          indent=2, ensure_ascii=False, default=str)
    except Exception as exc:
        log.exception("Plant identification failed")
        return f"❌ Error: {exc}"


# ======================================================================
# BUILD THE GRADIO APP
# ======================================================================
with gr.Blocks(title="Vision AI – Image Captioning & Analysis", theme=gr.themes.Soft()) as demo:
    gr.Markdown(
        """
        # 🧠 Vision AI — Image Captioning & Analysis
        Upload an image and choose a feature below.  Runs captioning models (BLIP / SAT / CATR),
        prescription reading, food-label interpretation, and plant identification.
        """
    )

    # Available models: BLIP and CATR both supported; SAT if weights file is present
    caption_models = ["blip", "catr"]
    if (BACKEND_ROOT / "weights" / "sat_resnet101_coco.pth").exists():
        caption_models.append("sat")

    # --- Tab 1: Caption ---------------------------------------------------
    with gr.Tab("📝 Image Caption"):
        with gr.Row():
            with gr.Column():
                cap_image = gr.Image(type="pil", label="Upload an image")
                cap_model = gr.Radio(
                    choices=caption_models,
                    value="blip",
                    label="Captioning model (BLIP or CATR)",
                    info="BLIP: Vision Transformer + Text Decoder (COCO fine-tuned) | CATR: ResNet-101 + Transformer",
                )
                cap_beam = gr.Slider(1, 10, value=3, step=1, label="Beam size")
                cap_maxlen = gr.Slider(5, 60, value=30, step=1, label="Max caption length")
                cap_btn = gr.Button("Generate Caption", variant="primary")
            with gr.Column():
                cap_output = gr.Markdown(label="Caption")
        cap_btn.click(
            caption_image,
            inputs=[cap_image, cap_model, cap_beam, cap_maxlen],
            outputs=cap_output,
        )

    # --- Tab 2: Prescription -----------------------------------------------
    with gr.Tab("💊 Prescription Reader"):
        with gr.Row():
            with gr.Column():
                rx_image = gr.Image(type="pil", label="Upload a prescription photo")
                rx_btn = gr.Button("Read Prescription", variant="primary")
            with gr.Column():
                rx_output = gr.Code(label="Result (JSON)", language="json")
        rx_btn.click(read_prescription, inputs=[rx_image], outputs=rx_output)

    # --- Tab 3: Product Label -----------------------------------------------
    with gr.Tab("🏷️ Product Label"):
        with gr.Row():
            with gr.Column():
                pl_image = gr.Image(type="pil", label="Upload a label photo")
                pl_name = gr.Textbox(label="Product name (optional)", placeholder="e.g. Maggi Noodles")
                pl_btn = gr.Button("Interpret Label", variant="primary")
            with gr.Column():
                pl_output = gr.Code(label="Result (JSON)", language="json")
        pl_btn.click(interpret_label, inputs=[pl_image, pl_name], outputs=pl_output)

    # --- Tab 4: Plant ID ---------------------------------------------------
    with gr.Tab("🌿 Plant Identification"):
        with gr.Row():
            with gr.Column():
                plant_image = gr.Image(type="pil", label="Upload a plant photo")
                plant_organ = gr.Dropdown(
                    choices=["auto", "flower", "leaf", "fruit", "bark", "habit"],
                    value="auto",
                    label="Organ shown in photo",
                )
                plant_btn = gr.Button("Identify Plant", variant="primary")
            with gr.Column():
                plant_output = gr.Code(label="Result (JSON)", language="json")
        plant_btn.click(identify_plant, inputs=[plant_image, plant_organ], outputs=plant_output)


if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=7860)
