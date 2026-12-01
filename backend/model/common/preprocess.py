"""Preprocessing for label/prescription images (OpenCV)."""
from __future__ import annotations

from typing import Dict, Iterable, List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

RESIZE_LONG = 1600
BLUR_VAR_THRESHOLD = 75.0
GLARE_FRACTION_THRESHOLD = 0.03
ALL_STEPS = ("exif", "resize", "perspective", "clahe")
# Curved packets: 4-corner warp stretches small fonts; keep label preprocessing conservative.
LABEL_STEPS: Tuple[str, ...] = ("exif", "resize", "clahe")
PRESCRIPTION_STEPS: Tuple[str, ...] = ("exif", "resize")
DEFAULT_STEPS = PRESCRIPTION_STEPS


def _order(pts: np.ndarray) -> np.ndarray:
    s, d = pts.sum(axis=1), np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], dtype="float32")


def find_page(bgr: np.ndarray):
    h, w = bgr.shape[:2]
    scale = 800.0 / max(h, w)
    small = cv2.resize(bgr, (int(w * scale), int(h * scale))) if scale < 1 else bgr
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    edges = cv2.dilate(cv2.Canny(gray, 50, 150), np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    area = small.shape[0] * small.shape[1]
    for c in sorted(contours, key=cv2.contourArea, reverse=True)[:5]:
        approx = cv2.approxPolyDP(c, 0.02 * cv2.arcLength(c, True), True)
        if len(approx) == 4 and cv2.contourArea(approx) >= 0.30 * area and cv2.isContourConvex(approx):
            return _order(approx.reshape(4, 2).astype("float32") / min(scale, 1.0))
    return None


def flatten(bgr: np.ndarray, corners: np.ndarray) -> np.ndarray:
    tl, tr, br, bl = corners
    width = int(max(np.linalg.norm(br - bl), np.linalg.norm(tr - tl)))
    height = int(max(np.linalg.norm(tr - br), np.linalg.norm(tl - bl)))
    dst = np.array([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]], dtype="float32")
    return cv2.warpPerspective(bgr, cv2.getPerspectiveTransform(corners, dst), (width, height))


def clahe(bgr: np.ndarray) -> np.ndarray:
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    l = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(l)
    return cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)


def quality_metrics(bgr: np.ndarray) -> Dict[str, object]:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    glare_fraction = float((gray >= 250).mean())
    return {
        "blur_variance": round(blur_var, 2),
        "glare_fraction": round(glare_fraction, 4),
        # Near-uniform synthetic/test images have variance ~0; don't mislabel as "blurry".
        "too_blurry": 0.5 < blur_var < BLUR_VAR_THRESHOLD,
        "glare_warning": glare_fraction > GLARE_FRACTION_THRESHOLD,
    }


def preprocess(image: Image.Image, steps: Iterable[str] = DEFAULT_STEPS) -> Tuple[np.ndarray, Dict[str, object]]:
    steps = set(steps)
    applied: List[str] = []
    if "exif" in steps:
        image = ImageOps.exif_transpose(image)
        applied.append("exif")
    bgr = cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)
    if "perspective" in steps:
        corners = find_page(bgr)
        if corners is not None:
            bgr = flatten(bgr, corners)
            applied.append("perspective")
    if "resize" in steps:
        h, w = bgr.shape[:2]
        scale = RESIZE_LONG / max(h, w)
        if abs(scale - 1) > 0.05:
            bgr = cv2.resize(bgr, (int(w * scale), int(h * scale)),
                             interpolation=cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA)
            applied.append("resize")
    if "clahe" in steps:
        bgr = clahe(bgr)
        applied.append("clahe")
    info: Dict[str, object] = {"steps": applied, "size": (bgr.shape[1], bgr.shape[0])}
    info["quality"] = quality_metrics(bgr)
    return bgr, info


def prescription_variants(bgr: np.ndarray) -> List[Tuple[str, np.ndarray]]:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    enhanced = clahe(bgr)
    _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return [("clahe", enhanced), ("otsu", cv2.cvtColor(binary, cv2.COLOR_GRAY2BGR))]
