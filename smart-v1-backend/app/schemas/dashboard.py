from pydantic import BaseModel, Field
from typing import List, Optional


class OverviewStats(BaseModel):
    total_kwh: float = Field(..., description="Total kWh consumed across all households (sum of total_actual_kwh)")
    active_users: int = Field(..., description="Number of distinct households reporting in the dataset")
    anomalies_today: int = Field(..., description="Anomaly events detected on the most recent date with data")
    model_accuracy: float = Field(..., description="Model accuracy (R^2 / 1 - MAPE), 0..1")

    model_config = {"json_schema_extra": {
        "example": {
            "total_kwh": 4250000,
            "active_users": 5566,
            "anomalies_today": 34,
            "model_accuracy": 0.7399,
        }
    }}


class AnomalyEvent(BaseModel):
    LCLid: str = Field(..., description="Canonical household id, e.g. MAC000002")
    date: str = Field(..., description="ISO date YYYY-MM-DD")
    max_z_score: float = Field(..., description="Largest |z| on that date")
    shift_name: str = Field(
        ...,
        description="Shift bucket: 'Night (00-08)' | 'Morning (08-16)' | 'Evening (16-24)'",
    )


class DailyInsight(BaseModel):
    date: str
    total_actual_kwh: float
    total_predicted_kwh: float
    anomalies_detected: int


class ShiftForecast(BaseModel):
    shift_name: str = Field(..., description="'Night (00-08)' | 'Morning (08-16)' | 'Evening (16-24)'")
    predicted_kwh: float


class UserProfile(BaseModel):
    LCLid: str
    acorn_group: str
    tariff: str

    model_config = {"json_schema_extra": {
        "example": {
            "LCLid": "MAC000001",
            "acorn_group": "Affluent Achievers",
            "tariff": "Standard",
        }
    }}


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000, description="User message")


class ChatResponse(BaseModel):
    reply: str = Field(..., description="Assistant natural-language reply")
    sources: List[str] = Field(default_factory=list, description="Context chunks/SQL used by the RAG system")

    model_config = {"json_schema_extra": {
        "example": {"reply": "Your evening peak is 18% above forecast ...", "sources": ["Report for House MAC..."]}
    }}


class FleetForecast(BaseModel):
    """Grid-wide shift forecast for a single future day."""
    target_date: str = Field(..., description="Forecast target date (ISO YYYY-MM-DD)")
    horizon: str = Field(..., description="e.g. 'next-day', '3-shift'")
    total_predicted_kwh: float = Field(..., description="Sum of 3 shifts in kWh")
    shifts: List[ShiftForecast] = Field(default_factory=list)


class SegmentStat(BaseModel):
    """ACORN-group aggregate metrics."""
    acorn_group: str = Field(..., description="One of the five ACORN groups")
    household_count: int = Field(..., description="Distinct households in this segment")
    avg_daily_kwh: float = Field(..., description="Mean daily per-household kWh")
    avg_predicted_kwh: float = Field(..., description="Mean daily predicted kWh / household")
    anomaly_rate: float = Field(..., description="Fraction of days with at least one anomaly (0..1)")


class RecommendationItem(BaseModel):
    """A single actionable saving recommendation."""
    id: str = Field(..., description="Stable id for the recommendation")
    title: str = Field(..., description="Short headline")
    description: str = Field(..., description="Plain-English explanation")
    category: str = Field(..., description="e.g. 'shift-load', 'tariff', 'appliance'")
    impact_kwh_per_month: float = Field(..., description="Estimated kWh saving per month")
    impact_gbp_per_month: float = Field(..., description="Estimated £ saving per month")
    difficulty: str = Field(..., description="'easy' | 'medium' | 'hard'")
    affected_households: int = Field(..., description="How many households this applies to")
