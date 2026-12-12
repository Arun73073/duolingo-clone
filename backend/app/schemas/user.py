from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field

from app.schemas.course import CourseSchema


class UserStatsSchema(BaseModel):
    xp: int
    hearts: int
    max_hearts: int
    gems: int
    current_streak: int
    longest_streak: int
    daily_xp_goal: int
    today_xp: int = 0
    last_activity_date: Optional[date] = None
    next_heart_in_seconds: Optional[int] = None
    active_course_id: Optional[int] = None
    sound_effects: bool = True
    spoken_audio: bool = True
    auto_pronounce: bool = True
    speech_speed: str = "normal"
    animations_enabled: bool = True
    daily_reminder: bool = True
    claimed_chest_unit_ids: List[int] = []


class AchievementSchema(BaseModel):
    id: int
    code: str
    title: str
    description: str
    icon: str
    unlocked: bool
    unlocked_at: Optional[datetime] = None


class DailyActivitySchema(BaseModel):
    activity_date: date
    xp_earned: int
    lessons_completed: int


class DailyQuestSchema(BaseModel):
    id: str
    title: str
    description: str
    icon: str
    current: int
    target: int
    reward_label: str
    is_completed: bool


class UserProfileSchema(BaseModel):
    id: int
    username: str
    display_name: str
    email: str
    avatar_color: str
    completed_lessons_count: int
    completed_skills_count: int
    stats: UserStatsSchema
    achievements: List[AchievementSchema]
    recent_activity: List[DailyActivitySchema]
    courses_progress: List[CourseSchema] = []
    daily_quests: List[DailyQuestSchema] = []


class SettingsUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    daily_xp_goal: Optional[int] = Field(default=None, ge=10, le=200)
    active_course_id: Optional[int] = None
    sound_effects: Optional[bool] = None
    spoken_audio: Optional[bool] = None
    auto_pronounce: Optional[bool] = None
    speech_speed: Optional[str] = Field(default=None, pattern="^(normal|slow)$")
    animations_enabled: Optional[bool] = None
    daily_reminder: Optional[bool] = None


class ClaimChestRequest(BaseModel):
    unit_id: int


class ClaimChestResponse(BaseModel):
    gems_awarded: int
    total_gems: int
    claimed_chest_unit_ids: List[int]
    message: str


class SwitchCourseRequest(BaseModel):
    course_id: int


class RefillHeartsRequest(BaseModel):
    method: str = Field(default="gems", pattern="^(gems|practice)$")


class RefillHeartsResponse(BaseModel):
    hearts: int
    max_hearts: int
    gems: int
    message: str


class LeaderboardEntrySchema(BaseModel):
    rank: int
    user_id: int
    username: str
    display_name: str
    avatar_color: str
    xp: int
    current_streak: int
    is_current_user: bool
