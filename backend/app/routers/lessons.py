import json
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    DailyActivity,
    Exercise,
    Lesson,
    LessonAttempt,
    UserSkillProgress,
)
from app.schemas import (
    AchievementSchema,
    CheckPairRequest,
    CheckPairResponse,
    CompleteLessonResponse,
    ExercisePublicSchema,
    LessonStartResponse,
    SubmitAnswerRequest,
    SubmitAnswerResponse,
)
from app.services import (
    get_current_user,
    sync_hearts,
    unlock_eligible_achievements,
    update_skill_progress_after_lesson,
    update_streak_and_daily_activity,
    validate_exercise_answer,
)
from app.services.language import course_code_to_locale, resolve_exercise_metadata

router = APIRouter(prefix="/api/lessons", tags=["Lessons"])


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@router.post("/{lesson_id}/start", response_model=LessonStartResponse)
def start_lesson(lesson_id: int, db: Session = Depends(get_db)):
    user = get_current_user(db)
    stats = user.stats
    sync_hearts(stats, db)

    if stats.hearts <= 0:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "OUT_OF_HEARTS",
                "message": "You are out of hearts! Refill your hearts to start this lesson.",
            },
        )

    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found.")

    progress = (
        db.query(UserSkillProgress)
        .filter(
            UserSkillProgress.user_id == user.id,
            UserSkillProgress.skill_id == lesson.skill_id,
        )
        .first()
    )
    if progress and not progress.is_unlocked:
        raise HTTPException(
            status_code=403,
            detail="Complete earlier skills first to unlock this lesson.",
        )

    exercises = (
        db.query(Exercise)
        .filter(Exercise.lesson_id == lesson.id)
        .order_by(Exercise.order_index.asc())
        .all()
    )

    attempt = LessonAttempt(
        user_id=user.id,
        lesson_id=lesson.id,
        score=0,
        total_questions=len(exercises),
        mistakes_count=0,
        xp_earned=0,
        hearts_remaining=stats.hearts,
        answered_exercise_ids="[]",
        is_completed=False,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    course = lesson.skill.unit.course if lesson.skill and lesson.skill.unit else None
    course_language_code = course.language_code if course else "hi"
    target_locale = course_code_to_locale(course_language_code)

    public_exercises: List[ExercisePublicSchema] = []
    for ex in exercises:
        parsed_options = json.loads(ex.options_json) if ex.options_json else None
        lang_meta = resolve_exercise_metadata(ex, target_locale)
        public_exercises.append(
            ExercisePublicSchema(
                id=ex.id,
                exercise_type=ex.exercise_type,
                prompt=ex.prompt,
                question_text=ex.question_text,
                options=parsed_options,
                hint=ex.hint,
                order_index=ex.order_index,
                prompt_lang=lang_meta["prompt_lang"],
                question_lang=lang_meta["question_lang"],
                options_lang=lang_meta["options_lang"],
                correct_answer_lang=lang_meta["correct_answer_lang"],
                hint_lang=lang_meta["hint_lang"],
            )
        )

    return LessonStartResponse(
        attempt_id=attempt.id,
        lesson_id=lesson.id,
        lesson_title=lesson.title,
        skill_title=lesson.skill.title,
        course_language_code=course_language_code,
        target_locale=target_locale,
        xp_reward=lesson.xp_reward,
        hearts=stats.hearts,
        max_hearts=stats.max_hearts,
        exercises=public_exercises,
    )


@router.post("/attempts/{attempt_id}/check-pair", response_model=CheckPairResponse)
def check_single_pair(
    attempt_id: int, payload: CheckPairRequest, db: Session = Depends(get_db)
):
    """Validate one (left, right) pair during a match_pairs exercise."""
    user = get_current_user(db)
    stats = user.stats
    sync_hearts(stats, db)

    attempt = (
        db.query(LessonAttempt)
        .filter(
            LessonAttempt.id == attempt_id,
            LessonAttempt.user_id == user.id,
        )
        .first()
    )
    if not attempt:
        raise HTTPException(status_code=404, detail="Lesson attempt not found.")
    if attempt.is_completed:
        raise HTTPException(status_code=400, detail="Lesson attempt is already completed.")
    if stats.hearts <= 0:
        raise HTTPException(
            status_code=400,
            detail={"code": "OUT_OF_HEARTS", "message": "No hearts remaining."},
        )

    exercise = (
        db.query(Exercise)
        .filter(
            Exercise.id == payload.exercise_id,
            Exercise.lesson_id == attempt.lesson_id,
            Exercise.exercise_type == "match_pairs",
        )
        .first()
    )
    if not exercise:
        raise HTTPException(status_code=404, detail="Match pairs exercise not found.")

    expected_map = json.loads(exercise.correct_answer)
    is_match = expected_map.get(payload.left_item) == payload.right_item

    if not is_match:
        stats.hearts = max(0, stats.hearts - 1)
        stats.hearts_updated_at = utc_now()
        attempt.mistakes_count += 1
        attempt.hearts_remaining = stats.hearts
        db.commit()

    return CheckPairResponse(
        is_match=is_match,
        hearts_remaining=stats.hearts,
        out_of_hearts=(stats.hearts <= 0),
    )


@router.post("/attempts/{attempt_id}/answer", response_model=SubmitAnswerResponse)
def submit_exercise_answer(
    attempt_id: int, payload: SubmitAnswerRequest, db: Session = Depends(get_db)
):
    user = get_current_user(db)
    stats = user.stats
    sync_hearts(stats, db)

    attempt = (
        db.query(LessonAttempt)
        .filter(
            LessonAttempt.id == attempt_id,
            LessonAttempt.user_id == user.id,
        )
        .first()
    )
    if not attempt:
        raise HTTPException(status_code=404, detail="Lesson attempt not found.")
    if attempt.is_completed:
        raise HTTPException(status_code=400, detail="Lesson attempt already completed.")
    if stats.hearts <= 0:
        raise HTTPException(
            status_code=400,
            detail={"code": "OUT_OF_HEARTS", "message": "No hearts remaining."},
        )

    exercise = (
        db.query(Exercise)
        .filter(
            Exercise.id == payload.exercise_id,
            Exercise.lesson_id == attempt.lesson_id,
        )
        .first()
    )
    if not exercise:
        raise HTTPException(status_code=404, detail="Exercise not found in this lesson.")

    course = (
        attempt.lesson.skill.unit.course
        if attempt.lesson and attempt.lesson.skill and attempt.lesson.skill.unit
        else None
    )
    target_locale = course_code_to_locale(course.language_code if course else "hi")
    lang_meta = resolve_exercise_metadata(exercise, target_locale)

    answered_ids = json.loads(attempt.answered_exercise_ids or "[]")
    if exercise.id in answered_ids:
        display_answer = (
            json.loads(exercise.correct_answer)
            if exercise.exercise_type == "match_pairs"
            else exercise.correct_answer
        )
        return SubmitAnswerResponse(
            is_correct=True,
            correct_answer=display_answer,
            correct_answer_lang=lang_meta["correct_answer_lang"],
            explanation=exercise.explanation,
            explanation_lang=lang_meta["explanation_lang"],
            hearts_remaining=stats.hearts,
            out_of_hearts=(stats.hearts <= 0),
            already_answered=True,
        )

    is_correct, display_answer = validate_exercise_answer(exercise, payload.user_answer)

    answered_ids.append(exercise.id)
    attempt.answered_exercise_ids = json.dumps(answered_ids)

    if is_correct:
        attempt.score += 1
    else:
        attempt.mistakes_count += 1
        stats.hearts = max(0, stats.hearts - 1)
        stats.hearts_updated_at = utc_now()

    attempt.hearts_remaining = stats.hearts
    db.commit()

    return SubmitAnswerResponse(
        is_correct=is_correct,
        correct_answer=display_answer,
        correct_answer_lang=lang_meta["correct_answer_lang"],
        explanation=exercise.explanation,
        explanation_lang=lang_meta["explanation_lang"],
        hearts_remaining=stats.hearts,
        out_of_hearts=(stats.hearts <= 0),
        already_answered=False,
    )


@router.post("/attempts/{attempt_id}/complete", response_model=CompleteLessonResponse)
def complete_lesson(attempt_id: int, db: Session = Depends(get_db)):
    user = get_current_user(db)
    stats = user.stats

    attempt = (
        db.query(LessonAttempt)
        .filter(
            LessonAttempt.id == attempt_id,
            LessonAttempt.user_id == user.id,
        )
        .first()
    )
    if not attempt:
        raise HTTPException(status_code=404, detail="Lesson attempt not found.")
    if attempt.is_completed:
        raise HTTPException(status_code=400, detail="This lesson attempt has already been completed.")

    answered_ids = json.loads(attempt.answered_exercise_ids or "[]")
    if len(answered_ids) < attempt.total_questions:
        raise HTTPException(
            status_code=400,
            detail="Please complete all exercises before finishing the lesson.",
        )

    if stats.hearts <= 0:
        raise HTTPException(
            status_code=400,
            detail={"code": "OUT_OF_HEARTS", "message": "Refill hearts before completing the lesson."},
        )

    lesson = attempt.lesson

    # Securely compute XP and gems on the backend
    base_xp = lesson.xp_reward
    accuracy = round((attempt.score / max(1, attempt.total_questions)) * 100)
    accuracy_bonus_xp = 5 if attempt.mistakes_count == 0 else 0
    xp_earned = base_xp + accuracy_bonus_xp
    gems_earned = 10 if attempt.mistakes_count == 0 else 5

    stats.xp += xp_earned
    stats.gems += gems_earned

    attempt.xp_earned = xp_earned
    attempt.is_completed = True
    attempt.completed_at = utc_now()
    db.flush()

    today_xp = update_streak_and_daily_activity(db, user, stats, xp_earned)
    skill_completed, unit_completed, unlocked_next_skill_title = (
        update_skill_progress_after_lesson(db, user, lesson)
    )
    db.flush()

    newly_unlocked = unlock_eligible_achievements(db, user, stats)
    db.commit()

    return CompleteLessonResponse(
        attempt_id=attempt.id,
        lesson_id=lesson.id,
        xp_earned=xp_earned,
        base_xp=base_xp,
        accuracy_bonus_xp=accuracy_bonus_xp,
        total_xp=stats.xp,
        gems_earned=gems_earned,
        total_gems=stats.gems,
        accuracy=accuracy,
        mistakes_count=attempt.mistakes_count,
        current_streak=stats.current_streak,
        longest_streak=stats.longest_streak,
        today_xp=today_xp,
        daily_xp_goal=stats.daily_xp_goal,
        skill_completed=skill_completed,
        unit_completed=unit_completed,
        unlocked_next_skill_title=unlocked_next_skill_title,
        newly_unlocked_achievements=[
            AchievementSchema(
                id=ach.id,
                code=ach.code,
                title=ach.title,
                description=ach.description,
                icon=ach.icon,
                unlocked=True,
                unlocked_at=utc_now(),
            )
            for ach in newly_unlocked
        ],
    )
