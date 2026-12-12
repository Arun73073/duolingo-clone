import json
import re
import unicodedata
from datetime import date, datetime, timedelta, timezone
from typing import Any, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import (
    Achievement,
    DailyActivity,
    Exercise,
    Lesson,
    LessonAttempt,
    Skill,
    Unit,
    User,
    UserAchievement,
    UserSkillProgress,
    UserStats,
)

HEART_REGEN_SECONDS = 30 * 60  # 1 heart every 30 minutes
HEART_REFILL_GEM_COST = 50


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_current_user(db: Session) -> User:
    """Return the active learner (defaults to seeded user 'arun')."""
    user = db.query(User).filter(User.username == "arun").first()
    if not user:
        user = db.query(User).order_by(User.id.asc()).first()
    if not user:
        raise ValueError("No learner found in database.")
    return user


def sync_hearts(stats: UserStats, db: Session) -> Optional[int]:
    """
    Regenerate hearts passively over time if below max_hearts.
    Returns seconds until the next heart regenerates, or None if already full.
    """
    if stats.hearts >= stats.max_hearts:
        return None

    now = utc_now()
    if not stats.hearts_updated_at:
        stats.hearts_updated_at = now
        db.commit()
        return HEART_REGEN_SECONDS

    elapsed = int((now - stats.hearts_updated_at).total_seconds())
    if elapsed >= HEART_REGEN_SECONDS:
        hearts_to_add = elapsed // HEART_REGEN_SECONDS
        stats.hearts = min(stats.max_hearts, stats.hearts + hearts_to_add)
        if stats.hearts >= stats.max_hearts:
            stats.hearts_updated_at = now
            db.commit()
            return None
        remainder = elapsed % HEART_REGEN_SECONDS
        stats.hearts_updated_at = now - timedelta(seconds=remainder)
        db.commit()
        return HEART_REGEN_SECONDS - remainder

    return HEART_REGEN_SECONDS - elapsed


def normalize_text(text: str) -> str:
    """
    Normalize text for beginner-friendly answer checking:
    keep Devanagari matras intact (NFC), strip only Latin accents,
    remove punctuation (including Hindi danda '।'), and collapse spaces.
    """
    cleaned = unicodedata.normalize("NFC", str(text or "").strip().lower())
    # Strip Latin combining accents without removing Devanagari vowel signs/halant
    cleaned = "".join(
        ch
        for ch in unicodedata.normalize("NFD", cleaned)
        if not (unicodedata.category(ch) == "Mn" and 0x0300 <= ord(ch) <= 0x036F)
    )
    cleaned = unicodedata.normalize("NFC", cleaned)
    # Remove common punctuation including Hindi danda (।)
    cleaned = re.sub(r"[.,!?¡¿।\"'’`]", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def validate_exercise_answer(
    exercise: Exercise, user_answer: Any
) -> Tuple[bool, Any]:
    """
    Check the user's answer against the backend-stored correct_answer.
    Returns (is_correct, display_correct_answer).
    """
    if exercise.exercise_type == "match_pairs":
        expected_map = json.loads(exercise.correct_answer)
        submitted = user_answer
        if isinstance(submitted, str):
            try:
                submitted = json.loads(submitted)
            except json.JSONDecodeError:
                return False, expected_map

        if not isinstance(submitted, dict):
            return False, expected_map

        if len(submitted) != len(expected_map):
            return False, expected_map

        for left_key, right_val in expected_map.items():
            if left_key not in submitted:
                return False, expected_map
            if normalize_text(submitted[left_key]) != normalize_text(right_val):
                return False, expected_map

        return True, expected_map

    # For multiple_choice, word_bank, fill_blank, and type_answer
    submitted_str = (
        " ".join(user_answer)
        if isinstance(user_answer, list)
        else str(user_answer or "")
    )
    normalized_submission = normalize_text(submitted_str)

    valid_answers = [exercise.correct_answer]
    if exercise.accepted_answers_json:
        valid_answers.extend(json.loads(exercise.accepted_answers_json))

    is_correct = any(
        normalized_submission == normalize_text(candidate)
        for candidate in valid_answers
    )
    return is_correct, exercise.correct_answer


def update_streak_and_daily_activity(
    db: Session, user: User, stats: UserStats, xp_earned: int
) -> int:
    """Update today's DailyActivity and the user's current/longest streak."""
    today = date.today()

    daily = (
        db.query(DailyActivity)
        .filter(
            DailyActivity.user_id == user.id,
            DailyActivity.activity_date == today,
        )
        .first()
    )
    if not daily:
        daily = DailyActivity(
            user_id=user.id,
            activity_date=today,
            xp_earned=0,
            lessons_completed=0,
        )
        db.add(daily)

    daily.xp_earned += xp_earned
    daily.lessons_completed += 1

    # Update streak based on previous activity date
    if stats.last_activity_date is None:
        stats.current_streak = 1
    elif stats.last_activity_date == today:
        if stats.current_streak == 0:
            stats.current_streak = 1
    elif stats.last_activity_date == today - timedelta(days=1):
        stats.current_streak += 1
    else:
        stats.current_streak = 1

    if stats.current_streak > stats.longest_streak:
        stats.longest_streak = stats.current_streak

    stats.last_activity_date = today
    return daily.xp_earned


def update_skill_progress_after_lesson(
    db: Session, user: User, lesson: Lesson
) -> Tuple[bool, bool, Optional[str]]:
    """
    Recalculate progress for the lesson's skill and unlock the next skill if completed.
    Returns (skill_completed, unit_completed, unlocked_next_skill_title).
    """
    skill = lesson.skill
    all_lessons = (
        db.query(Lesson)
        .filter(Lesson.skill_id == skill.id)
        .order_by(Lesson.order_index.asc())
        .all()
    )
    lesson_ids = [item.id for item in all_lessons]

    completed_lesson_ids = {
        row[0]
        for row in db.query(LessonAttempt.lesson_id)
        .filter(
            LessonAttempt.user_id == user.id,
            LessonAttempt.lesson_id.in_(lesson_ids),
            LessonAttempt.is_completed == True,  # noqa: E712
        )
        .distinct()
        .all()
    }

    progress = (
        db.query(UserSkillProgress)
        .filter(
            UserSkillProgress.user_id == user.id,
            UserSkillProgress.skill_id == skill.id,
        )
        .first()
    )
    if not progress:
        progress = UserSkillProgress(
            user_id=user.id,
            skill_id=skill.id,
            is_unlocked=True,
        )
        db.add(progress)

    was_already_completed = progress.is_completed
    progress.completed_lessons = len(completed_lesson_ids)
    progress.total_lessons = len(all_lessons)
    progress.is_unlocked = True
    progress.is_completed = progress.completed_lessons >= progress.total_lessons
    db.flush()

    unlocked_next_skill_title = None
    if progress.is_completed:
        # Find the next skill in the SAME course order (same unit or next unit)
        ordered_skills = (
            db.query(Skill)
            .join(Unit, Skill.unit_id == Unit.id)
            .filter(Unit.course_id == skill.unit.course_id)
            .order_by(Unit.order_index.asc(), Skill.order_index.asc())
            .all()
        )
        for idx, item in enumerate(ordered_skills):
            if item.id == skill.id and idx + 1 < len(ordered_skills):
                next_skill = ordered_skills[idx + 1]
                next_progress = (
                    db.query(UserSkillProgress)
                    .filter(
                        UserSkillProgress.user_id == user.id,
                        UserSkillProgress.skill_id == next_skill.id,
                    )
                    .first()
                )
                if not next_progress:
                    next_progress = UserSkillProgress(
                        user_id=user.id,
                        skill_id=next_skill.id,
                        completed_lessons=0,
                        total_lessons=len(next_skill.lessons),
                        is_unlocked=True,
                        is_completed=False,
                    )
                    db.add(next_progress)
                    unlocked_next_skill_title = next_skill.title
                elif not next_progress.is_unlocked:
                    next_progress.is_unlocked = True
                    unlocked_next_skill_title = next_skill.title
                break

    # Check whether every skill in this unit is now completed
    unit_skill_ids = [s.id for s in skill.unit.skills]
    completed_unit_skills = (
        db.query(UserSkillProgress)
        .filter(
            UserSkillProgress.user_id == user.id,
            UserSkillProgress.skill_id.in_(unit_skill_ids),
            UserSkillProgress.is_completed == True,  # noqa: E712
        )
        .count()
    )
    unit_completed = len(unit_skill_ids) > 0 and completed_unit_skills >= len(
        unit_skill_ids
    )

    skill_newly_completed = progress.is_completed and not was_already_completed
    return skill_newly_completed, unit_completed, unlocked_next_skill_title


def has_completed_any_unit(db: Session, user: User) -> bool:
    """Return True if the user has completed all skills in at least one unit."""
    completed_skill_ids = {
        row.skill_id
        for row in db.query(UserSkillProgress)
        .filter(
            UserSkillProgress.user_id == user.id,
            UserSkillProgress.is_completed == True,  # noqa: E712
        )
        .all()
    }
    for unit in db.query(Unit).all():
        unit_skill_ids = [s.id for s in unit.skills]
        if unit_skill_ids and all(sid in completed_skill_ids for sid in unit_skill_ids):
            return True
    return False


def unlock_eligible_achievements(
    db: Session, user: User, stats: UserStats
) -> List[Achievement]:
    """Check all achievements and unlock any the learner newly qualifies for."""
    completed_lessons_count = (
        db.query(LessonAttempt.lesson_id)
        .filter(
            LessonAttempt.user_id == user.id,
            LessonAttempt.is_completed == True,  # noqa: E712
        )
        .distinct()
        .count()
    )

    already_unlocked_ids = {
        row.achievement_id
        for row in db.query(UserAchievement)
        .filter(UserAchievement.user_id == user.id)
        .all()
    }

    unit_done = has_completed_any_unit(db, user)
    newly_unlocked: List[Achievement] = []
    all_achievements = db.query(Achievement).order_by(Achievement.id.asc()).all()

    for ach in all_achievements:
        if ach.id in already_unlocked_ids:
            continue

        if ach.code == "unit_complete" and not unit_done:
            continue

        qualified = True
        if ach.xp_threshold is not None and stats.xp < ach.xp_threshold:
            qualified = False
        if (
            ach.streak_threshold is not None
            and stats.current_streak < ach.streak_threshold
        ):
            qualified = False
        if (
            ach.lessons_threshold is not None
            and completed_lessons_count < ach.lessons_threshold
        ):
            qualified = False

        if qualified:
            db.add(UserAchievement(user_id=user.id, achievement_id=ach.id))
            newly_unlocked.append(ach)

    return newly_unlocked


def compute_daily_quests(db: Session, user: User, stats: UserStats) -> list:
    """Compute today's 3 daily quests from real database activity."""
    today = date.today()
    today_start = datetime.combine(today, datetime.min.time())

    daily = (
        db.query(DailyActivity)
        .filter(
            DailyActivity.user_id == user.id,
            DailyActivity.activity_date == today,
        )
        .first()
    )
    today_xp = daily.xp_earned if daily else 0
    today_lessons = daily.lessons_completed if daily else 0

    today_perfect = (
        db.query(LessonAttempt)
        .filter(
            LessonAttempt.user_id == user.id,
            LessonAttempt.is_completed == True,  # noqa: E712
            LessonAttempt.mistakes_count == 0,
            LessonAttempt.completed_at >= today_start,
        )
        .count()
    )

    xp_target = max(10, stats.daily_xp_goal)
    return [
        {
            "id": "daily_xp",
            "title": f"Earn {xp_target} XP today",
            "description": "Complete lessons in any language course.",
            "icon": "⚡",
            "current": min(today_xp, xp_target),
            "target": xp_target,
            "reward_label": "+10 Gems",
            "is_completed": today_xp >= xp_target,
        },
        {
            "id": "two_lessons",
            "title": "Complete 2 lessons today",
            "description": "Stay consistent with bite-sized practice.",
            "icon": "📚",
            "current": min(today_lessons, 2),
            "target": 2,
            "reward_label": "+15 Gems",
            "is_completed": today_lessons >= 2,
        },
        {
            "id": "perfect_lesson",
            "title": "Score a perfect lesson",
            "description": "Finish a lesson with 0 mistakes today.",
            "icon": "🎯",
            "current": min(today_perfect, 1),
            "target": 1,
            "reward_label": "+5 Bonus XP",
            "is_completed": today_perfect >= 1,
        },
    ]
