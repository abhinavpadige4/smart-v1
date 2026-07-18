"""
Dashboard router - matches SmartGrid AI frontend contracts (src/services/api.ts).

Routes:
    GET  /api/overview/stats
    GET  /api/anomalies/recent?limit=5
    GET  /api/history/global?days=14
    GET  /api/household/{LCLid}/profile
    GET  /api/household/{LCLid}/history?days=30
    GET  /api/household/{LCLid}/forecast

Authentication: handled at the FastAPI dependency-injection layer (out of scope
for this router). All endpoints are JWT-protected at the gateway and expect a
canonical LCLid of the form "MACxxxxxx".
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services import db_service
from app.services.db_service import _to_canonical_lclid  # small util

logger = logging.getLogger(__name__)
router = APIRouter()


# ---------------------------------------------------------------------------
# Reusable Path() doc + regex (FastAPI uses this for OpenAPI + 422s)
# ---------------------------------------------------------------------------
LCLID_PATH = Path(
    ...,
    pattern=r"^MAC\d{6}$",
    description="Canonical household id, e.g. MAC001043",
    examples=["MAC000002", "MAC001043", "MAC004387"],
)


# ---------------------------------------------------------------------------
# Global dashboard
# ---------------------------------------------------------------------------
@router.get("/overview", summary="Top-level KPI tiles for the dashboard")
def overview_stats(db: Session = Depends(get_db)):
    try:
        return db_service.get_overview_stats(db)
    except Exception as e:
        logger.exception("overview_stats failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load overview stats")


@router.get("/anomalies/recent", summary="Most recent anomaly events across the grid")
def recent_anomalies(
    limit: int = Query(5, ge=1, le=50, description="Max events to return"),
    db: Session = Depends(get_db),
):
    try:
        return db_service.get_recent_anomalies(db, limit=limit)
    except Exception as e:
        logger.exception("recent_anomalies failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load recent anomalies")


@router.get("/history/global", summary="Grid-wide daily kWh history (actual vs predicted)")
def global_history(
    days: int = Query(14, ge=1, le=365, description="Lookback window in days"),
    db: Session = Depends(get_db),
):
    try:
        return db_service.get_global_history(db, days=days)
    except Exception as e:
        logger.exception("global_history failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load global history")


# ---------------------------------------------------------------------------
# Household detail
# ---------------------------------------------------------------------------
@router.get("/households/{LCLid}/profile", summary="Household profile (ACORN group + tariff)")
def user_profile(LCLid: str = LCLID_PATH, db: Session = Depends(get_db)):
    try:
        canonical = _to_canonical_lclid(LCLid)
        return db_service.get_user_profile(db, canonical)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.exception("user_profile failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load household profile")


@router.get("/households/{LCLid}/history", summary="30-day actual vs predicted history")
def user_history(
    LCLid: str = LCLID_PATH,
    days: int = Query(30, ge=1, le=365, description="Lookback window in days"),
    db: Session = Depends(get_db),
):
    try:
        canonical = _to_canonical_lclid(LCLid)
        return db_service.get_user_history(db, canonical, days=days)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.exception("user_history failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load household history")


@router.get("/households/{LCLid}/forecast", summary="3-shift forecast for the household")
def user_forecast(LCLid: str = LCLID_PATH, db: Session = Depends(get_db)):
    try:
        canonical = _to_canonical_lclid(LCLid)
        return db_service.get_user_forecast(db, canonical)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.exception("user_forecast failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load household forecast")


# ---------------------------------------------------------------------------
# Fleet / segments / anomalies / recommendations
# ---------------------------------------------------------------------------
@router.get("/forecast/fleet", summary="Grid-wide shift forecast for the next N days")
def fleet_forecast(
    days: int = Query(1, ge=1, le=7, description="Forecast horizon in days (1-7)"),
    db: Session = Depends(get_db),
):
    try:
        return db_service.get_fleet_forecast(db, days_ahead=days)
    except Exception as e:
        logger.exception("fleet_forecast failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load fleet forecast")


@router.get("/segments", summary="Per-ACORN-group aggregate metrics")
def segments(db: Session = Depends(get_db)):
    try:
        return db_service.get_segments(db)
    except Exception as e:
        logger.exception("segments failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load segments")


@router.get("/anomalies", summary="Full anomaly log (paginated)")
def anomalies_full(
    limit: int = Query(100, ge=1, le=500, description="Max events to return"),
    db: Session = Depends(get_db),
):
    try:
        return db_service.get_all_anomalies(db, limit=limit)
    except Exception as e:
        logger.exception("anomalies_full failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load anomalies")


@router.get("/recommendations", summary="Actionable optimisation recommendations")
def recommendations(db: Session = Depends(get_db)):
    try:
        return db_service.get_recommendations(db)
    except Exception as e:
        logger.exception("recommendations failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load recommendations")


# ---------------------------------------------------------------------------
# Per-household segment + anomalies
# ---------------------------------------------------------------------------
@router.get("/households/{LCLid}/segment", summary="ACORN-group segment for one household")
def user_segment(
    LCLid: str = LCLID_PATH, db: Session = Depends(get_db),
):
    try:
        canonical = _to_canonical_lclid(LCLid)
        return db_service.get_user_segment(db, canonical)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.exception("user_segment failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load household segment")


@router.get(
    "/households/{LCLid}/anomalies",
    summary="Anomaly events scoped to a single household",
)
def user_anomalies(
    LCLid: str = LCLID_PATH,
    limit: int = Query(50, ge=1, le=500, description="Max events to return"),
    db: Session = Depends(get_db),
):
    try:
        canonical = _to_canonical_lclid(LCLid)
        return db_service.get_user_anomalies(db, canonical, limit=limit)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.exception("user_anomalies failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to load household anomalies")
