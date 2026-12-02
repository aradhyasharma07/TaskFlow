"""
TaskFlow AI Smart Study Planner — Core Scheduling & ML Duration Estimation
"""

from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
from sklearn.linear_model import Ridge

MODEL_VERSION = "taskflow-planner-v1.0.0"
MIN_TRAINING_SAMPLES = 5

PRIORITY_WEIGHTS = {"high": 3.0, "medium": 2.0, "low": 1.0}
PRIORITY_SCORE = {"high": 40.0, "medium": 25.0, "low": 10.0}
HEURISTIC_BASE_MINUTES = {"high": 60, "medium": 45, "low": 25}


def _parse_date(date_str: Optional[str]) -> Optional[date]:
    if not date_str or not isinstance(date_str, str):
        return None
    cleaned = date_str.strip()
    if not cleaned:
        return None
    try:
        return datetime.strptime(cleaned, "%Y-%m-%d").date()
    except ValueError:
        return None


def _extract_features(priority: str, description: str, due_date: Optional[str]) -> List[float]:
    p_val = PRIORITY_WEIGHTS.get(priority, 2.0)
    desc_len = min(len(description or ""), 500) / 100.0
    has_due = 1.0 if _parse_date(due_date) is not None else 0.0
    return [p_val, desc_len, has_due]


def _filter_genuine_observations(observations: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Keep only completed tasks with genuine completed focus time (5..360 min)."""
    valid = []
    for obs in observations:
        if not obs.get("completed_task"):
            continue
        mins = obs.get("actual_focus_minutes", 0)
        if isinstance(mins, (int, float)) and 5 <= mins <= 360:
            valid.append(obs)
    return valid


def train_duration_model(observations: List[Dict[str, Any]]) -> Tuple[Optional[Ridge], int]:
    """
    Trains a lightweight Ridge regression model ONLY when at least
    MIN_TRAINING_SAMPLES genuine completed-task observations exist.
    Returns (model_or_none, valid_sample_count).
    """
    valid = _filter_genuine_observations(observations)
    if len(valid) < MIN_TRAINING_SAMPLES:
        return None, len(valid)

    X = np.array(
        [
            _extract_features(
                obs.get("priority", "medium"),
                obs.get("description", ""),
                obs.get("due_date"),
            )
            for obs in valid
        ],
        dtype=float,
    )
    y = np.array([float(obs["actual_focus_minutes"]) for obs in valid], dtype=float)

    model = Ridge(alpha=1.0)
    model.fit(X, y)
    return model, len(valid)


def estimate_task_duration(
    task: Dict[str, Any],
    model: Optional[Ridge],
    training_samples: int,
) -> Tuple[int, int, str, str]:
    """
    Returns (total_estimated_minutes, remaining_minutes, mode, estimation_reason).
    """
    priority = task.get("priority", "medium")
    description = task.get("description", "") or ""
    due_date = task.get("due_date")
    logged_minutes = max(0, int(task.get("logged_focus_minutes", 0) or 0))

    if model is not None:
        features = np.array([_extract_features(priority, description, due_date)], dtype=float)
        raw_pred = float(model.predict(features)[0])
        # Clamp to sensible bounds and round to nearest 5 minutes
        clamped = max(15.0, min(240.0, raw_pred))
        total_est = int(round(clamped / 5.0) * 5)
        mode = "ml-assisted"
        reason = (
            f"Estimated {total_est}m using Ridge regression trained on "
            f"{training_samples} completed task observations."
        )
    else:
        base = HEURISTIC_BASE_MINUTES.get(priority, 45)
        bonus = 10 if len(description) >= 80 else (5 if len(description) >= 30 else 0)
        total_est = base + bonus
        mode = "heuristic"
        reason = (
            f"Estimated {total_est}m via transparent heuristic "
            f"({priority} priority base {base}m + {bonus}m detail factor; "
            f"{training_samples}/{MIN_TRAINING_SAMPLES} completed samples for ML)."
        )

    remaining = max(10, total_est - logged_minutes) if logged_minutes < total_est else 10
    return total_est, remaining, mode, reason


def generate_study_plan(
    pending_tasks: List[Dict[str, Any]],
    history_observations: List[Dict[str, Any]],
    available_minutes: int,
    preferred_block_minutes: int,
    break_minutes: int,
    today_str: Optional[str] = None,
) -> Dict[str, Any]:
    today_date = _parse_date(today_str) or date.today()
    model, valid_samples = train_duration_model(history_observations)
    mode = "ml-assisted" if model is not None else "heuristic"

    ranked_tasks: List[Dict[str, Any]] = []
    warnings: List[Dict[str, Any]] = []

    for task in pending_tasks:
        priority = task.get("priority", "medium")
        due_str = task.get("due_date")
        due_dt = _parse_date(due_str)

        est_total, remaining_mins, _, est_reason = estimate_task_duration(task, model, valid_samples)

        score = PRIORITY_SCORE.get(priority, 25.0)
        reasons = [f"{priority.capitalize()} priority"]
        risk_level = "normal"

        if due_dt is not None:
            days_left = (due_dt - today_date).days
            if days_left < 0:
                days_over = abs(days_left)
                score += 60.0 + min(days_over * 3.0, 30.0)
                risk_level = "critical"
                msg = f'"{task["title"]}" is overdue by {days_over} day(s) (due {due_str}).'
                warnings.append({"task_id": task["id"], "level": "critical", "message": msg})
                reasons.append(f"overdue by {days_over} day(s)")
            elif days_left == 0:
                score += 55.0
                risk_level = "high"
                msg = f'"{task["title"]}" is due today ({due_str}).'
                warnings.append({"task_id": task["id"], "level": "high", "message": msg})
                reasons.append("due today")
            elif days_left <= 2:
                score += 45.0
                risk_level = "high"
                msg = f'"{task["title"]}" is due in {days_left} day(s) ({due_str}).'
                warnings.append({"task_id": task["id"], "level": "high", "message": msg})
                reasons.append(f"due in {days_left} day(s)")
            elif days_left <= 7:
                score += 25.0
                reasons.append(f"due in {days_left} day(s)")
            else:
                score += 5.0
                reasons.append(f"due {due_str}")

        if remaining_mins <= preferred_block_minutes:
            score += 8.0
            reasons.append("fits in a single focus block")

        ranked_tasks.append(
            {
                "task_id": task["id"],
                "title": task["title"],
                "priority": priority,
                "due_date": due_str or "",
                "priority_score": round(score, 2),
                "estimated_minutes": est_total,
                "remaining_minutes": remaining_mins,
                "risk_level": risk_level,
                "explanation": f"Prioritized due to {', '.join(reasons)}. {est_reason}",
            }
        )

    ranked_tasks.sort(key=lambda t: (-t["priority_score"], t["remaining_minutes"]))

    # Allocate study blocks & breaks strictly within available_minutes
    schedule: List[Dict[str, Any]] = []
    unscheduled_tasks: List[Dict[str, Any]] = []

    minutes_used = 0
    total_study_minutes = 0
    total_break_minutes = 0
    total_estimated_workload = sum(t["remaining_minutes"] for t in ranked_tasks)

    remaining_by_task = [
        {"task": t, "left": t["remaining_minutes"]}
        for t in ranked_tasks
    ]

    for idx, entry in enumerate(remaining_by_task):
        t = entry["task"]
        while entry["left"] > 0:
            time_remaining = available_minutes - minutes_used
            if time_remaining < 5:
                break

            block_len = min(preferred_block_minutes, entry["left"], time_remaining)
            if block_len < 5:
                break

            start_offset = minutes_used
            end_offset = start_offset + block_len
            schedule.append(
                {
                    "type": "study",
                    "task_id": t["task_id"],
                    "title": t["title"],
                    "priority": t["priority"],
                    "duration_minutes": block_len,
                    "start_minute": start_offset,
                    "end_minute": end_offset,
                    "explanation": t["explanation"],
                }
            )
            minutes_used = end_offset
            total_study_minutes += block_len
            entry["left"] -= block_len

            # Determine if more study work remains after this block
            more_work_exists = entry["left"] > 0 or any(
                later["left"] > 0 for later in remaining_by_task[idx + 1 :]
            )
            if break_minutes > 0 and more_work_exists:
                time_left_after = available_minutes - minutes_used
                if time_left_after >= break_minutes + 5:
                    schedule.append(
                        {
                            "type": "break",
                            "task_id": None,
                            "title": "Short Break",
                            "priority": None,
                            "duration_minutes": break_minutes,
                            "start_minute": minutes_used,
                            "end_minute": minutes_used + break_minutes,
                            "explanation": "Scheduled recovery break between focus blocks.",
                        }
                    )
                    minutes_used += break_minutes
                    total_break_minutes += break_minutes

        if entry["left"] > 0:
            unscheduled_tasks.append(
                {
                    "task_id": t["task_id"],
                    "title": t["title"],
                    "unscheduled_minutes": entry["left"],
                }
            )

    unscheduled_minutes = sum(u["unscheduled_minutes"] for u in unscheduled_tasks)

    return {
        "model_version": MODEL_VERSION,
        "mode": mode,
        "training_samples": valid_samples,
        "min_training_samples": MIN_TRAINING_SAMPLES,
        "available_minutes": available_minutes,
        "total_planned_minutes": minutes_used,
        "total_study_minutes": total_study_minutes,
        "total_break_minutes": total_break_minutes,
        "total_estimated_workload_minutes": total_estimated_workload,
        "unscheduled_minutes": unscheduled_minutes,
        "ranked_tasks": ranked_tasks,
        "schedule": schedule,
        "unscheduled_tasks": unscheduled_tasks,
        "warnings": warnings,
    }
