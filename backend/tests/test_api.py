import os
import tempfile
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.seed import seed_database


class DuolingoBackendTests(unittest.TestCase):
    def setUp(self):
        self.db_fd, self.db_path = tempfile.mkstemp(suffix=".db")
        test_engine = create_engine(
            f"sqlite:///{self.db_path}",
            connect_args={"check_same_thread": False},
        )
        TestingSessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=test_engine
        )
        Base.metadata.create_all(bind=test_engine)

        db = TestingSessionLocal()
        seed_database(db)
        db.close()

        def override_get_db():
            session = TestingSessionLocal()
            try:
                yield session
            finally:
                session.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)
        self.test_engine = test_engine

    def tearDown(self):
        app.dependency_overrides.clear()
        self.test_engine.dispose()
        os.close(self.db_fd)
        os.unlink(self.db_path)

    def test_learning_path_and_profile_seeded(self):
        path_res = self.client.get("/api/learning-path")
        self.assertEqual(path_res.status_code, 200)
        path_data = path_res.json()
        self.assertEqual(path_data["course"]["title"], "Spanish")
        self.assertEqual(len(path_data["units"]), 3)

        unit1_skills = path_data["units"][0]["skills"]
        self.assertTrue(unit1_skills[0]["is_completed"])  # Greetings completed
        self.assertTrue(unit1_skills[1]["is_unlocked"])   # Common Phrases unlocked
        self.assertFalse(unit1_skills[1]["is_completed"])
        self.assertFalse(unit1_skills[2]["is_unlocked"])  # People & Family locked

        me_res = self.client.get("/api/users/me")
        self.assertEqual(me_res.status_code, 200)
        me_data = me_res.json()
        self.assertEqual(me_data["username"], "arun")
        self.assertEqual(me_data["stats"]["xp"], 145)
        self.assertEqual(me_data["stats"]["hearts"], 5)

    def test_lesson_flow_security_and_skill_unlock(self):
        path_data = self.client.get("/api/learning-path").json()
        common_phrases_skill = path_data["units"][0]["skills"][1]
        next_lesson_id = common_phrases_skill["next_lesson_id"]

        start_res = self.client.post(f"/api/lessons/{next_lesson_id}/start")
        self.assertEqual(start_res.status_code, 200)
        start_data = start_res.json()
        attempt_id = start_data["attempt_id"]
        exercises = start_data["exercises"]
        self.assertEqual(len(exercises), 5)

        # Ensure correct_answer is NOT leaked to frontend
        for ex in exercises:
            self.assertNotIn("correct_answer", ex)

        # Cannot complete lesson before answering exercises
        premature = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete")
        self.assertEqual(premature.status_code, 400)

        # Submit one wrong answer (multiple_choice) and verify heart deduction
        wrong_res = self.client.post(
            f"/api/lessons/attempts/{attempt_id}/answer",
            json={"exercise_id": exercises[0]["id"], "user_answer": "Wrong choice"},
        )
        self.assertEqual(wrong_res.status_code, 200)
        self.assertFalse(wrong_res.json()["is_correct"])
        self.assertEqual(wrong_res.json()["hearts_remaining"], 4)

        # Answer remaining 4 exercises accurately for Asking Questions lesson
        answers = {
            "word_bank": "Yo no entiendo",
            "match_pairs": {
                "Español": "Spanish",
                "Inglés": "English",
                "Agua": "Water",
                "Ayuda": "Help",
            },
            "fill_blank": "está",
            "type_answer": "por favor",  # tests case-insensitive normalization
        }
        for ex in exercises[1:]:
            ans_res = self.client.post(
                f"/api/lessons/attempts/{attempt_id}/answer",
                json={
                    "exercise_id": ex["id"],
                    "user_answer": answers[ex["exercise_type"]],
                },
            )
            self.assertEqual(ans_res.status_code, 200)
            self.assertTrue(ans_res.json()["is_correct"])

        # Complete lesson
        complete_res = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete")
        self.assertEqual(complete_res.status_code, 200)
        comp_data = complete_res.json()
        self.assertEqual(comp_data["xp_earned"], 20)
        self.assertEqual(comp_data["total_xp"], 165)
        self.assertTrue(comp_data["skill_completed"])
        self.assertEqual(comp_data["unlocked_next_skill_title"], "People & Family")

        # Duplicate completion must be rejected
        dup_res = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete")
        self.assertEqual(dup_res.status_code, 400)

    def test_locked_lesson_and_hearts_refill_and_settings(self):
        path_data = self.client.get("/api/learning-path").json()
        locked_lesson_id = path_data["units"][1]["skills"][0]["lessons"][0]["id"]
        locked_res = self.client.post(f"/api/lessons/{locked_lesson_id}/start")
        self.assertEqual(locked_res.status_code, 403)

        # Settings update persists
        patch_res = self.client.patch(
            "/api/users/me/settings",
            json={"daily_xp_goal": 100, "sound_effects": False},
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["stats"]["daily_xp_goal"], 100)
        self.assertFalse(patch_res.json()["stats"]["sound_effects"])

        # Leaderboard works
        lb_res = self.client.get("/api/leaderboard")
        self.assertEqual(lb_res.status_code, 200)
        self.assertEqual(len(lb_res.json()), 7)
        self.assertEqual(lb_res.json()[0]["rank"], 1)

    def test_check_pair_out_of_hearts_and_refill(self):
        path_data = self.client.get("/api/learning-path").json()
        lesson_id = path_data["units"][0]["skills"][1]["next_lesson_id"]
        start_data = self.client.post(f"/api/lessons/{lesson_id}/start").json()
        attempt_id = start_data["attempt_id"]
        match_ex = next(
            ex for ex in start_data["exercises"] if ex["exercise_type"] == "match_pairs"
        )

        # Correct pair leaves hearts at 5
        ok_pair = self.client.post(
            f"/api/lessons/attempts/{attempt_id}/check-pair",
            json={"exercise_id": match_ex["id"], "left_item": "Español", "right_item": "Spanish"},
        )
        self.assertEqual(ok_pair.status_code, 200)
        self.assertTrue(ok_pair.json()["is_match"])
        self.assertEqual(ok_pair.json()["hearts_remaining"], 5)

        # Wrong pair 5 times drains all hearts
        for _ in range(5):
            bad_pair = self.client.post(
                f"/api/lessons/attempts/{attempt_id}/check-pair",
                json={"exercise_id": match_ex["id"], "left_item": "Español", "right_item": "Water"},
            )
            self.assertEqual(bad_pair.status_code, 200)
            self.assertFalse(bad_pair.json()["is_match"])

        self.assertEqual(bad_pair.json()["hearts_remaining"], 0)
        self.assertTrue(bad_pair.json()["out_of_hearts"])

        # Starting a new lesson while at 0 hearts returns 400 OUT_OF_HEARTS
        blocked = self.client.post(f"/api/lessons/{lesson_id}/start")
        self.assertEqual(blocked.status_code, 400)

        # Refill with gems costs 50 gems and restores 5 hearts
        refill = self.client.post(
            "/api/users/me/refill-hearts", json={"method": "gems"}
        )
        self.assertEqual(refill.status_code, 200)
        self.assertEqual(refill.json()["hearts"], 5)
        self.assertEqual(refill.json()["gems"], 200)


if __name__ == "__main__":
    unittest.main()
