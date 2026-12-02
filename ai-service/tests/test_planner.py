"""
Unit & Endpoint Tests for TaskFlow AI Smart Study Planner Microservice
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi import HTTPException
from main import (
    GeneratePlanRequest,
    generate_plan as generate_plan_endpoint,
    health as health_endpoint,
    model_info as model_info_endpoint,
    verify_api_key,
)
from planner import MIN_TRAINING_SAMPLES, generate_study_plan


class TestStudyPlanner(unittest.TestCase):

    def test_cold_start_uses_heuristic_mode(self):
        tasks = [
            {
                "id": "t1",
                "title": "Overdue Assignment",
                "description": "Finish report",
                "priority": "high",
                "due_date": "2026-11-30",
                "logged_focus_minutes": 0,
            },
            {
                "id": "t2",
                "title": "Optional Reading",
                "description": "",
                "priority": "low",
                "due_date": "2026-12-20",
                "logged_focus_minutes": 0,
            },
        ]
        plan = generate_study_plan(
            pending_tasks=tasks,
            history_observations=[],
            available_minutes=60,
            preferred_block_minutes=25,
            break_minutes=5,
            today_str="2026-12-02",
        )
        self.assertEqual(plan["mode"], "heuristic")
        self.assertEqual(plan["training_samples"], 0)
        self.assertLessEqual(plan["total_planned_minutes"], 60)
        self.assertEqual(plan["ranked_tasks"][0]["task_id"], "t1")
        self.assertTrue(len(plan["warnings"]) >= 1)

    def test_ml_assisted_mode_requires_genuine_completed_observations(self):
        incomplete_obs = [
            {"priority": "high", "description": "x", "completed_task": False, "actual_focus_minutes": 50}
            for _ in range(10)
        ]
        plan_incomplete = generate_study_plan(
            pending_tasks=[{"id": "t1", "title": "Task", "priority": "medium", "description": ""}],
            history_observations=incomplete_obs,
            available_minutes=60,
            preferred_block_minutes=25,
            break_minutes=5,
            today_str="2026-12-02",
        )
        self.assertEqual(plan_incomplete["mode"], "heuristic")
        self.assertEqual(plan_incomplete["training_samples"], 0)

        genuine_obs = [
            {"priority": "high", "description": "Long project", "due_date": "2026-12-05", "completed_task": True, "actual_focus_minutes": 75},
            {"priority": "high", "description": "Exam prep", "due_date": "2026-12-06", "completed_task": True, "actual_focus_minutes": 70},
            {"priority": "medium", "description": "Lab sheet", "due_date": "2026-12-07", "completed_task": True, "actual_focus_minutes": 40},
            {"priority": "low", "description": "Notes", "due_date": "", "completed_task": True, "actual_focus_minutes": 20},
            {"priority": "medium", "description": "Quiz review", "due_date": "2026-12-08", "completed_task": True, "actual_focus_minutes": 45},
        ]
        plan_ml = generate_study_plan(
            pending_tasks=[{"id": "t1", "title": "Task", "priority": "high", "description": "Long project", "due_date": "2026-12-10"}],
            history_observations=genuine_obs,
            available_minutes=120,
            preferred_block_minutes=25,
            break_minutes=5,
            today_str="2026-12-02",
        )
        self.assertEqual(plan_ml["mode"], "ml-assisted")
        self.assertEqual(plan_ml["training_samples"], MIN_TRAINING_SAMPLES)

    def test_schedule_never_exceeds_available_time_and_tracks_unscheduled(self):
        tasks = [
            {"id": "t1", "title": "Big Project", "priority": "high", "description": "x" * 100},
            {"id": "t2", "title": "Medium Task", "priority": "medium", "description": ""},
        ]
        plan = generate_study_plan(
            pending_tasks=tasks,
            history_observations=[],
            available_minutes=40,
            preferred_block_minutes=25,
            break_minutes=5,
            today_str="2026-12-02",
        )
        self.assertLessEqual(plan["total_planned_minutes"], 40)
        self.assertEqual(
            plan["total_planned_minutes"],
            plan["total_study_minutes"] + plan["total_break_minutes"],
        )
        self.assertTrue(plan["unscheduled_minutes"] > 0)
        self.assertTrue(len(plan["unscheduled_tasks"]) >= 1)

    def test_fastapi_endpoints_and_api_key_guard(self):
        health = health_endpoint()
        self.assertEqual(health["status"], "ok")

        info = model_info_endpoint()
        self.assertIn("ml-assisted", info["modes"])

        prev_key = os.environ.pop("AI_SERVICE_API_KEY", None)
        try:
            # Fail closed when AI_SERVICE_API_KEY is missing or empty
            with self.assertRaises(HTTPException) as missing_cfg_ctx:
                verify_api_key("any_key")
            self.assertEqual(missing_cfg_ctx.exception.status_code, 503)

            os.environ["AI_SERVICE_API_KEY"] = "   "
            with self.assertRaises(HTTPException) as empty_cfg_ctx:
                verify_api_key("any_key")
            self.assertEqual(empty_cfg_ctx.exception.status_code, 503)

            os.environ["AI_SERVICE_API_KEY"] = "test_ai_key_123"
            with self.assertRaises(HTTPException) as ctx:
                verify_api_key(None)
            self.assertEqual(ctx.exception.status_code, 401)

            with self.assertRaises(HTTPException) as wrong_ctx:
                verify_api_key("wrong_key")
            self.assertEqual(wrong_ctx.exception.status_code, 401)

            verify_api_key("test_ai_key_123")
            ok = generate_plan_endpoint(GeneratePlanRequest(tasks=[], available_minutes=60))
            self.assertEqual(ok["available_minutes"], 60)
        finally:
            if prev_key is None:
                os.environ.pop("AI_SERVICE_API_KEY", None)
            else:
                os.environ["AI_SERVICE_API_KEY"] = prev_key


if __name__ == "__main__":
    unittest.main()
