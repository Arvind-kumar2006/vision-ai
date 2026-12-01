"""Prescription endpoints: read a photo; review the draft (human-in-the-loop)."""
import logging
from typing import Any, Dict

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from PIL import Image

from ..dependencies import read_image
from ..schemas.prescription import PrescriptionResult

router = APIRouter(prefix="/api", tags=["prescription"])
log = logging.getLogger("backend.prescription")


@router.post("/prescription", response_model=PrescriptionResult)
def analyze_prescription(request: Request, image: Image.Image = Depends(read_image)) -> PrescriptionResult:
    service = request.app.state.prescription_service
    if not service.ready:
        log.error("Prescription reader unavailable: %s", service.error)
        raise HTTPException(status_code=503, detail="The prescription reader is not available right now. "
                                                    "Check the server logs (OCR models installed?).")
    try:
        return service.analyze(image)
    except Exception:
        log.exception("Prescription analysis failed")   # details only in the server log
        raise HTTPException(status_code=500, detail="Prescription analysis failed.")



@router.post("/prescription/{rid}/review", response_model=PrescriptionResult)
def review_prescription(rid: str, request: Request, edits: Dict[str, Any] = Body(default_factory=dict)) -> PrescriptionResult:
    """The person's decisions on the draft -> the reviewed result with its final FHIR R4 Bundle."""
    from ..services.prescription_service import ReviewError
    service = request.app.state.prescription_service
    try:
        return service.review(rid, edits)
    except KeyError:
        raise HTTPException(status_code=404, detail="This result has expired. Read the photo again.")
    except ReviewError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
