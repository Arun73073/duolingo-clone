from sqlalchemy import Column, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from app.database import Base


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(Integer, primary_key=True, index=True)
    lesson_id = Column(Integer, ForeignKey("lessons.id"), nullable=False)

    # One of: multiple_choice, word_bank, match_pairs, fill_blank, type_answer
    exercise_type = Column(String, nullable=False)
    prompt = Column(String, nullable=False)
    question_text = Column(String, nullable=True)

    # JSON string storing choices, word bank tiles, or match_pairs left/right lists
    options_json = Column(Text, nullable=True)

    # Stored only on backend and never sent directly before validation
    correct_answer = Column(Text, nullable=False)
    accepted_answers_json = Column(Text, nullable=True)

    hint = Column(String, nullable=True)
    explanation = Column(String, nullable=True)
    order_index = Column(Integer, nullable=False)

    # Explicit BCP-47 speech language metadata per text field
    prompt_lang = Column(String, nullable=True)
    question_lang = Column(String, nullable=True)
    options_lang_json = Column(Text, nullable=True)
    correct_answer_lang = Column(String, nullable=True)
    hint_lang = Column(String, nullable=True)
    explanation_lang = Column(String, nullable=True)

    lesson = relationship("Lesson", back_populates="exercises")
