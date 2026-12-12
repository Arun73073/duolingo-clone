from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Course, LessonAttempt, Unit, UserSkillProgress
from app.schemas import (
    CourseSchema,
    LearningPathResponse,
    LessonSummarySchema,
    SkillPathSchema,
    UnitPathSchema,
)
from app.services import get_current_user

router = APIRouter(prefix="/api", tags=["Courses & Learning Path"])


@router.get("/courses", response_model=List[CourseSchema])
def list_courses(db: Session = Depends(get_db)):
    courses = db.query(Course).order_by(Course.id.asc()).all()
    return courses


@router.get("/learning-path", response_model=LearningPathResponse)
def get_learning_path(db: Session = Depends(get_db)):
    user = get_current_user(db)
    course = db.query(Course).order_by(Course.id.asc()).first()
    if not course:
        raise HTTPException(status_code=404, detail="No course found.")

    # Map skill_id -> UserSkillProgress for quick lookup
    progress_rows = (
        db.query(UserSkillProgress)
        .filter(UserSkillProgress.user_id == user.id)
        .all()
    )
    progress_by_skill = {row.skill_id: row for row in progress_rows}

    # Find which lessons the current user has completed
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
    for unit in units:
        skill_schemas: List[SkillPathSchema] = []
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

            # If all lessons in the skill are done, allow replaying the first lesson
            if next_lesson_id is None and skill.lessons:
                next_lesson_id = skill.lessons[0].id

            total_lessons = len(skill.lessons)
            completed_lessons = sum(1 for item in lessons_list if item.is_completed)
            is_unlocked = progress.is_unlocked if progress else (unit.order_index == 1 and skill.order_index == 1)
            is_completed = completed_lessons >= total_lessons and total_lessons > 0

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

        unit_schemas.append(
            UnitPathSchema(
                id=unit.id,
                title=unit.title,
                description=unit.description,
                color=unit.color,
                order_index=unit.order_index,
                skills=skill_schemas,
            )
        )

    return LearningPathResponse(
        course=CourseSchema(
            id=course.id,
            title=course.title,
            language_code=course.language_code,
            from_language=course.from_language,
            flag_emoji=course.flag_emoji,
            description=course.description,
        ),
        units=unit_schemas,
    )
