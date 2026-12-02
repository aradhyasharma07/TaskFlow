"""
TaskFlow AI Smart Study Planner — FastAPI Microservice
"""

import hmac
import os
from typing import List, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, Field

from planner import (
    MIN_TRAINING_SAMPLES,
    MODEL_VERSION,
    estimate_task_duration,
    generate_study_plan,
    train_duration_model,
)

app = FastAPI(
    title="TaskFlow AI Smart Study Planner",
    version=MODEL_VERSION,
    description="Intelligent task prioritization, duration estimation, and study schedule generator.",
)


def verify_api_key(x_api_key: Optional[str] = Header(default=None)) -> None:
    expected = (os.getenv("AI_SERVICE_API_KEY") or "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service API key is not configured.",
        )
    if not x_api_key or not hmac.compare_digest(x_api_key.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing AI service API key.",
        )


class TaskInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=128)
    title: str = Field(..., min_length=1, max_length=300)
    description: str = Field(default="", max_length=2000)
    priority: Literal["low", "medium", "high"] = "medium"
    due_date: Optional[str] = Field(default="", max_length=20)
    logged_focus_minutes: int = Field(default=0, ge=0, le=1000)


class HistoryObservation(BaseModel):
    priority: Literal["low", "medium", "high"] = "medium"
    description: str = Field(default="", max_length=2000)
    due_date: Optional[str] = Field(default="", max_length=20)
    completed_task: bool = False
    actual_focus_minutes: int = Field(..., ge=0, le=1000)


class PredictDurationRequest(BaseModel):
    task: TaskInput
    history_observations: List[HistoryObservation] = Field(default_factory=list, max_length=200)


class GeneratePlanRequest(BaseModel):
    tasks: List[TaskInput] = Field(default_factory=list, max_length=100)
    history_observations: List[HistoryObservation] = Field(default_factory=list, max_length=200)
    available_minutes: int = Field(default=120, ge=10, le=720)
    preferred_block_minutes: int = Field(default=25, ge=10, le=120)
    break_minutes: int = Field(default=5, ge=0, le=30)
    today: Optional[str] = Field(default=None, max_length=20)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "taskflow-ai-planner",
        "model_version": MODEL_VERSION,
    }


@app.get("/model-info")
def model_info():
    return {
        "model_version": MODEL_VERSION,
        "min_training_samples": MIN_TRAINING_SAMPLES,
        "regression_model": "sklearn.linear_model.Ridge",
        "heuristic_fallback": True,
        "modes": ["heuristic", "ml-assisted"],
    }


@app.post("/predict-duration", dependencies=[Depends(verify_api_key)])
def predict_duration(payload: PredictDurationRequest):
    obs_dicts = [o.model_dump() for o in payload.history_observations]
    model, valid_count = train_duration_model(obs_dicts)
    est_total, remaining, mode, reason = estimate_task_duration(
        payload.task.model_dump(), model, valid_count
    )
    return {
        "model_version": MODEL_VERSION,
        "mode": mode,
        "training_samples": valid_count,
        "estimated_minutes": est_total,
        "remaining_minutes": remaining,
        "explanation": reason,
    }


@app.post("/generate-plan", dependencies=[Depends(verify_api_key)])
def generate_plan(payload: GeneratePlanRequest):
    task_dicts = [t.model_dump() for t in payload.tasks]
    obs_dicts = [o.model_dump() for o in payload.history_observations]
    return generate_study_plan(
        pending_tasks=task_dicts,
        history_observations=obs_dicts,
        available_minutes=payload.available_minutes,
        preferred_block_minutes=payload.preferred_block_minutes,
        break_minutes=payload.break_minutes,
        today_str=payload.today,
    )


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
