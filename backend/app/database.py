import os
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

# Use DATABASE_URL from environment in production, or local SQLite file in development
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./duolingo.db")

# SQLite needs check_same_thread=False so FastAPI can use sessions across requests
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def ensure_sqlite_columns(target_engine=engine) -> None:
    """Safely add new columns to existing SQLite tables if upgrading an older DB."""
    if not str(target_engine.url).startswith("sqlite"):
        return

    with target_engine.connect() as conn:
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(user_stats)")).fetchall()
        }
        if not cols:
            return
        if "active_course_id" not in cols:
            conn.execute(text("ALTER TABLE user_stats ADD COLUMN active_course_id INTEGER"))
        if "animations_enabled" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE user_stats ADD COLUMN animations_enabled BOOLEAN NOT NULL DEFAULT 1"
                )
            )
        if "spoken_audio" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE user_stats ADD COLUMN spoken_audio BOOLEAN NOT NULL DEFAULT 1"
                )
            )
        if "auto_pronounce" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE user_stats ADD COLUMN auto_pronounce BOOLEAN NOT NULL DEFAULT 1"
                )
            )
        if "speech_speed" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE user_stats ADD COLUMN speech_speed VARCHAR NOT NULL DEFAULT 'normal'"
                )
            )
        if "claimed_chests_json" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE user_stats ADD COLUMN claimed_chests_json TEXT NOT NULL DEFAULT '[]'"
                )
            )

        ex_cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(exercises)")).fetchall()
        }
        if ex_cols:
            if "prompt_lang" not in ex_cols:
                conn.execute(text("ALTER TABLE exercises ADD COLUMN prompt_lang VARCHAR"))
            if "question_lang" not in ex_cols:
                conn.execute(
                    text("ALTER TABLE exercises ADD COLUMN question_lang VARCHAR")
                )
            if "options_lang_json" not in ex_cols:
                conn.execute(
                    text("ALTER TABLE exercises ADD COLUMN options_lang_json TEXT")
                )
            if "correct_answer_lang" not in ex_cols:
                conn.execute(
                    text("ALTER TABLE exercises ADD COLUMN correct_answer_lang VARCHAR")
                )
            if "hint_lang" not in ex_cols:
                conn.execute(text("ALTER TABLE exercises ADD COLUMN hint_lang VARCHAR"))
            if "explanation_lang" not in ex_cols:
                conn.execute(
                    text("ALTER TABLE exercises ADD COLUMN explanation_lang VARCHAR")
                )
        conn.commit()


def get_db():
    """Provide a database session per request and always close it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
