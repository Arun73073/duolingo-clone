import json
import re
from typing import Any, Dict, List, Optional

COURSE_LOCALES = {
    "hi": "hi-IN",
    "es": "es-ES",
    "fr": "fr-FR",
    "en": "en-GB",
}

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
SPANISH_DIACRITICS_RE = re.compile(r"[áéíóúüñ¿¡ÁÉÍÓÚÜÑ]")
FRENCH_DIACRITICS_RE = re.compile(r"[àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ]")


def course_code_to_locale(language_code: Optional[str]) -> str:
    """Map course language code ('hi', 'es', 'fr', 'en') to BCP-47 speech locale."""
    code = (language_code or "en").strip().lower()
    if code.startswith("hi"):
        return "hi-IN"
    if code.startswith("es"):
        return "es-ES"
    if code.startswith("fr"):
        return "fr-FR"
    return "en-GB"


def has_devanagari(text: Optional[str]) -> bool:
    """Return True if text contains Hindi Devanagari Unicode characters."""
    return bool(text and DEVANAGARI_RE.search(text))


def detect_text_locale(
    text: Optional[str],
    target_locale: str,
    role: str = "general",
    prompt_text: str = "",
) -> str:
    """
    Determine exact BCP-47 locale for a single text field.
    Priority:
      1. Devanagari characters -> ALWAYS 'hi-IN' (never pronounce Hindi in English)
      2. Explicit UI instruction roles ('prompt', 'hint', 'explanation') -> 'en-GB'
      3. Script / diacritic hints (Spanish/French) -> target_locale
      4. Exercise translation direction from prompt + role ('question' vs 'option'/'answer')
    """
    clean = (text or "").strip()
    if not clean:
        return "en-GB"

    if has_devanagari(clean):
        return "hi-IN"

    if role in ("prompt", "hint", "explanation"):
        return "en-GB"

    if target_locale == "es-ES" and SPANISH_DIACRITICS_RE.search(clean):
        return "es-ES"
    if target_locale == "fr-FR" and FRENCH_DIACRITICS_RE.search(clean):
        return "fr-FR"

    prompt_lower = (prompt_text or "").lower()
    translating_into_target = (
        "into hindi" in prompt_lower
        or "into spanish" in prompt_lower
        or "into french" in prompt_lower
        or "for '" in prompt_lower
        or "choose the best phrase" in prompt_lower
    )
    translating_into_english = (
        "select the correct meaning" in prompt_lower
        or "english translation" in prompt_lower
        or "english meaning" in prompt_lower
        or "match_pairs" == prompt_lower
    )

    if role == "question":
        if "match the " in clean.lower() and "to their meanings" in clean.lower():
            return "en-GB"
        if translating_into_target:
            return "en-GB"
        return target_locale if target_locale != "en-GB" else "en-GB"

    if role in ("option", "answer"):
        if translating_into_english:
            return "en-GB"
        if translating_into_target:
            return target_locale
        # fill_blank or target sentence completion uses target_locale
        return target_locale

    return "en-GB"


def compute_exercise_language_metadata(
    exercise_type: str,
    prompt: str,
    question_text: Optional[str],
    options_obj: Any,
    correct_answer: Any,
    target_locale: str,
) -> Dict[str, Optional[str]]:
    """
    Compute explicit per-field language metadata for any Exercise row so both
    seeded and newly inserted database content stores deterministic locales.
    """
    prompt_lang = detect_text_locale(prompt, target_locale, role="prompt")
    question_lang = detect_text_locale(
        question_text or prompt, target_locale, role="question", prompt_text=prompt
    )

    options_lang_obj: Any = None
    if exercise_type == "match_pairs" and isinstance(options_obj, dict):
        left_items = options_obj.get("left") or []
        right_items = options_obj.get("right") or []
        options_lang_obj = {
            "left": [
                detect_text_locale(
                    str(item), target_locale, role="question", prompt_text=""
                )
                for item in left_items
            ],
            "right": [
                "hi-IN" if has_devanagari(str(item)) else "en-GB"
                for item in right_items
            ],
        }
    elif isinstance(options_obj, list):
        opt_role = "question" if exercise_type == "fill_blank" else "option"
        options_lang_obj = [
            detect_text_locale(
                str(opt),
                target_locale,
                role=opt_role,
                prompt_text="" if exercise_type == "fill_blank" else prompt,
            )
            for opt in options_obj
        ]

    if exercise_type == "match_pairs":
        correct_answer_lang = "en-GB"
    else:
        ans_str = str(correct_answer or "")
        correct_answer_lang = detect_text_locale(
            ans_str,
            target_locale,
            role="question" if exercise_type == "fill_blank" else "answer",
            prompt_text="" if exercise_type == "fill_blank" else prompt,
        )

    return {
        "prompt_lang": prompt_lang,
        "question_lang": question_lang,
        "options_lang_json": (
            json.dumps(options_lang_obj, ensure_ascii=False)
            if options_lang_obj is not None
            else None
        ),
        "correct_answer_lang": correct_answer_lang,
        "hint_lang": "en-GB",
        "explanation_lang": "en-GB",
    }


def resolve_exercise_metadata(exercise, target_locale: str) -> Dict[str, Any]:
    """
    Prefer explicit language columns stored on the Exercise DB row, falling back
    to automatic detection if any newly added row omitted them.
    """
    parsed_options = json.loads(exercise.options_json) if exercise.options_json else None
    computed = None

    def _get_computed():
        nonlocal computed
        if computed is None:
            computed = compute_exercise_language_metadata(
                exercise.exercise_type,
                exercise.prompt,
                exercise.question_text,
                parsed_options,
                exercise.correct_answer,
                target_locale,
            )
        return computed

    options_lang = None
    if getattr(exercise, "options_lang_json", None):
        options_lang = json.loads(exercise.options_lang_json)
    elif parsed_options is not None:
        raw_opt_lang = _get_computed()["options_lang_json"]
        options_lang = json.loads(raw_opt_lang) if raw_opt_lang else None

    return {
        "prompt_lang": getattr(exercise, "prompt_lang", None)
        or _get_computed()["prompt_lang"],
        "question_lang": getattr(exercise, "question_lang", None)
        or _get_computed()["question_lang"],
        "options_lang": options_lang,
        "correct_answer_lang": getattr(exercise, "correct_answer_lang", None)
        or _get_computed()["correct_answer_lang"],
        "hint_lang": getattr(exercise, "hint_lang", None)
        or _get_computed()["hint_lang"],
        "explanation_lang": getattr(exercise, "explanation_lang", None)
        or _get_computed()["explanation_lang"],
    }


def backfill_exercise_language_metadata(db) -> int:
    """
    Safely populate explicit language metadata columns on existing Exercise rows
    without modifying any course translations, questions, options, or user progress.
    """
    from app.models import Exercise

    updated = 0
    exercises = db.query(Exercise).all()
    for ex in exercises:
        course = (
            ex.lesson.skill.unit.course
            if ex.lesson and ex.lesson.skill and ex.lesson.skill.unit
            else None
        )
        target_locale = course_code_to_locale(
            course.language_code if course else "en"
        )
        parsed_options = json.loads(ex.options_json) if ex.options_json else None
        meta = compute_exercise_language_metadata(
            ex.exercise_type,
            ex.prompt,
            ex.question_text,
            parsed_options,
            ex.correct_answer,
            target_locale,
        )
        changed = False
        for col, expected in meta.items():
            if getattr(ex, col, None) != expected:
                setattr(ex, col, expected)
                changed = True
        if changed:
            updated += 1

    if updated > 0:
        db.flush()
    return updated
