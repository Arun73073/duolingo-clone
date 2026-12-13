import json
from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.models import (
    Achievement,
    Course,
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
from app.seed_data import ALL_COURSES
from app.services.language import (
    backfill_exercise_language_metadata,
    compute_exercise_language_metadata,
    course_code_to_locale,
)

ACHIEVEMENTS_CATALOG = [
    {
        "code": "first_lesson",
        "title": "First Steps",
        "description": "Complete your very first lesson.",
        "icon": "🌱",
        "lessons_threshold": 1,
    },
    {
        "code": "xp_100",
        "title": "XP Hunter",
        "description": "Earn a total of 100 XP.",
        "icon": "⚡",
        "xp_threshold": 100,
    },
    {
        "code": "streak_3",
        "title": "Wildfire",
        "description": "Keep a learning streak for 3 days in a row.",
        "icon": "🔥",
        "streak_threshold": 3,
    },
    {
        "code": "lessons_5",
        "title": "Dedicated Learner",
        "description": "Finish 5 lessons across any skills.",
        "icon": "📚",
        "lessons_threshold": 5,
    },
    {
        "code": "xp_250",
        "title": "Rising Scholar",
        "description": "Reach 250 total XP.",
        "icon": "🦉",
        "xp_threshold": 250,
    },
    {
        "code": "xp_500",
        "title": "Language Sage",
        "description": "Reach 500 total XP.",
        "icon": "👑",
        "xp_threshold": 500,
    },
    {
        "code": "unit_complete",
        "title": "Unit Master",
        "description": "Complete every skill in any learning unit.",
        "icon": "🏆",
    },
]


def _ensure_achievements(db: Session) -> dict:
    """Create any missing achievements in the catalog and return code -> Achievement map."""
    existing = {a.code: a for a in db.query(Achievement).all()}
    for ach in ACHIEVEMENTS_CATALOG:
        if ach["code"] not in existing:
            obj = Achievement(**ach)
            db.add(obj)
            db.flush()
            existing[ach["code"]] = obj
    return existing


def _seed_users_and_achievements(db: Session) -> User:
    """Create main learner, leaderboard learners, daily activity history, and achievements."""
    today = date.today()

    learners_data = [
        {
            "username": "arun",
            "display_name": "Arun",
            "email": "arun@duolingo-clone.dev",
            "avatar_color": "#58CC02",
            "xp": 145,
            "hearts": 5,
            "gems": 250,
            "current_streak": 3,
            "longest_streak": 5,
            "daily_xp_goal": 50,
            "last_activity_date": today,
            "is_main": True,
        },
        {
            "username": "sofia_m",
            "display_name": "Sofia Martinez",
            "email": "sofia@example.com",
            "avatar_color": "#CE82FF",
            "xp": 420,
            "hearts": 5,
            "gems": 380,
            "current_streak": 12,
            "longest_streak": 15,
            "daily_xp_goal": 50,
            "last_activity_date": today,
        },
        {
            "username": "mateo_r",
            "display_name": "Mateo Rivera",
            "email": "mateo@example.com",
            "avatar_color": "#1CB0F6",
            "xp": 310,
            "hearts": 5,
            "gems": 210,
            "current_streak": 9,
            "longest_streak": 10,
            "daily_xp_goal": 30,
            "last_activity_date": today,
        },
        {
            "username": "priya_k",
            "display_name": "Priya Kapoor",
            "email": "priya@example.com",
            "avatar_color": "#FF9600",
            "xp": 240,
            "hearts": 4,
            "gems": 190,
            "current_streak": 7,
            "longest_streak": 8,
            "daily_xp_goal": 50,
            "last_activity_date": today,
        },
        {
            "username": "lucas_b",
            "display_name": "Lucas Bennett",
            "email": "lucas@example.com",
            "avatar_color": "#FF4B4B",
            "xp": 180,
            "hearts": 5,
            "gems": 150,
            "current_streak": 4,
            "longest_streak": 6,
            "daily_xp_goal": 30,
            "last_activity_date": today - timedelta(days=1),
        },
        {
            "username": "maya_l",
            "display_name": "Maya Lin",
            "email": "maya@example.com",
            "avatar_color": "#00CD9C",
            "xp": 95,
            "hearts": 5,
            "gems": 120,
            "current_streak": 2,
            "longest_streak": 4,
            "daily_xp_goal": 20,
            "last_activity_date": today,
        },
        {
            "username": "kenji_t",
            "display_name": "Kenji Tanaka",
            "email": "kenji@example.com",
            "avatar_color": "#FFC800",
            "xp": 60,
            "hearts": 3,
            "gems": 100,
            "current_streak": 1,
            "longest_streak": 2,
            "daily_xp_goal": 20,
            "last_activity_date": today - timedelta(days=1),
        },
    ]

    main_user = None
    for item in learners_data:
        user = User(
            username=item["username"],
            display_name=item["display_name"],
            email=item["email"],
            avatar_color=item["avatar_color"],
        )
        db.add(user)
        db.flush()

        stats = UserStats(
            user_id=user.id,
            xp=item["xp"],
            hearts=item["hearts"],
            max_hearts=5,
            gems=item["gems"],
            current_streak=item["current_streak"],
            longest_streak=item["longest_streak"],
            daily_xp_goal=item["daily_xp_goal"],
            last_activity_date=item["last_activity_date"],
            sound_effects=True,
            animations_enabled=True,
            daily_reminder=True,
        )
        db.add(stats)

        if item.get("is_main"):
            main_user = user

    # Seed daily activity history for the streak calendar
    activity_history = [
        (today - timedelta(days=5), 30, 2),
        (today - timedelta(days=4), 20, 1),
        (today - timedelta(days=2), 45, 2),
        (today - timedelta(days=1), 65, 3),
        (today, 35, 1),
    ]
    for act_date, act_xp, act_lessons in activity_history:
        db.add(
            DailyActivity(
                user_id=main_user.id,
                activity_date=act_date,
                xp_earned=act_xp,
                lessons_completed=act_lessons,
            )
        )

    achievements_by_code = _ensure_achievements(db)
    for code in ["first_lesson", "xp_100", "streak_3"]:
        db.add(
            UserAchievement(
                user_id=main_user.id,
                achievement_id=achievements_by_code[code].id,
            )
        )

    return main_user


def _seed_single_course(db: Session, course_spec: dict, main_user: User) -> Course:
    """Create one complete course with units, skills, lessons, exercises, and initial progress."""
    course = Course(
        title=course_spec["title"],
        language_code=course_spec["language_code"],
        from_language=course_spec["from_language"],
        flag_emoji=course_spec["flag_emoji"],
        description=course_spec["description"],
    )
    db.add(course)
    db.flush()

    for u_idx, unit_data in enumerate(course_spec["units"], start=1):
        unit = Unit(
            course_id=course.id,
            title=unit_data["title"],
            description=unit_data["description"],
            color=unit_data["color"],
            order_index=u_idx,
        )
        db.add(unit)
        db.flush()

        for s_idx, skill_data in enumerate(unit_data["skills"], start=1):
            skill = Skill(
                unit_id=unit.id,
                title=skill_data["title"],
                description=skill_data["description"],
                icon=skill_data["icon"],
                color=skill_data["color"],
                order_index=s_idx,
                guidebook_tips=skill_data.get("guidebook_tips"),
            )
            db.add(skill)
            db.flush()

            lessons_list = skill_data["lessons"]
            completed_count = skill_data.get("completed_lessons", 0)
            is_unlocked = skill_data.get("is_unlocked", False) or (
                u_idx == 1 and s_idx == 1
            )

            for l_idx, lesson_data in enumerate(lessons_list, start=1):
                lesson = Lesson(
                    skill_id=skill.id,
                    title=lesson_data["title"],
                    order_index=l_idx,
                    xp_reward=lesson_data["xp_reward"],
                )
                db.add(lesson)
                db.flush()

                for ex_idx, ex_data in enumerate(lesson_data["exercises"], start=1):
                    target_locale = course_code_to_locale(course_spec["language_code"])
                    parsed_options = (
                        json.loads(ex_data["options_json"])
                        if ex_data["options_json"]
                        else None
                    )
                    lang_meta = compute_exercise_language_metadata(
                        ex_data["exercise_type"],
                        ex_data["prompt"],
                        ex_data["question_text"],
                        parsed_options,
                        ex_data["correct_answer"],
                        target_locale,
                    )
                    exercise = Exercise(
                        lesson_id=lesson.id,
                        exercise_type=ex_data["exercise_type"],
                        prompt=ex_data["prompt"],
                        question_text=ex_data["question_text"],
                        options_json=ex_data["options_json"],
                        correct_answer=ex_data["correct_answer"],
                        accepted_answers_json=ex_data["accepted_answers_json"],
                        hint=ex_data["hint"],
                        explanation=ex_data["explanation"],
                        order_index=ex_idx,
                        prompt_lang=ex_data.get("prompt_lang")
                        or lang_meta["prompt_lang"],
                        question_lang=ex_data.get("question_lang")
                        or lang_meta["question_lang"],
                        options_lang_json=ex_data.get("options_lang_json")
                        or lang_meta["options_lang_json"],
                        correct_answer_lang=ex_data.get("correct_answer_lang")
                        or lang_meta["correct_answer_lang"],
                        hint_lang=ex_data.get("hint_lang")
                        or lang_meta["hint_lang"],
                        explanation_lang=ex_data.get("explanation_lang")
                        or lang_meta["explanation_lang"],
                    )
                    db.add(exercise)

                if l_idx <= completed_count:
                    db.add(
                        LessonAttempt(
                            user_id=main_user.id,
                            lesson_id=lesson.id,
                            score=len(lesson_data["exercises"]),
                            total_questions=len(lesson_data["exercises"]),
                            mistakes_count=0,
                            xp_earned=lesson_data["xp_reward"],
                            hearts_remaining=5,
                            answered_exercise_ids="[]",
                            is_completed=True,
                        )
                    )

            db.add(
                UserSkillProgress(
                    user_id=main_user.id,
                    skill_id=skill.id,
                    completed_lessons=completed_count,
                    total_lessons=len(lessons_list),
                    is_unlocked=is_unlocked,
                    is_completed=(completed_count >= len(lessons_list)),
                )
            )

    return course


def seed_database(db: Session) -> None:
    """
    Safely seed or upgrade the database to 3 courses (Hindi, Spanish, French),
    6 units per course, 4 skills per unit, 2 lessons per skill, 5 exercises per lesson.
    Idempotent on repeated runs.
    """
    existing_courses = db.query(Course).all()
    existing_codes = {c.language_code: c for c in existing_courses}

    # Check if all 3 courses exist and Hindi already has all 6 units
    hindi_course = existing_codes.get("hi")
    already_upgraded = (
        {"hi", "es", "fr"}.issubset(existing_codes.keys())
        and hindi_course is not None
        and len(hindi_course.units) >= 6
    )

    if already_upgraded:
        _ensure_achievements(db)
        backfill_exercise_language_metadata(db)
        main_user = db.query(User).filter(User.username == "arun").first()
        if main_user and main_user.stats and main_user.stats.active_course_id is None:
            main_user.stats.active_course_id = hindi_course.id
        db.commit()
        return

    # Fresh database vs upgrading an older single-course DB
    if not existing_courses and db.query(User).count() == 0:
        main_user = _seed_users_and_achievements(db)
    else:
        _ensure_achievements(db)
        main_user = db.query(User).filter(User.username == "arun").first()
        if not main_user:
            main_user = db.query(User).order_by(User.id.asc()).first()

        # Safely replace old course tree in proper FK order while preserving user stats
        db.query(LessonAttempt).delete()
        db.query(UserSkillProgress).delete()
        if main_user and main_user.stats:
            main_user.stats.active_course_id = None
        for old_course in existing_courses:
            db.delete(old_course)
        db.flush()

    default_course_id = None
    for course_spec in ALL_COURSES:
        created = _seed_single_course(db, course_spec, main_user)
        if created.language_code == "hi":
            default_course_id = created.id

    if main_user and main_user.stats and default_course_id:
        main_user.stats.active_course_id = default_course_id

    db.commit()
