import json
from datetime import date, timedelta
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Achievement,
    Course,
    DailyActivity,
    LessonAttempt,
    Unit,
    User,
    UserAchievement,
    UserSkillProgress,
    UserStats,
)
from app.routers.courses import build_course_summaries
from app.schemas import (
    AchievementSchema,
    ClaimChestRequest,
    ClaimChestResponse,
    DailyActivitySchema,
    DailyQuestSchema,
    LeaderboardEntrySchema,
    RefillHeartsRequest,
    RefillHeartsResponse,
    SettingsUpdateRequest,
    SwitchCourseRequest,
    UserProfileSchema,
    UserStatsSchema,
)
from app.services import (
    HEART_REFILL_GEM_COST,
    compute_daily_quests,
    get_current_user,
    sync_hearts,
)
from app.services.gamification import utc_now

router = APIRouter(prefix="/api", tags=["Users, Gamification & Leaderboard"])


@router.get("/users/me", response_model=UserProfileSchema)
def get_my_profile(db: Session = Depends(get_db)):
    user = get_current_user(db)
    stats = user.stats
    next_heart_seconds = sync_hearts(stats, db)

    today = date.today()
    today_activity = (
        db.query(DailyActivity)
        .filter(
            DailyActivity.user_id == user.id,
            DailyActivity.activity_date == today,
        )
        .first()
    )
    today_xp = today_activity.xp_earned if today_activity else 0

    completed_lessons_count = (
        db.query(LessonAttempt.lesson_id)
        .filter(
            LessonAttempt.user_id == user.id,
            LessonAttempt.is_completed == True,  # noqa: E712
        )
        .distinct()
        .count()
    )
    completed_skills_count = (
        db.query(UserSkillProgress)
        .filter(
            UserSkillProgress.user_id == user.id,
            UserSkillProgress.is_completed == True,  # noqa: E712
        )
        .count()
    )

    all_achievements = db.query(Achievement).order_by(Achievement.id.asc()).all()
    unlocked_map = {
        ua.achievement_id: ua.unlocked_at
        for ua in db.query(UserAchievement)
        .filter(UserAchievement.user_id == user.id)
        .all()
    }
    achievement_list = [
        AchievementSchema(
            id=ach.id,
            code=ach.code,
            title=ach.title,
            description=ach.description,
            icon=ach.icon,
            unlocked=(ach.id in unlocked_map),
            unlocked_at=unlocked_map.get(ach.id),
        )
        for ach in all_achievements
    ]

    # Build a full 7-day calendar window (today and the previous 6 days)
    activity_by_date = {
        row.activity_date: row
        for row in db.query(DailyActivity)
        .filter(
            DailyActivity.user_id == user.id,
            DailyActivity.activity_date >= today - timedelta(days=6),
        )
        .all()
    }
    recent_activity: List[DailyActivitySchema] = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        row = activity_by_date.get(d)
        recent_activity.append(
            DailyActivitySchema(
                activity_date=d,
                xp_earned=row.xp_earned if row else 0,
                lessons_completed=row.lessons_completed if row else 0,
            )
        )

    quests_data = compute_daily_quests(db, user, stats)
    courses_progress = build_course_summaries(db, user)

    return UserProfileSchema(
        id=user.id,
        username=user.username,
        display_name=user.display_name or user.username,
        email=user.email,
        avatar_color=user.avatar_color or "#58CC02",
        completed_lessons_count=completed_lessons_count,
        completed_skills_count=completed_skills_count,
        stats=UserStatsSchema(
            xp=stats.xp,
            hearts=stats.hearts,
            max_hearts=stats.max_hearts,
            gems=stats.gems,
            current_streak=stats.current_streak,
            longest_streak=stats.longest_streak,
            daily_xp_goal=stats.daily_xp_goal,
            today_xp=today_xp,
            last_activity_date=stats.last_activity_date,
            next_heart_in_seconds=next_heart_seconds,
            active_course_id=stats.active_course_id,
            sound_effects=stats.sound_effects,
            spoken_audio=stats.spoken_audio,
            auto_pronounce=stats.auto_pronounce,
            speech_speed=stats.speech_speed or "normal",
            animations_enabled=stats.animations_enabled,
            daily_reminder=stats.daily_reminder,
            claimed_chest_unit_ids=json.loads(stats.claimed_chests_json or "[]"),
        ),
        achievements=achievement_list,
        recent_activity=recent_activity,
        courses_progress=courses_progress,
        daily_quests=[DailyQuestSchema(**q) for q in quests_data],
    )


@router.patch("/users/me/course", response_model=UserProfileSchema)
def switch_active_course(
    payload: SwitchCourseRequest, db: Session = Depends(get_db)
):
    user = get_current_user(db)
    course = db.query(Course).filter(Course.id == payload.course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")

    user.stats.active_course_id = course.id
    db.commit()
    return get_my_profile(db)


@router.patch("/users/me/settings", response_model=UserProfileSchema)
def update_my_settings(
    payload: SettingsUpdateRequest, db: Session = Depends(get_db)
):
    user = get_current_user(db)
    stats = user.stats

    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()
    if payload.daily_xp_goal is not None:
        stats.daily_xp_goal = payload.daily_xp_goal
    if payload.active_course_id is not None:
        course = (
            db.query(Course).filter(Course.id == payload.active_course_id).first()
        )
        if not course:
            raise HTTPException(status_code=404, detail="Selected course not found.")
        stats.active_course_id = course.id
    if payload.sound_effects is not None:
        stats.sound_effects = payload.sound_effects
    if payload.spoken_audio is not None:
        stats.spoken_audio = payload.spoken_audio
    if payload.auto_pronounce is not None:
        stats.auto_pronounce = payload.auto_pronounce
    if payload.speech_speed is not None:
        stats.speech_speed = payload.speech_speed
    if payload.animations_enabled is not None:
        stats.animations_enabled = payload.animations_enabled
    if payload.daily_reminder is not None:
        stats.daily_reminder = payload.daily_reminder

    db.commit()
    return get_my_profile(db)


@router.post("/users/me/claim-chest", response_model=ClaimChestResponse)
def claim_unit_chest(
    payload: ClaimChestRequest, db: Session = Depends(get_db)
):
    """Award +15 Gems once per unit when opening a treasure chest node on the path."""
    user = get_current_user(db)
    stats = user.stats
    unit = db.query(Unit).filter(Unit.id == payload.unit_id).first()
    if not unit:
        raise HTTPException(status_code=404, detail="Unit not found.")

    claimed_ids = json.loads(stats.claimed_chests_json or "[]")
    if payload.unit_id in claimed_ids:
        return ClaimChestResponse(
            gems_awarded=0,
            total_gems=stats.gems,
            claimed_chest_unit_ids=claimed_ids,
            message="You already claimed this unit's treasure chest!",
        )

    gems_awarded = 15
    stats.gems += gems_awarded
    claimed_ids.append(payload.unit_id)
    stats.claimed_chests_json = json.dumps(claimed_ids)
    db.commit()

    return ClaimChestResponse(
        gems_awarded=gems_awarded,
        total_gems=stats.gems,
        claimed_chest_unit_ids=claimed_ids,
        message=f"Chest opened! You found +{gems_awarded} Gems!",
    )


@router.post("/users/me/refill-hearts", response_model=RefillHeartsResponse)
def refill_hearts(payload: RefillHeartsRequest, db: Session = Depends(get_db)):
    user = get_current_user(db)
    stats = user.stats
    sync_hearts(stats, db)

    if stats.hearts >= stats.max_hearts:
        return RefillHeartsResponse(
            hearts=stats.hearts,
            max_hearts=stats.max_hearts,
            gems=stats.gems,
            message="Your hearts are already full!",
        )

    if payload.method == "gems":
        if stats.gems < HEART_REFILL_GEM_COST:
            raise HTTPException(
                status_code=400,
                detail=f"Not enough gems! You need {HEART_REFILL_GEM_COST} gems to refill hearts.",
            )
        stats.gems -= HEART_REFILL_GEM_COST
        stats.hearts = stats.max_hearts
        stats.hearts_updated_at = utc_now()
        db.commit()
        return RefillHeartsResponse(
            hearts=stats.hearts,
            max_hearts=stats.max_hearts,
            gems=stats.gems,
            message=f"Hearts refilled to {stats.max_hearts} for {HEART_REFILL_GEM_COST} gems!",
        )

    stats.hearts = stats.max_hearts
    stats.hearts_updated_at = utc_now()
    db.commit()
    return RefillHeartsResponse(
        hearts=stats.hearts,
        max_hearts=stats.max_hearts,
        gems=stats.gems,
        message="Hearts recharged! Ready to keep learning.",
    )


@router.get("/leaderboard", response_model=List[LeaderboardEntrySchema])
def get_leaderboard(db: Session = Depends(get_db)):
    current_user = get_current_user(db)
    rows = (
        db.query(User, UserStats)
        .join(UserStats, User.id == UserStats.user_id)
        .order_by(UserStats.xp.desc(), UserStats.current_streak.desc())
        .all()
    )

    leaderboard: List[LeaderboardEntrySchema] = []
    for idx, (u, s) in enumerate(rows, start=1):
        leaderboard.append(
            LeaderboardEntrySchema(
                rank=idx,
                user_id=u.id,
                username=u.username,
                display_name=u.display_name or u.username,
                avatar_color=u.avatar_color or "#58CC02",
                xp=s.xp,
                current_streak=s.current_streak,
                is_current_user=(u.id == current_user.id),
            )
        )
    return leaderboard


@router.get("/achievements", response_model=List[AchievementSchema])
def list_achievements(db: Session = Depends(get_db)):
    user = get_current_user(db)
    all_achievements = db.query(Achievement).order_by(Achievement.id.asc()).all()
    unlocked_map = {
        ua.achievement_id: ua.unlocked_at
        for ua in db.query(UserAchievement)
        .filter(UserAchievement.user_id == user.id)
        .all()
    }
    return [
        AchievementSchema(
            id=ach.id,
            code=ach.code,
            title=ach.title,
            description=ach.description,
            icon=ach.icon,
            unlocked=(ach.id in unlocked_map),
            unlocked_at=unlocked_map.get(ach.id),
        )
        for ach in all_achievements
    ]
