"""Caption endpoint: upload an image, get a caption plus per-word attention maps."""
import logging
import os
import time

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from PIL import Image

from ..dependencies import read_image
from ..schemas import CaptionResponse

router = APIRouter(prefix="/api", tags=["caption"])
log = logging.getLogger("backend.caption")


# The GPU wrapper runs the function in a forked worker, so only picklable
# arguments may be passed. The service is inherited as a module global instead
# (exactly how the Gradio demo's module-level `caption_service` is used).
_caption_service = None


def _caption(image, beam_size, max_len, model):
    return _caption_service.caption(image, beam_size=beam_size, max_len=max_len, model=model)


try:
    import spaces  # type: ignore
except ImportError:  # ordinary FastAPI server, not a ZeroGPU Space
    spaces = None

# When the engines are on `cuda`, ZeroGPU rejects real CUDA work outside a
# decorated function, so the API must use the GPU wrapper. In CPU mode there is
# no CUDA work and no per-visitor quota, so call the function directly.
_cpu_mode = os.getenv("CAPTION_DEVICE", "").strip().lower() == "cpu"
_caption_gpu = (
    spaces.GPU(duration=30)(_caption)
    if spaces is not None and not _cpu_mode
    else _caption
)


@router.post("/caption", response_model=CaptionResponse)
def create_caption(
    request: Request,
    image: Image.Image = Depends(read_image),
    max_len: int | None = Query(None, ge=1, le=60, description="Maximum caption length in words"),
    beam_size: int | None = Query(
        None, ge=1, le=10,
        description="Beam search width (default from configs.yaml inference.beam_size)",
    ),
    model: str | None = Query(
        None, pattern="^(sat|catr|blip)$",
        description="sat = Show-Attend-Tell, catr = CATR transformer, blip = BLIP-base. "
                    "Default: configs.yaml inference.model",
    ),
) -> CaptionResponse:
    service = request.app.state.caption_service
    try:
        engine = service.get(model)
    except Exception:
        log.exception("Could not load caption model %s", model)
        raise HTTPException(status_code=503, detail="Caption model could not be loaded.")
    if not engine.ready:
        log.error("Caption model %s unavailable: %s", engine.name, engine.error)
        raise HTTPException(status_code=503, detail=f"Caption model '{engine.name}' is not available.")

    global _caption_service
    _caption_service = service
    started = time.perf_counter()
    try:
        result = _caption_gpu(image, beam_size=beam_size, max_len=max_len, model=model)
    except Exception:
        log.exception("Caption generation failed")
        raise HTTPException(status_code=500, detail="Caption generation failed.")

    elapsed_ms = round((time.perf_counter() - started) * 1000)
    return CaptionResponse(mode="caption", inference_ms=elapsed_ms, **result)
