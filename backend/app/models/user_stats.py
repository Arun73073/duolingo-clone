from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from app.database import Base


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class UserStats(Base):
    __tablename__ = "user_stats"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)

    xp = Column(Integer, default=0, nullable=False)
    hearts = Column(Integer, default=5, nullable=False)
    max_hearts = Column(Integer, default=5, nullable=False)
    hearts_updated_at = Column(DateTime, default=utc_now, nullable=True)
    gems = Column(Integer, default=100, nullable=False)

    current_streak = Column(Integer, default=0, nullable=False)
    longest_streak = Column(Integer, default=0, nullable=False)
    daily_xp_goal = Column(Integer, default=50, nullable=False)
    last_activity_date = Column(Date, nullable=True)

    # Simple learner settings persisted in database
    active_course_id = Column(Integer, ForeignKey("courses.id"), nullable=True)
    sound_effects = Column(Boolean, default=True, nullable=False)
    spoken_audio = Column(Boolean, default=True, nullable=False)
    auto_pronounce = Column(Boolean, default=True, nullable=False)
    speech_speed = Column(String, default="normal", nullable=False)
    animations_enabled = Column(Boolean, default=True, nullable=False)
    daily_reminder = Column(Boolean, default=True, nullable=False)
    claimed_chests_json = Column(Text, default="[]", nullable=False)

    user = relationship("User", back_populates="stats")
