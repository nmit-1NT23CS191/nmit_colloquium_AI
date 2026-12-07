"""
ASGI Entrypoint for NMIT Colloquium AI FastAPI Backend.
Run locally: uvicorn app:app --reload --port 8000
"""

import os
import sys

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from src.api.server import app

__all__ = ["app"]
