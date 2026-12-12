from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship
from app.database import Base


class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    language_code = Column(String, nullable=False, unique=True)
    from_language = Column(String, default="English", nullable=False)
    flag_emoji = Column(String, default="🇮🇳", nullable=False)
    description = Column(String, nullable=True)

    units = relationship(
        "Unit",
        back_populates="course",
        order_by="Unit.order_index",
        cascade="all, delete-orphan",
    )
