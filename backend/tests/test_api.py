import os
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, ensure_sqlite_columns, get_db
from app.main import app
from app.models import Course, LessonAttempt, Skill, Unit, User, UserSkillProgress
from app.seed import seed_database
from app.services.gamification import normalize_text
from app.services.tts import (
    MEMORY_AUDIO_CACHE,
    _is_macos_say_available,
    _parse_say_voices_output,
    discover_macos_voices,
    normalize_speech_lang,
)


class DuolingoBackendTests(unittest.TestCase):
    def setUp(self):
        self.db_fd, self.db_path = tempfile.mkstemp(suffix=".db")
        test_engine = create_engine(
            f"sqlite:///{self.db_path}",
            connect_args={"check_same_thread": False},
        )
        self.TestingSessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=test_engine
        )
        Base.metadata.create_all(bind=test_engine)
        ensure_sqlite_columns(test_engine)

        db = self.TestingSessionLocal()
        seed_database(db)
        db.close()

        def override_get_db():
            session = self.TestingSessionLocal()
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

    def test_multi_course_seed_and_default_hindi(self):
        courses_res = self.client.get("/api/courses")
        self.assertEqual(courses_res.status_code, 200)
        courses = courses_res.json()
        self.assertEqual(len(courses), 3)
        self.assertEqual([c["language_code"] for c in courses], ["hi", "es", "fr"])
        for c in courses:
            self.assertEqual(c["total_skills"], 24)
            self.assertEqual(c["total_lessons"], 48)

        # Default learning path is Hindi with 6 units
        path_res = self.client.get("/api/learning-path")
        self.assertEqual(path_res.status_code, 200)
        path_data = path_res.json()
        self.assertEqual(path_data["course"]["title"], "Hindi")
        self.assertEqual(path_data["course"]["flag_emoji"], "🇮🇳")
        self.assertEqual(len(path_data["units"]), 6)

        unit1_skills = path_data["units"][0]["skills"]
        self.assertTrue(unit1_skills[0]["is_completed"])  # Greetings completed
        self.assertTrue(unit1_skills[1]["is_unlocked"])   # Polite Phrases unlocked
        self.assertFalse(unit1_skills[1]["is_completed"])
        self.assertFalse(unit1_skills[2]["is_unlocked"])  # Numbers locked

        me_res = self.client.get("/api/users/me")
        self.assertEqual(me_res.status_code, 200)
        me_data = me_res.json()
        self.assertEqual(me_data["username"], "arun")
        self.assertEqual(me_data["stats"]["xp"], 145)
        self.assertEqual(len(me_data["recent_activity"]), 7)
        self.assertEqual(len(me_data["daily_quests"]), 3)
        self.assertEqual(len(me_data["courses_progress"]), 3)

    def test_course_switching_keeps_progress_isolated(self):
        courses = self.client.get("/api/courses").json()
        spanish = next(c for c in courses if c["language_code"] == "es")
        french = next(c for c in courses if c["language_code"] == "fr")

        # Switch active course to Spanish
        switch_res = self.client.patch(
            "/api/users/me/course", json={"course_id": spanish["id"]}
        )
        self.assertEqual(switch_res.status_code, 200)
        self.assertEqual(switch_res.json()["stats"]["active_course_id"], spanish["id"])
        # XP must NOT change or duplicate when switching courses
        self.assertEqual(switch_res.json()["stats"]["xp"], 145)

        es_path = self.client.get("/api/learning-path").json()
        self.assertEqual(es_path["course"]["language_code"], "es")
        self.assertEqual(es_path["course"]["completed_lessons"], 0)
        self.assertTrue(es_path["units"][0]["skills"][0]["is_unlocked"])

        # Complete first Spanish lesson and confirm French stays at 0 and Hindi keeps its 3 lessons
        es_lesson_id = es_path["units"][0]["skills"][0]["next_lesson_id"]
        start = self.client.post(f"/api/lessons/{es_lesson_id}/start").json()
        attempt_id = start["attempt_id"]
        answers = {
            "multiple_choice": "Hello",
            "word_bank": "Buenos días amigo",
            "match_pairs": {
                "Hola": "Hello",
                "Adiós": "Goodbye",
                "Buenos días": "Good morning",
                "Buenas noches": "Good night",
            },
            "fill_blank": "noches",
            "type_answer": "Goodbye",
        }
        for ex in start["exercises"]:
            res = self.client.post(
                f"/api/lessons/attempts/{attempt_id}/answer",
                json={"exercise_id": ex["id"], "user_answer": answers[ex["exercise_type"]]},
            )
            self.assertTrue(res.json()["is_correct"])

        comp = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete").json()
        self.assertEqual(comp["xp_earned"], 20)  # 15 + 5 bonus

        updated_courses = self.client.get("/api/courses").json()
        hi_summary = next(c for c in updated_courses if c["language_code"] == "hi")
        es_summary = next(c for c in updated_courses if c["language_code"] == "es")
        fr_summary = next(c for c in updated_courses if c["language_code"] == "fr")
        self.assertEqual(hi_summary["completed_lessons"], 3)
        self.assertEqual(es_summary["completed_lessons"], 1)
        self.assertEqual(fr_summary["completed_lessons"], 0)
        self.assertEqual(french["completed_lessons"], 0)

    def test_devanagari_normalization_preserves_matras(self):
        self.assertNotEqual(normalize_text("मैं"), normalize_text("म"))
        self.assertNotEqual(normalize_text("तुम"), normalize_text("तम"))
        self.assertEqual(normalize_text("नमस्ते।"), normalize_text("नमस्ते"))
        self.assertEqual(normalize_text("  कृपया  "), normalize_text("कृपया"))

    def test_lesson_flow_security_and_skill_unlock(self):
        path_data = self.client.get("/api/learning-path").json()
        polite_skill = path_data["units"][0]["skills"][1]
        next_lesson_id = polite_skill["next_lesson_id"]

        start_res = self.client.post(f"/api/lessons/{next_lesson_id}/start")
        self.assertEqual(start_res.status_code, 200)
        start_data = start_res.json()
        attempt_id = start_data["attempt_id"]
        exercises = start_data["exercises"]
        self.assertEqual(len(exercises), 5)

        for ex in exercises:
            self.assertNotIn("correct_answer", ex)

        premature = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete")
        self.assertEqual(premature.status_code, 400)

        wrong_res = self.client.post(
            f"/api/lessons/attempts/{attempt_id}/answer",
            json={"exercise_id": exercises[0]["id"], "user_answer": "Wrong choice"},
        )
        self.assertFalse(wrong_res.json()["is_correct"])
        self.assertEqual(wrong_res.json()["hearts_remaining"], 4)

        answers = {
            "word_bank": "मैं नहीं समझता",
            "match_pairs": {
                "हिन्दी": "Hindi",
                "अंग्रेज़ी": "English",
                "मदद": "Help",
                "स्वागत है": "Welcome",
            },
            "fill_blank": "कहाँ",
            "type_answer": "कृपया",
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

        complete_res = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete")
        self.assertEqual(complete_res.status_code, 200)
        comp_data = complete_res.json()
        self.assertEqual(comp_data["xp_earned"], 20)
        self.assertEqual(comp_data["total_xp"], 165)
        self.assertTrue(comp_data["skill_completed"])
        self.assertEqual(comp_data["unlocked_next_skill_title"], "Numbers 1 to 10")

        dup_res = self.client.post(f"/api/lessons/attempts/{attempt_id}/complete")
        self.assertEqual(dup_res.status_code, 400)

    def test_locked_lesson_and_hearts_refill_and_settings(self):
        path_data = self.client.get("/api/learning-path").json()
        locked_lesson_id = path_data["units"][1]["skills"][0]["lessons"][0]["id"]
        locked_res = self.client.post(f"/api/lessons/{locked_lesson_id}/start")
        self.assertEqual(locked_res.status_code, 403)

        patch_res = self.client.patch(
            "/api/users/me/settings",
            json={
                "daily_xp_goal": 100,
                "sound_effects": False,
                "spoken_audio": False,
                "auto_pronounce": False,
                "speech_speed": "slow",
                "animations_enabled": False,
            },
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.json()["stats"]["daily_xp_goal"], 100)
        self.assertFalse(patch_res.json()["stats"]["sound_effects"])
        self.assertFalse(patch_res.json()["stats"]["spoken_audio"])
        self.assertFalse(patch_res.json()["stats"]["auto_pronounce"])
        self.assertEqual(patch_res.json()["stats"]["speech_speed"], "slow")
        self.assertFalse(patch_res.json()["stats"]["animations_enabled"])

        # Claiming a unit chest awards +15 gems once only
        unit_id = path_data["units"][0]["id"]
        chest_res = self.client.post(
            "/api/users/me/claim-chest", json={"unit_id": unit_id}
        )
        self.assertEqual(chest_res.status_code, 200)
        self.assertEqual(chest_res.json()["gems_awarded"], 15)
        dup_chest = self.client.post(
            "/api/users/me/claim-chest", json={"unit_id": unit_id}
        )
        self.assertEqual(dup_chest.json()["gems_awarded"], 0)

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

        ok_pair = self.client.post(
            f"/api/lessons/attempts/{attempt_id}/check-pair",
            json={"exercise_id": match_ex["id"], "left_item": "हिन्दी", "right_item": "Hindi"},
        )
        self.assertTrue(ok_pair.json()["is_match"])
        self.assertEqual(ok_pair.json()["hearts_remaining"], 5)

        for _ in range(5):
            bad_pair = self.client.post(
                f"/api/lessons/attempts/{attempt_id}/check-pair",
                json={"exercise_id": match_ex["id"], "left_item": "हिन्दी", "right_item": "Water"},
            )
            self.assertFalse(bad_pair.json()["is_match"])

        self.assertEqual(bad_pair.json()["hearts_remaining"], 0)
        self.assertTrue(bad_pair.json()["out_of_hearts"])

        blocked = self.client.post(f"/api/lessons/{lesson_id}/start")
        self.assertEqual(blocked.status_code, 400)

        refill = self.client.post(
            "/api/users/me/refill-hearts", json={"method": "gems"}
        )
        self.assertEqual(refill.status_code, 200)
        self.assertEqual(refill.json()["hearts"], 5)
        self.assertEqual(refill.json()["gems"], 200)

    def test_cors_allows_localhost_3000_and_3001(self):
        for origin in ["http://localhost:3000", "http://localhost:3001"]:
            res = self.client.get(
                "/api/learning-path",
                headers={"Origin": origin},
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.headers.get("access-control-allow-origin"), origin)

    def test_safe_upgrade_from_single_course_db(self):
        db = self.TestingSessionLocal()
        db.query(LessonAttempt).delete()
        db.query(UserSkillProgress).delete()
        for c in db.query(Course).all():
            db.delete(c)
        db.flush()

        old_course = Course(
            title="Hindi",
            language_code="hi",
            from_language="English",
            flag_emoji="🇮🇳",
        )
        db.add(old_course)
        db.flush()
        old_unit = Unit(
            course_id=old_course.id,
            title="Old Unit",
            description="Old",
            order_index=1,
        )
        db.add(old_unit)
        db.flush()
        old_skill = Skill(unit_id=old_unit.id, title="Old Skill", order_index=1)
        db.add(old_skill)
        db.flush()
        main_user = db.query(User).filter(User.username == "arun").first()
        db.add(
            UserSkillProgress(
                user_id=main_user.id,
                skill_id=old_skill.id,
                completed_lessons=0,
                total_lessons=1,
                is_unlocked=True,
            )
        )
        db.commit()

        seed_database(db)

        courses = db.query(Course).all()
        self.assertEqual(len(courses), 3)
        self.assertEqual(db.query(Unit).count(), 18)
        self.assertEqual(db.query(User).count(), 7)
        self.assertEqual(db.query(UserSkillProgress).count(), 72)
        db.close()

    def test_free_tts_hindi_and_british_english(self):
        # All English variants normalize strictly to British English (en-GB)
        self.assertEqual(normalize_speech_lang("en-US"), "en-GB")
        self.assertEqual(normalize_speech_lang("en-GB"), "en-GB")
        self.assertEqual(normalize_speech_lang("hi_IN"), "hi-IN")
        self.assertEqual(normalize_speech_lang("hi-IN"), "hi-IN")
        self.assertEqual(normalize_speech_lang("es-ES"), "es-ES")
        self.assertEqual(normalize_speech_lang("fr-FR"), "fr-FR")

        # Voice parser selects genuine female British & Indian Hindi voices and never maps English to Hindi
        parsed = _parse_say_voices_output(
            "Daniel              en_GB    # Hello! My name is Daniel.\n"
            "Shelley (English (UK)) en_GB    # Hello! My name is Shelley.\n"
            "Lekha (Hindi (India)) hi_IN    # नमस्ते, मेरा नाम लेखा है।\n"
            "Samantha            en_US    # Hello! My name is Samantha.\n"
        )
        self.assertEqual(parsed["en-GB"], "Shelley (English (UK))")
        self.assertEqual(parsed["hi-IN"], "Lekha (Hindi (India))")

        no_hindi_parsed = _parse_say_voices_output(
            "Shelley (English (UK)) en_GB    # Hello! My name is Shelley.\n"
        )
        self.assertIsNone(no_hindi_parsed["hi-IN"])

        # When OS lacks Hindi voices, endpoint returns 503 with clear install instructions (never English fallback)
        with patch("app.services.tts._is_macos_say_available", return_value=False):
            status_res = self.client.get("/api/tts/status")
            self.assertEqual(status_res.status_code, 200)
            status_json = status_res.json()
            self.assertTrue(status_json["is_free"])
            self.assertFalse(status_json["configured"])
            self.assertFalse(status_json["hindi_available"])
            self.assertIn("System Settings", status_json["install_instructions"])

            unavail = self.client.post(
                "/api/tts", json={"text": "नमस्ते।", "lang": "hi-IN", "speed": "normal"}
            )
            self.assertEqual(unavail.status_code, 503)
            self.assertEqual(unavail.json()["detail"]["code"], "VOICE_UNAVAILABLE")
            self.assertIn(
                "System Settings", unavail.json()["detail"]["install_instructions"]
            )

        # On macOS, verify genuine free local synthesis (en-GB & hi-IN) + caching + Devanagari guard
        if _is_macos_say_available():
            from pathlib import Path

            MEMORY_AUDIO_CACHE.clear()
            voices = discover_macos_voices(force_refresh=True)
            self.assertIsNotNone(voices["en-GB"])
            self.assertIsNotNone(voices["hi-IN"])

            with tempfile.TemporaryDirectory() as tmp_cache:
                tmp_dir = Path(tmp_cache)
                with patch("app.services.tts.TTS_CACHE_DIR", tmp_dir):
                    status_live = self.client.get("/api/tts/status").json()
                    self.assertTrue(status_live["configured"])
                    self.assertTrue(status_live["is_free"])
                    self.assertEqual(status_live["provider"], "macos_say")
                    self.assertTrue(status_live["hindi_available"])

                    phrases = [
                        ("Hello. How are you?", "en-GB", voices["en-GB"]),
                        ("नमस्ते। आप कैसे हैं?", "hi-IN", voices["hi-IN"]),
                        ("शुभ रात्रि, दोस्त!", "en-GB", voices["hi-IN"]),
                    ]
                    for text, req_lang, expected_voice in phrases:
                        res = self.client.post(
                            "/api/tts",
                            json={"text": text, "lang": req_lang, "speed": "normal"},
                        )
                        self.assertEqual(res.status_code, 200)
                        self.assertEqual(res.headers.get("content-type"), "audio/wav")
                        self.assertEqual(res.headers.get("x-tts-provider"), "macos_say")
                        self.assertEqual(res.headers.get("x-tts-voice"), expected_voice)
                        self.assertTrue(res.content.startswith(b"RIFF"))
                        self.assertGreater(len(res.content), 10000)

                    # Replay must hit memory cache cleanly
                    mem_replay = self.client.post(
                        "/api/tts",
                        json={"text": "नमस्ते। आप कैसे हैं?", "lang": "hi-IN", "speed": "normal"},
                    )
                    self.assertEqual(mem_replay.status_code, 200)
                    self.assertEqual(mem_replay.headers.get("x-tts-cache"), "memory")

                    # Clear memory cache -> must hit disk cache cleanly
                    MEMORY_AUDIO_CACHE.clear()
                    disk_replay = self.client.post(
                        "/api/tts",
                        json={"text": "नमस्ते। आप कैसे हैं?", "lang": "hi-IN", "speed": "normal"},
                    )
                    self.assertEqual(disk_replay.status_code, 200)
                    self.assertEqual(disk_replay.headers.get("x-tts-cache"), "disk")

    def test_universal_database_language_metadata_and_future_content(self):
        import json
        from app.models import Exercise, Lesson
        from app.services.language import has_devanagari

        db = self.TestingSessionLocal()
        all_exercises = db.query(Exercise).all()
        self.assertEqual(len(all_exercises), 720)

        # Verify every single seeded exercise across ALL courses/units/lessons has explicit valid metadata
        for ex in all_exercises:
            self.assertEqual(ex.prompt_lang, "en-GB")
            self.assertIn(ex.question_lang, ("en-GB", "hi-IN", "es-ES", "fr-FR"))
            self.assertIn(ex.correct_answer_lang, ("en-GB", "hi-IN", "es-ES", "fr-FR"))

            if has_devanagari(ex.question_text):
                self.assertEqual(ex.question_lang, "hi-IN")
            if ex.exercise_type != "match_pairs" and has_devanagari(ex.correct_answer):
                self.assertEqual(ex.correct_answer_lang, "hi-IN")

            if ex.options_json:
                opts = json.loads(ex.options_json)
                opt_langs = json.loads(ex.options_lang_json)
                if ex.exercise_type == "match_pairs":
                    self.assertEqual(len(opt_langs["left"]), len(opts["left"]))
                    self.assertEqual(len(opt_langs["right"]), len(opts["right"]))
                    for item, item_lang in zip(opts["left"], opt_langs["left"]):
                        if has_devanagari(item):
                            self.assertEqual(item_lang, "hi-IN")
                else:
                    self.assertEqual(len(opt_langs), len(opts))
                    for opt, opt_lang in zip(opts, opt_langs):
                        if has_devanagari(opt):
                            self.assertEqual(opt_lang, "hi-IN")

        # Insert brand-new unannotated Hindi exercise into DB without hardcoding -> must resolve dynamically
        lesson_id = db.query(Lesson).first().id
        new_ex = Exercise(
            lesson_id=lesson_id,
            exercise_type="multiple_choice",
            prompt="Select the correct meaning",
            question_text="पुस्तकालय",
            options_json=json.dumps(["Library", "Hospital", "Station", "Market"]),
            correct_answer="Library",
            hint="A quiet place with books",
            explanation="'पुस्तकालय' means 'Library'.",
            order_index=99,
        )
        db.add(new_ex)
        db.commit()
        db.refresh(new_ex)

        start_res = self.client.post(f"/api/lessons/{lesson_id}/start")
        self.assertEqual(start_res.status_code, 200)
        payload = start_res.json()
        self.assertEqual(payload["course_language_code"], "hi")
        self.assertEqual(payload["target_locale"], "hi-IN")
        added_ex_json = next(e for e in payload["exercises"] if e["id"] == new_ex.id)
        self.assertEqual(added_ex_json["prompt_lang"], "en-GB")
        self.assertEqual(added_ex_json["question_lang"], "hi-IN")
        self.assertEqual(
            added_ex_json["options_lang"], ["en-GB", "en-GB", "en-GB", "en-GB"]
        )
        db.close()


if __name__ == "__main__":
    unittest.main()
