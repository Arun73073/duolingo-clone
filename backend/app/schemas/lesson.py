from typing import Any, List, Optional
from pydantic import BaseModel
from app.schemas.user import AchievementSchema


class ExercisePublicSchema(BaseModel):
    """Exercise sent to the frontend (intentionally omits correct_answer)."""

    id: int
    exercise_type: str
    prompt: str
    question_text: Optional[str] = None
    options: Any = None
    hint: Optional[str] = None
    order_index: int
    prompt_lang: str = "en-GB"
    question_lang: str = "en-GB"
    options_lang: Any = None
    correct_answer_lang: str = "en-GB"
    hint_lang: str = "en-GB"


class LessonStartResponse(BaseModel):
    attempt_id: int
    lesson_id: int
    lesson_title: str
    skill_title: str
    course_language_code: str = "hi"
    target_locale: str = "hi-IN"
    xp_reward: int
    hearts: int
    max_hearts: int
    exercises: List[ExercisePublicSchema]


class CheckPairRequest(BaseModel):
    exercise_id: int
    left_item: str
    right_item: str


class CheckPairResponse(BaseModel):
    is_match: bool
    hearts_remaining: int
    out_of_hearts: bool


class SubmitAnswerRequest(BaseModel):
    exercise_id: int
    # String for multiple_choice / word_bank / fill_blank / type_answer,
    # or dict/JSON string for match_pairs
    user_answer: Any


class SubmitAnswerResponse(BaseModel):
    is_correct: bool
    correct_answer: Any
    correct_answer_lang: str = "en-GB"
    explanation: Optional[str] = None
    explanation_lang: str = "en-GB"
    hearts_remaining: int
    out_of_hearts: bool
    already_answered: bool = False


class CompleteLessonResponse(BaseModel):
    attempt_id: int
    lesson_id: int
    xp_earned: int
    base_xp: int
    accuracy_bonus_xp: int
    total_xp: int
    gems_earned: int
    total_gems: int
    accuracy: int
    mistakes_count: int
    current_streak: int
    longest_streak: int
    today_xp: int
    daily_xp_goal: int
    skill_completed: bool
    unit_completed: bool = False
    unlocked_next_skill_title: Optional[str] = None
    newly_unlocked_achievements: List[AchievementSchema]
