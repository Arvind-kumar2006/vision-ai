"""
Entrypoint for Hugging Face Spaces Gradio deployment.
"""
from __future__ import annotations

import sys
from pathlib import Path

# Add backend directory to sys.path so app and model packages resolve cleanly
ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from backend.app_gradio import demo

if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=7860)
