from typing import List, Optional
from pydantic import BaseModel


class LessonSummarySchema(BaseModel):
    id: int
    title: str
    order_index: int
    xp_reward: int
    is_completed: bool


class SkillPathSchema(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    icon: str
    color: str
    order_index: int
    guidebook_tips: Optional[str] = None
    completed_lessons: int
    total_lessons: int
    is_unlocked: bool
    is_completed: bool
    next_lesson_id: Optional[int] = None
    lessons: List[LessonSummarySchema]


class UnitPathSchema(BaseModel):
    id: int
    title: str
    description: str
    color: str
    order_index: int
    completed_skills: int = 0
    total_skills: int = 0
    is_completed: bool = False
    skills: List[SkillPathSchema]


class CourseSchema(BaseModel):
    id: int
    title: str
    language_code: str
    from_language: str
    source_locale: str = "en-GB"
    target_locale: str = "hi-IN"
    flag_emoji: str
    description: Optional[str] = None
    completed_skills: int = 0
    total_skills: int = 0
    completed_lessons: int = 0
    total_lessons: int = 0


class LearningPathResponse(BaseModel):
    course: CourseSchema
    units: List[UnitPathSchema]
