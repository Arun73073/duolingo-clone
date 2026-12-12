import json


def ex(
    exercise_type: str,
    prompt: str,
    question_text: str,
    options,
    correct_answer,
    hint: str = "",
    explanation: str = "",
    accepted_answers=None,
):
    """Build a clean exercise dictionary for database seeding."""
    return {
        "exercise_type": exercise_type,
        "prompt": prompt,
        "question_text": question_text,
        "options_json": json.dumps(options, ensure_ascii=False)
        if options is not None
        else None,
        "correct_answer": (
            json.dumps(correct_answer, ensure_ascii=False)
            if isinstance(correct_answer, dict)
            else str(correct_answer)
        ),
        "accepted_answers_json": (
            json.dumps(accepted_answers, ensure_ascii=False)
            if accepted_answers
            else None
        ),
        "hint": hint,
        "explanation": explanation,
    }


def skill_from_pairs(
    title: str,
    description: str,
    icon: str,
    color: str,
    guidebook_tips: str,
    lesson1_title: str,
    lesson1_vocab: list,
    lesson1_sentence: dict,
    lesson1_blank: dict,
    lesson1_type: dict,
    lesson2_title: str,
    lesson2_vocab: list,
    lesson2_sentence: dict,
    lesson2_blank: dict,
    lesson2_type: dict,
    completed_lessons: int = 0,
    is_unlocked: bool = False,
):
    """
    Build a rich 2-lesson skill with 5 distinct exercise types in each lesson:
    multiple_choice, word_bank, match_pairs, fill_blank, and type_answer.
    vocab items: (target_word, english_meaning, distractor1, distractor2, distractor3)
    """
    def build_lesson(title_str, xp, vocab, sentence, blank, type_q):
        mc_target, mc_eng, d1, d2, d3 = vocab[0]
        # Ensure 4 unique match pairs
        pair_items = vocab[:4]
        left_list = [p[0] for p in pair_items]
        right_list = [p[1] for p in [pair_items[1], pair_items[3], pair_items[0], pair_items[2]]]
        pair_map = {p[0]: p[1] for p in pair_items}

        return {
            "title": title_str,
            "xp_reward": xp,
            "exercises": [
                ex(
                    "multiple_choice",
                    "Select the correct meaning",
                    mc_target,
                    [mc_eng, d1, d2, d3],
                    mc_eng,
                    f"Think of common words in '{title}'.",
                    f"'{mc_target}' translates to '{mc_eng}'.",
                ),
                ex(
                    "word_bank",
                    sentence["prompt"],
                    sentence["question"],
                    sentence["options"],
                    sentence["answer"],
                    sentence.get("hint", ""),
                    sentence.get("explanation", ""),
                    accepted_answers=sentence.get("accepted"),
                ),
                ex(
                    "match_pairs",
                    "Tap the matching pairs",
                    f"Match the {title.lower()} words to their meanings.",
                    {"left": left_list, "right": right_list},
                    pair_map,
                    "Match each word carefully to its English translation.",
                    f"Great job matching vocabulary from {title}!",
                ),
                ex(
                    "fill_blank",
                    "Complete the sentence",
                    blank["question"],
                    blank["options"],
                    blank["answer"],
                    blank.get("hint", ""),
                    blank.get("explanation", ""),
                ),
                ex(
                    "type_answer",
                    type_q["prompt"],
                    type_q["question"],
                    None,
                    type_q["answer"],
                    type_q.get("hint", ""),
                    type_q.get("explanation", ""),
                    accepted_answers=type_q.get("accepted"),
                ),
            ],
        }

    return {
        "title": title,
        "description": description,
        "icon": icon,
        "color": color,
        "guidebook_tips": guidebook_tips,
        "completed_lessons": completed_lessons,
        "is_unlocked": is_unlocked,
        "lessons": [
            build_lesson(
                lesson1_title, 15, lesson1_vocab, lesson1_sentence, lesson1_blank, lesson1_type
            ),
            build_lesson(
                lesson2_title, 20, lesson2_vocab, lesson2_sentence, lesson2_blank, lesson2_type
            ),
        ],
    }
