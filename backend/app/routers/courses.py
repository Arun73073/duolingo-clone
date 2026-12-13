from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Course, LessonAttempt, Unit, User, UserSkillProgress
from app.schemas import (
    CourseSchema,
    LearningPathResponse,
    LessonSummarySchema,
    SkillPathSchema,
    UnitPathSchema,
)
from app.services import get_current_user
from app.services.language import course_code_to_locale

router = APIRouter(prefix="/api", tags=["Courses & Learning Path"])


def build_course_summaries(db: Session, user: User) -> List[CourseSchema]:
    """Build all courses with per-course skill and lesson completion counts."""
    completed_lesson_ids = {
        row[0]
        for row in db.query(LessonAttempt.lesson_id)
        .filter(
            LessonAttempt.user_id == user.id,
            LessonAttempt.is_completed == True,  # noqa: E712
        )
        .distinct()
        .all()
    }

    courses = db.query(Course).order_by(Course.id.asc()).all()
    result: List[CourseSchema] = []
    for course in courses:
        total_skills = 0
        completed_skills = 0
        total_lessons = 0
        completed_lessons = 0

        for unit in course.units:
            for skill in unit.skills:
                total_skills += 1
                skill_lesson_count = len(skill.lessons)
                skill_done_count = sum(
                    1 for lesson in skill.lessons if lesson.id in completed_lesson_ids
                )
                total_lessons += skill_lesson_count
                completed_lessons += skill_done_count
                if skill_lesson_count > 0 and skill_done_count >= skill_lesson_count:
                    completed_skills += 1

        result.append(
            CourseSchema(
                id=course.id,
                title=course.title,
                language_code=course.language_code,
                from_language=course.from_language,
                source_locale="en-GB",
                target_locale=course_code_to_locale(course.language_code),
                flag_emoji=course.flag_emoji,
                description=course.description,
                completed_skills=completed_skills,
                total_skills=total_skills,
                completed_lessons=completed_lessons,
                total_lessons=total_lessons,
            )
        )
    return result


@router.get("/courses", response_model=List[CourseSchema])
def list_courses(db: Session = Depends(get_db)):
    user = get_current_user(db)
    return build_course_summaries(db, user)


@router.get("/learning-path", response_model=LearningPathResponse)
def get_learning_path(
    course_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    user = get_current_user(db)
    target_course_id = course_id or (
        user.stats.active_course_id if user.stats else None
    )

    course = None
    if target_course_id:
        course = db.query(Course).filter(Course.id == target_course_id).first()
    if not course:
        course = db.query(Course).filter(Course.language_code == "hi").first()
    if not course:
        course = db.query(Course).order_by(Course.id.asc()).first()
    if not course:
        raise HTTPException(status_code=404, detail="No course found.")

    progress_rows = (
        db.query(UserSkillProgress)
        .filter(UserSkillProgress.user_id == user.id)
        .all()
    )
    progress_by_skill = {row.skill_id: row for row in progress_rows}

    completed_lesson_ids = {
        row[0]
        for row in db.query(LessonAttempt.lesson_id)
        .filter(
            LessonAttempt.user_id == user.id,
            LessonAttempt.is_completed == True,  # noqa: E712
        )
        .distinct()
        .all()
    }

    units = (
        db.query(Unit)
        .filter(Unit.course_id == course.id)
        .order_by(Unit.order_index.asc())
        .all()
    )

    unit_schemas: List[UnitPathSchema] = []
    course_completed_skills = 0
    course_total_skills = 0
    course_completed_lessons = 0
    course_total_lessons = 0

    for unit in units:
        skill_schemas: List[SkillPathSchema] = []
        unit_completed_skills = 0

        for skill in unit.skills:
            progress = progress_by_skill.get(skill.id)
            lessons_list: List[LessonSummarySchema] = []
            next_lesson_id = None

            for lesson in skill.lessons:
                done = lesson.id in completed_lesson_ids
                if not done and next_lesson_id is None:
                    next_lesson_id = lesson.id
                lessons_list.append(
                    LessonSummarySchema(
                        id=lesson.id,
                        title=lesson.title,
                        order_index=lesson.order_index,
                        xp_reward=lesson.xp_reward,
                        is_completed=done,
                    )
                )

            if next_lesson_id is None and skill.lessons:
                next_lesson_id = skill.lessons[0].id

            total_lessons = len(skill.lessons)
            completed_lessons = sum(1 for item in lessons_list if item.is_completed)
            is_unlocked = (
                progress.is_unlocked
                if progress
                else (unit.order_index == 1 and skill.order_index == 1)
            )
            is_completed = completed_lessons >= total_lessons and total_lessons > 0

            course_total_skills += 1
            course_total_lessons += total_lessons
            course_completed_lessons += completed_lessons
            if is_completed:
                unit_completed_skills += 1
                course_completed_skills += 1

            skill_schemas.append(
                SkillPathSchema(
                    id=skill.id,
                    title=skill.title,
                    description=skill.description,
                    icon=skill.icon,
                    color=skill.color,
                    order_index=skill.order_index,
                    guidebook_tips=skill.guidebook_tips,
                    completed_lessons=completed_lessons,
                    total_lessons=total_lessons,
                    is_unlocked=is_unlocked,
                    is_completed=is_completed,
                    next_lesson_id=next_lesson_id,
                    lessons=lessons_list,
                )
            )

        total_unit_skills = len(skill_schemas)
        unit_schemas.append(
            UnitPathSchema(
                id=unit.id,
                title=unit.title,
                description=unit.description,
                color=unit.color,
                order_index=unit.order_index,
                completed_skills=unit_completed_skills,
                total_skills=total_unit_skills,
                is_completed=(
                    total_unit_skills > 0 and unit_completed_skills >= total_unit_skills
                ),
                skills=skill_schemas,
            )
        )

    return LearningPathResponse(
        course=CourseSchema(
            id=course.id,
            title=course.title,
            language_code=course.language_code,
            from_language=course.from_language,
            source_locale="en-GB",
            target_locale=course_code_to_locale(course.language_code),
            flag_emoji=course.flag_emoji,
            description=course.description,
            completed_skills=course_completed_skills,
            total_skills=course_total_skills,
            completed_lessons=course_completed_lessons,
            total_lessons=course_total_lessons,
        ),
        units=unit_schemas,
    )
