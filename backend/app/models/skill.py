from sqlalchemy import Column, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from app.database import Base


class Skill(Base):
    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, index=True)
    unit_id = Column(Integer, ForeignKey("units.id"), nullable=False)
    title = Column(String, nullable=False)
    description = Column(String, nullable=True)
    icon = Column(String, default="⭐", nullable=False)
    color = Column(String, default="#58CC02", nullable=False)
    order_index = Column(Integer, nullable=False)
    guidebook_tips = Column(Text, nullable=True)

    unit = relationship("Unit", back_populates="skills")
    lessons = relationship(
        "Lesson",
        back_populates="skill",
        order_by="Lesson.order_index",
        cascade="all, delete-orphan",
    )
    user_progress = relationship(
        "UserSkillProgress",
        back_populates="skill",
        cascade="all, delete-orphan",
    )
