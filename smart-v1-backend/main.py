"""
SmartGrid AI API - FastAPI entrypoint.

Production-grade hardening:
    * CORS allow-list configured via CORS_ALLOW_ORIGINS (.env)
    * Startup DB ping (logged but non-fatal so LB doesn't kill the pod)
    * Global exception handler returning JSON instead of HTML tracebacks
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from dotenv import load_dotenv

# Load .env BEFORE any module that reads it (config.py).
load_dotenv(override=False)

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import settings, cors_origins
from app.core.database import engine
from app.routers import dashboard, assistant  # noqa: E402

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("smartgrid")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup + shutdown hooks."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1;"))
        logger.info("DB connection OK")
    except Exception as e:  # pragma: no cover - operational
        logger.error("DB ping failed at startup: %s", e)
        # do NOT crash - let the app respond so the LB doesn't kill it.
        # individual routes will 500 if DB is still down.
    yield
    logger.info("SmartGrid API shutting down")


app = FastAPI(
    title="SmartGrid AI API",
    version="1.0.0",
    description="Backend for the SmartGrid AI energy analytics dashboard.",
    lifespan=lifespan,
)

# --- CORS --------------------------------------------------------------------
_origins = cors_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    # credentials=True is incompatible with allow_origins=['*'],
    # so we disable it in wildcard mode.
    allow_credentials=(_origins != ["*"]),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# --- Error handling ----------------------------------------------------------
@app.exception_handler(Exception)
async def unhandled_exception(request: Request, exc: Exception):
    """Never leak a stack trace; return JSON."""
    logger.exception("Unhandled error on %s %s: %s", request.method, request.url, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )

# --- Routes ------------------------------------------------------------------
app.include_router(dashboard.router, prefix="/api", tags=["dashboard"])
app.include_router(assistant.router, prefix="/api", tags=["assistant"])


@app.get("/", tags=["health"])
def read_root():
    return {
        "service": "SmartGrid AI API",
        "status": "live",
        "version": app.version,
    }


@app.get("/health", tags=["health"])
def healthcheck():
    """Lightweight liveness probe (does NOT touch the DB)."""
    return {"status": "ok"}


# --- Dev launcher (when run directly via `python main.py`) --------------------
if __name__ == "__main__":  # pragma: no cover - dev only
    import uvicorn

    uvicorn.run(
        "main:app",
        host=settings.APP_HOST,
        port=settings.APP_PORT,
        reload=False,
    )
