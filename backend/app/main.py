"""FastAPI application entry point."""
import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .auth import current_user
from .config import settings
from .db import open_store
from .routes import auth as auth_routes
from .routes import caption, health, history, plant, prescription, product_label, speech
from .services.caption_service import CaptionService
from .services.plant_service import PlantService
from .services.prescription_service import PrescriptionService
from .services.product_label_service import ProductLabelService
from model.common.translate import SpeechTranslator

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.caption_service = CaptionService()
    app.state.prescription_service = PrescriptionService()
    app.state.product_label_service = ProductLabelService()
    app.state.plant_service = PlantService()
    app.state.speech_translator = SpeechTranslator()  # read-aloud text in Hindi/Kannada
    app.state.auth_store = await open_store()  # MongoDB users + refresh tokens (None if not set up)
    yield
    if app.state.auth_store is not None:
        await app.state.auth_store.close()


app = FastAPI(
    title="Image Captioning API",
    version="1.0.0",
    description="Show, Attend and Tell captioning (pretrained ResNet-101 / COCO 2014 weights), prescription reader, food labels and plant identification (PlantNet).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(health.root_router)  # GET /health alias
app.include_router(auth_routes.router)  # /api/auth: signup, login, refresh, logout, me
app.include_router(history.router)  # /api/history/sync: needs a login (require_user)
# Protected routes: every feature checks the access token (app/auth.py); /api/health and /api/auth stay open.
signed_in = [Depends(current_user)]
app.include_router(caption.router, dependencies=signed_in)
app.include_router(prescription.router, dependencies=signed_in)
app.include_router(product_label.router, dependencies=signed_in)
app.include_router(plant.router, dependencies=signed_in)
app.include_router(speech.router, dependencies=signed_in)  # /api/speech/translate


# Serve the built React app if `frontend/dist` exists (production mode).
if settings.frontend_dist.is_dir():
    app.mount("/", StaticFiles(directory=settings.frontend_dist, html=True), name="frontend")
