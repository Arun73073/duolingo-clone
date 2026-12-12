from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from app.database import Base


class Unit(Base):
    __tablename__ = "units"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)
    title = Column(String, nullable=False)
    description = Column(String, nullable=False)
    color = Column(String, default="#58CC02", nullable=False)
    order_index = Column(Integer, nullable=False)

    course = relationship("Course", back_populates="units")
    skills = relationship(
        "Skill",
        back_populates="unit",
        order_by="Skill.order_index",
        cascade="all, delete-orphan",
    )
