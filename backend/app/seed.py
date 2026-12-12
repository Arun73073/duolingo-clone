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


def _ex(
    exercise_type: str,
    prompt: str,
    question_text: str,
    options,
    correct_answer,
    hint: str = "",
    explanation: str = "",
    accepted_answers=None,
):
    """Helper to build a clean dictionary for seeding an exercise."""
    return {
        "exercise_type": exercise_type,
        "prompt": prompt,
        "question_text": question_text,
        "options_json": json.dumps(options) if options is not None else None,
        "correct_answer": (
            json.dumps(correct_answer)
            if isinstance(correct_answer, dict)
            else str(correct_answer)
        ),
        "accepted_answers_json": (
            json.dumps(accepted_answers) if accepted_answers else None
        ),
        "hint": hint,
        "explanation": explanation,
    }


def seed_database(db: Session) -> None:
    """Populate SQLite with initial Spanish course, learners, stats, and achievements."""
    # Do not re-seed if a course already exists
    if db.query(Course).first():
        return

    today = date.today()

    # 1. Create main learner + leaderboard learners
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
        )
        db.add(stats)

        if item.get("is_main"):
            main_user = user

    # Seed daily activity history for the main learner (3-day streak)
    activity_history = [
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

    # 2. Create Achievements catalog
    achievements_data = [
        {
            "code": "first_lesson",
            "title": "First Steps",
            "description": "Complete your very first Spanish lesson.",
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
    ]

    achievements_by_code = {}
    for ach in achievements_data:
        obj = Achievement(**ach)
        db.add(obj)
        db.flush()
        achievements_by_code[ach["code"]] = obj

    # Unlock starter achievements matching Arun's seeded progress
    for code in ["first_lesson", "xp_100", "streak_3"]:
        db.add(
            UserAchievement(
                user_id=main_user.id,
                achievement_id=achievements_by_code[code].id,
            )
        )

    # 3. Create Spanish Course, Units, Skills, Lessons, and Exercises
    course = Course(
        title="Spanish",
        language_code="es",
        from_language="English",
        flag_emoji="🇪🇸",
        description="Build everyday Spanish skills with quick interactive lessons.",
    )
    db.add(course)
    db.flush()

    units_spec = [
        {
            "title": "Unit 1: Basics & Greetings",
            "description": "Say hello, introduce yourself, and use everyday polite phrases.",
            "color": "#58CC02",
            "skills": [
                {
                    "title": "Greetings",
                    "description": "Say hello, goodbye, and ask how someone is doing.",
                    "icon": "👋",
                    "color": "#58CC02",
                    "guidebook_tips": "Use 'Hola' anytime, 'Buenos días' in the morning, and 'Buenas noches' at night.",
                    "completed_lessons": 2,
                    "is_unlocked": True,
                    "lessons": [
                        {
                            "title": "Hello & Goodbye",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "Hola",
                                    ["Hello", "Goodbye", "Please", "Water"],
                                    "Hello",
                                    "The 'H' in Hola is silent.",
                                    "'Hola' means 'Hello' in Spanish.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "Good morning, friend",
                                    ["Buenos", "días", "amigo", "noches", "adiós", "agua"],
                                    "Buenos días amigo",
                                    "Morning is 'días'.",
                                    "'Buenos días' means 'Good morning' and 'amigo' means 'friend'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match each Spanish greeting to its English meaning.",
                                    {
                                        "left": ["Hola", "Adiós", "Buenos días", "Gracias"],
                                        "right": ["Goodbye", "Thank you", "Hello", "Good morning"],
                                    },
                                    {
                                        "Hola": "Hello",
                                        "Adiós": "Goodbye",
                                        "Buenos días": "Good morning",
                                        "Gracias": "Thank you",
                                    },
                                    "Look for 'días' for morning.",
                                    "Great job matching the core greetings!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Buenas ___, Sofía!",
                                    ["noches", "días", "agua", "pan"],
                                    "noches",
                                    "'Buenas' pairs with feminine nouns like 'tardes' or 'noches'.",
                                    "'Buenas noches' means 'Good evening / Good night'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "Adiós",
                                    None,
                                    "Goodbye",
                                    "You say this when leaving.",
                                    "'Adiós' translates to 'Goodbye'.",
                                    accepted_answers=["bye", "good bye"],
                                ),
                            ],
                        },
                        {
                            "title": "How Are You?",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "How do you say 'How are you?' in Spanish?",
                                    "Choose the best phrase",
                                    ["¿Cómo estás?", "Mucho gusto", "Hasta luego", "Lo siento"],
                                    "¿Cómo estás?",
                                    "'Cómo' means 'how'.",
                                    "'¿Cómo estás?' means 'How are you?'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "I am very well",
                                    ["Estoy", "muy", "bien", "mal", "hola", "tú"],
                                    "Estoy muy bien",
                                    "'Muy' means 'very'.",
                                    "'Estoy muy bien' means 'I am very well'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the Spanish expressions.",
                                    {
                                        "left": ["Bien", "Muy", "Mucho gusto", "Hasta luego"],
                                        "right": ["Nice to meet you", "See you later", "Well", "Very"],
                                    },
                                    {
                                        "Bien": "Well",
                                        "Muy": "Very",
                                        "Mucho gusto": "Nice to meet you",
                                        "Hasta luego": "See you later",
                                    },
                                    "'Hasta luego' is used when parting.",
                                    "Awesome! These phrases come up in every conversation.",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Hola, me ___ Ana.",
                                    ["llamo", "estoy", "soy", "tengo"],
                                    "llamo",
                                    "Literally 'I call myself'.",
                                    "'Me llamo Ana' means 'My name is Ana'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the Spanish for 'Thank you'",
                                    "Thank you",
                                    None,
                                    "Gracias",
                                    "Starts with 'G'.",
                                    "'Gracias' means 'Thank you'.",
                                ),
                            ],
                        },
                    ],
                },
                {
                    "title": "Common Phrases",
                    "description": "Use polite words like please, excuse me, and yes or no.",
                    "icon": "💬",
                    "color": "#58CC02",
                    "guidebook_tips": "'Por favor' (please) and 'Perdón' (excuse me) help you sound polite everywhere.",
                    "completed_lessons": 1,
                    "is_unlocked": True,
                    "lessons": [
                        {
                            "title": "Please & Sorry",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct translation",
                                    "Por favor",
                                    ["Please", "You're welcome", "Excuse me", "No problem"],
                                    "Please",
                                    "Used when asking politely.",
                                    "'Por favor' means 'Please'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "Yes, thank you",
                                    ["Sí", "gracias", "no", "perdón", "adiós"],
                                    "Sí gracias",
                                    "Remember 'Sí' means 'Yes'.",
                                    "'Sí, gracias' means 'Yes, thank you'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the polite expressions.",
                                    {
                                        "left": ["Sí", "No", "Perdón", "De nada"],
                                        "right": ["Sorry", "You're welcome", "No", "Yes"],
                                    },
                                    {
                                        "Sí": "Yes",
                                        "No": "No",
                                        "Perdón": "Sorry",
                                        "De nada": "You're welcome",
                                    },
                                    "'De nada' literally means 'of nothing'.",
                                    "Polite phrases mastered!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the response",
                                    "Muchas gracias! — De ___.",
                                    ["nada", "favor", "bien", "hola"],
                                    "nada",
                                    "Reply with 'You're welcome'.",
                                    "'De nada' means 'You're welcome'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English meaning",
                                    "Lo siento",
                                    None,
                                    "I am sorry",
                                    "Used to apologize.",
                                    "'Lo siento' means 'I am sorry' (or 'Sorry').",
                                    accepted_answers=["sorry", "i'm sorry", "im sorry"],
                                ),
                            ],
                        },
                        {
                            "title": "Asking Questions",
                            "xp_reward": 20,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "What does '¿Hablas inglés?' mean?",
                                    "¿Hablas inglés?",
                                    [
                                        "Do you speak English?",
                                        "Do you speak Spanish?",
                                        "Where are you from?",
                                        "What is your name?",
                                    ],
                                    "Do you speak English?",
                                    "'Hablas' comes from 'hablar' (to speak).",
                                    "'¿Hablas inglés?' asks 'Do you speak English?'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "I do not understand",
                                    ["Yo", "no", "entiendo", "hablo", "sí", "bien"],
                                    "Yo no entiendo",
                                    "Put 'no' before the verb 'entiendo'.",
                                    "'Yo no entiendo' means 'I do not understand'.",
                                    accepted_answers=["no entiendo"],
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match each Spanish word with its translation.",
                                    {
                                        "left": ["Español", "Inglés", "Agua", "Ayuda"],
                                        "right": ["Help", "English", "Spanish", "Water"],
                                    },
                                    {
                                        "Español": "Spanish",
                                        "Inglés": "English",
                                        "Agua": "Water",
                                        "Ayuda": "Help",
                                    },
                                    "'Ayuda' means help.",
                                    "Nice work!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the question",
                                    "¿Dónde ___ el baño?",
                                    ["está", "es", "son", "tiene"],
                                    "está",
                                    "Use 'está' for location.",
                                    "'¿Dónde está el baño?' means 'Where is the bathroom?'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the Spanish for 'Please'",
                                    "Please",
                                    None,
                                    "Por favor",
                                    "Two words starting with 'P' and 'f'.",
                                    "'Por favor' means 'Please'.",
                                ),
                            ],
                        },
                    ],
                },
                {
                    "title": "People & Family",
                    "description": "Talk about family members and people around you.",
                    "icon": "👨‍👩‍👧",
                    "color": "#58CC02",
                    "guidebook_tips": "Notice 'el' for masculine nouns (el padre) and 'la' for feminine nouns (la madre).",
                    "completed_lessons": 0,
                    "is_unlocked": False,
                    "lessons": [
                        {
                            "title": "Family Members",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "La madre",
                                    ["The mother", "The father", "The sister", "The son"],
                                    "The mother",
                                    "'La' is the feminine 'the'.",
                                    "'La madre' means 'The mother'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "My brother is tall",
                                    ["Mi", "hermano", "es", "alto", "hermana", "bajo"],
                                    "Mi hermano es alto",
                                    "Brother is 'hermano'.",
                                    "'Mi hermano es alto' means 'My brother is tall'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the family words.",
                                    {
                                        "left": ["Madre", "Padre", "Hermano", "Hermana"],
                                        "right": ["Sister", "Father", "Brother", "Mother"],
                                    },
                                    {
                                        "Madre": "Mother",
                                        "Padre": "Father",
                                        "Hermano": "Brother",
                                        "Hermana": "Sister",
                                    },
                                    "'-o' is often masculine, '-a' is often feminine.",
                                    "Great job learning family vocabulary!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Ella es mi ___.",
                                    ["amiga", "amigo", "padres", "unos"],
                                    "amiga",
                                    "'Ella' means 'she', so match the feminine noun.",
                                    "'Ella es mi amiga' means 'She is my friend'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "Mi familia",
                                    None,
                                    "My family",
                                    "Looks very similar to English!",
                                    "'Mi familia' means 'My family'.",
                                ),
                            ],
                        },
                        {
                            "title": "Introducing People",
                            "xp_reward": 20,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Choose the correct translation",
                                    "El niño",
                                    ["The boy", "The girl", "The man", "The woman"],
                                    "The boy",
                                    "Ends in '-o' and uses 'El'.",
                                    "'El niño' means 'The boy'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "The woman drinks water",
                                    ["La", "mujer", "bebe", "agua", "hombre", "pan"],
                                    "La mujer bebe agua",
                                    "Woman is 'mujer' and drinks is 'bebe'.",
                                    "'La mujer bebe agua' means 'The woman drinks water'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the people nouns.",
                                    {
                                        "left": ["Hombre", "Mujer", "Niño", "Niña"],
                                        "right": ["Girl", "Man", "Boy", "Woman"],
                                    },
                                    {
                                        "Hombre": "Man",
                                        "Mujer": "Woman",
                                        "Niño": "Boy",
                                        "Niña": "Girl",
                                    },
                                    "'Hombre' starts with silent 'H'.",
                                    "Spot on!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Él ___ un estudiante.",
                                    ["es", "soy", "eres", "agua"],
                                    "es",
                                    "Use 'es' with 'Él' (he).",
                                    "'Él es un estudiante' means 'He is a student'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "La niña",
                                    None,
                                    "The girl",
                                    "Feminine counterpart of 'El niño'.",
                                    "'La niña' means 'The girl'.",
                                    accepted_answers=["girl"],
                                ),
                            ],
                        },
                    ],
                },
            ],
        },
        {
            "title": "Unit 2: Everyday Life",
            "description": "Order food and drinks and talk about common animals.",
            "color": "#CE82FF",
            "skills": [
                {
                    "title": "Food & Drink",
                    "description": "Learn essential foods, drinks, and cafe phrases.",
                    "icon": "🍎",
                    "color": "#CE82FF",
                    "guidebook_tips": "'Quiero' means 'I want' and 'Me gusta' means 'I like'.",
                    "completed_lessons": 0,
                    "is_unlocked": False,
                    "lessons": [
                        {
                            "title": "Bread, Milk & Coffee",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "El pan",
                                    ["The bread", "The milk", "The apple", "The cheese"],
                                    "The bread",
                                    "Think of a bakery!",
                                    "'El pan' means 'The bread'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "I want coffee with milk",
                                    ["Quiero", "café", "con", "leche", "agua", "sin"],
                                    "Quiero café con leche",
                                    "'Con' means 'with'.",
                                    "'Quiero café con leche' means 'I want coffee with milk'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the food and drink words.",
                                    {
                                        "left": ["Café", "Leche", "Pan", "Manzana"],
                                        "right": ["Apple", "Bread", "Milk", "Coffee"],
                                    },
                                    {
                                        "Café": "Coffee",
                                        "Leche": "Milk",
                                        "Pan": "Bread",
                                        "Manzana": "Apple",
                                    },
                                    "'Manzana' is a fruit.",
                                    "Delicious work!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Yo ___ una manzana.",
                                    ["como", "bebo", "leo", "duermo"],
                                    "como",
                                    "Use the verb for 'eat'.",
                                    "'Yo como una manzana' means 'I eat an apple'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "Agua, por favor",
                                    None,
                                    "Water, please",
                                    "Ordering a drink politely.",
                                    "'Agua, por favor' means 'Water, please'.",
                                    accepted_answers=["water please"],
                                ),
                            ],
                        },
                        {
                            "title": "At the Cafe",
                            "xp_reward": 20,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "What does 'La cuenta, por favor' mean?",
                                    "La cuenta, por favor",
                                    [
                                        "The bill, please",
                                        "The menu, please",
                                        "A table for two",
                                        "More water, please",
                                    ],
                                    "The bill, please",
                                    "You ask for this at the end of a meal.",
                                    "'La cuenta, por favor' means 'The bill, please'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "I like tea",
                                    ["Me", "gusta", "el", "té", "café", "no"],
                                    "Me gusta el té",
                                    "'Me gusta' means 'I like'.",
                                    "'Me gusta el té' means 'I like tea'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the cafe items.",
                                    {
                                        "left": ["Té", "Jugo", "Queso", "Azúcar"],
                                        "right": ["Sugar", "Cheese", "Tea", "Juice"],
                                    },
                                    {
                                        "Té": "Tea",
                                        "Jugo": "Juice",
                                        "Queso": "Cheese",
                                        "Azúcar": "Sugar",
                                    },
                                    "'Azúcar' makes coffee sweet.",
                                    "You're ready to order in Spanish!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Un jugo de ___, por favor.",
                                    ["naranja", "mesa", "silla", "libro"],
                                    "naranja",
                                    "Orange juice!",
                                    "'Jugo de naranja' means 'orange juice'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the Spanish for 'milk'",
                                    "milk",
                                    None,
                                    "leche",
                                    "Starts with 'l'.",
                                    "'Leche' means 'milk'.",
                                ),
                            ],
                        },
                    ],
                },
                {
                    "title": "Animals",
                    "description": "Meet pets and common animals in Spanish.",
                    "icon": "🐶",
                    "color": "#CE82FF",
                    "guidebook_tips": "Remember 'un' (a, masculine) and 'una' (a, feminine): 'un perro', 'una tortuga'.",
                    "completed_lessons": 0,
                    "is_unlocked": False,
                    "lessons": [
                        {
                            "title": "Pets at Home",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "El perro",
                                    ["The dog", "The cat", "The bird", "The fish"],
                                    "The dog",
                                    "Man's best friend.",
                                    "'El perro' means 'The dog'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "The cat drinks milk",
                                    ["El", "gato", "bebe", "leche", "perro", "agua"],
                                    "El gato bebe leche",
                                    "Cat is 'gato'.",
                                    "'El gato bebe leche' means 'The cat drinks milk'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the animals.",
                                    {
                                        "left": ["Perro", "Gato", "Pájaro", "Pez"],
                                        "right": ["Fish", "Bird", "Cat", "Dog"],
                                    },
                                    {
                                        "Perro": "Dog",
                                        "Gato": "Cat",
                                        "Pájaro": "Bird",
                                        "Pez": "Fish",
                                    },
                                    "'Pájaro' flies in the sky.",
                                    "Purr-fect!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Yo tengo ___ gato.",
                                    ["un", "una", "la", "las"],
                                    "un",
                                    "'Gato' is masculine singular.",
                                    "'Yo tengo un gato' means 'I have a cat'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "Un perro",
                                    None,
                                    "A dog",
                                    "'Un' means 'a'.",
                                    "'Un perro' means 'A dog'.",
                                    accepted_answers=["dog"],
                                ),
                            ],
                        },
                        {
                            "title": "Wild & Farm Animals",
                            "xp_reward": 20,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "El caballo",
                                    ["The horse", "The cow", "The bear", "The turtle"],
                                    "The horse",
                                    "You can ride this animal.",
                                    "'El caballo' means 'The horse'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "The turtle is small",
                                    ["La", "tortuga", "es", "pequeña", "grande", "el"],
                                    "La tortuga es pequeña",
                                    "'Pequeña' means 'small'.",
                                    "'La tortuga es pequeña' means 'The turtle is small'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match each animal.",
                                    {
                                        "left": ["Caballo", "Oso", "Vaca", "Tortuga"],
                                        "right": ["Turtle", "Cow", "Bear", "Horse"],
                                    },
                                    {
                                        "Caballo": "Horse",
                                        "Oso": "Bear",
                                        "Vaca": "Cow",
                                        "Tortuga": "Turtle",
                                    },
                                    "'Vaca' gives milk.",
                                    "Great vocabulary!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "El oso es ___.",
                                    ["grande", "leche", "bebe", "por"],
                                    "grande",
                                    "Bears are big!",
                                    "'El oso es grande' means 'The bear is big'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the Spanish for 'cat'",
                                    "cat",
                                    None,
                                    "gato",
                                    "4 letters, starts with 'g'.",
                                    "'Gato' means 'cat'.",
                                ),
                            ],
                        },
                    ],
                },
            ],
        },
        {
            "title": "Unit 3: Travel & Colors",
            "description": "Describe colors, numbers, and get around while traveling.",
            "color": "#00CD9C",
            "skills": [
                {
                    "title": "Numbers & Colors",
                    "description": "Count from one to five and name basic colors.",
                    "icon": "🎨",
                    "color": "#00CD9C",
                    "guidebook_tips": "In Spanish, color adjectives usually come AFTER the noun: 'un carro rojo'.",
                    "completed_lessons": 0,
                    "is_unlocked": False,
                    "lessons": [
                        {
                            "title": "Numbers 1 to 5",
                            "xp_reward": 15,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Which number is 'tres'?",
                                    "tres",
                                    ["3", "2", "4", "5"],
                                    "3",
                                    "Uno, dos, tres...",
                                    "'Tres' is 3.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this phrase",
                                    "Two green apples",
                                    ["Dos", "manzanas", "verdes", "tres", "rojas", "uno"],
                                    "Dos manzanas verdes",
                                    "Put the color after the noun.",
                                    "'Dos manzanas verdes' means 'Two green apples'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the Spanish numbers.",
                                    {
                                        "left": ["Uno", "Dos", "Cuatro", "Cinco"],
                                        "right": ["5", "1", "4", "2"],
                                    },
                                    {
                                        "Uno": "1",
                                        "Dos": "2",
                                        "Cuatro": "4",
                                        "Cinco": "5",
                                    },
                                    "Count in order: uno, dos, tres, cuatro, cinco.",
                                    "You can count in Spanish!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sequence",
                                    "Uno, dos, tres, ___, cinco.",
                                    ["cuatro", "seis", "cero", "diez"],
                                    "cuatro",
                                    "The number 4.",
                                    "'Cuatro' is 4.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the Spanish for 'five'",
                                    "five",
                                    None,
                                    "cinco",
                                    "Starts with 'c'.",
                                    "'Cinco' means 'five'.",
                                ),
                            ],
                        },
                        {
                            "title": "Everyday Colors",
                            "xp_reward": 20,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "Azul",
                                    ["Blue", "Red", "Green", "Yellow"],
                                    "Blue",
                                    "The color of the sky.",
                                    "'Azul' means 'Blue'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this phrase",
                                    "The red house",
                                    ["La", "casa", "roja", "azul", "verde", "el"],
                                    "La casa roja",
                                    "'Casa' is feminine, so 'rojo' becomes 'roja'.",
                                    "'La casa roja' means 'The red house'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match each color.",
                                    {
                                        "left": ["Rojo", "Verde", "Azul", "Amarillo"],
                                        "right": ["Yellow", "Blue", "Red", "Green"],
                                    },
                                    {
                                        "Rojo": "Red",
                                        "Verde": "Green",
                                        "Azul": "Blue",
                                        "Amarillo": "Yellow",
                                    },
                                    "'Verde' is green like leaves.",
                                    "Colorful mastery!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "El sol es ___.",
                                    ["amarillo", "azul", "negro", "café"],
                                    "amarillo",
                                    "The sun is yellow.",
                                    "'El sol es amarillo' means 'The sun is yellow'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "Verde",
                                    None,
                                    "Green",
                                    "Duolingo's favorite color!",
                                    "'Verde' means 'Green'.",
                                ),
                            ],
                        },
                    ],
                },
                {
                    "title": "Travel Basics",
                    "description": "Navigate airports, hotels, and city streets.",
                    "icon": "✈️",
                    "color": "#00CD9C",
                    "guidebook_tips": "'Necesito' means 'I need' — super helpful while traveling!",
                    "completed_lessons": 0,
                    "is_unlocked": False,
                    "lessons": [
                        {
                            "title": "Getting Around",
                            "xp_reward": 20,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "El aeropuerto",
                                    ["The airport", "The train", "The hotel", "The ticket"],
                                    "The airport",
                                    "Where planes depart.",
                                    "'El aeropuerto' means 'The airport'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "I need a taxi",
                                    ["Necesito", "un", "taxi", "tren", "una", "hotel"],
                                    "Necesito un taxi",
                                    "'Necesito' means 'I need'.",
                                    "'Necesito un taxi' means 'I need a taxi'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the travel words.",
                                    {
                                        "left": ["Tren", "Hotel", "Boleto", "Pasaporte"],
                                        "right": ["Passport", "Ticket", "Hotel", "Train"],
                                    },
                                    {
                                        "Tren": "Train",
                                        "Hotel": "Hotel",
                                        "Boleto": "Ticket",
                                        "Pasaporte": "Passport",
                                    },
                                    "'Boleto' is a travel ticket.",
                                    "Bon voyage!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "¿Dónde está la ___ de tren?",
                                    ["estación", "manzana", "mesa", "noche"],
                                    "estación",
                                    "Train station!",
                                    "'Estación de tren' means 'train station'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the English translation",
                                    "Mi pasaporte",
                                    None,
                                    "My passport",
                                    "Essential document for international travel.",
                                    "'Mi pasaporte' means 'My passport'.",
                                ),
                            ],
                        },
                        {
                            "title": "At the Hotel",
                            "xp_reward": 25,
                            "exercises": [
                                _ex(
                                    "multiple_choice",
                                    "Select the correct meaning",
                                    "Una habitación",
                                    ["A room", "A key", "A street", "A map"],
                                    "A room",
                                    "You sleep here at a hotel.",
                                    "'Una habitación' means 'A room'.",
                                ),
                                _ex(
                                    "word_bank",
                                    "Translate this sentence",
                                    "I have a reservation",
                                    ["Tengo", "una", "reservación", "llave", "un", "quiero"],
                                    "Tengo una reservación",
                                    "'Tengo' means 'I have'.",
                                    "'Tengo una reservación' means 'I have a reservation'.",
                                ),
                                _ex(
                                    "match_pairs",
                                    "Tap the matching pairs",
                                    "Match the hotel and city words.",
                                    {
                                        "left": ["Llave", "Mapa", "Calle", "Ciudad"],
                                        "right": ["City", "Street", "Map", "Key"],
                                    },
                                    {
                                        "Llave": "Key",
                                        "Mapa": "Map",
                                        "Calle": "Street",
                                        "Ciudad": "City",
                                    },
                                    "'Llave' opens your door.",
                                    "Great travel vocabulary!",
                                ),
                                _ex(
                                    "fill_blank",
                                    "Complete the sentence",
                                    "Necesito la ___ de mi habitación.",
                                    ["llave", "sopa", "vaca", "leche"],
                                    "llave",
                                    "You need this to unlock the room.",
                                    "'La llave de mi habitación' means 'The key to my room'.",
                                ),
                                _ex(
                                    "type_answer",
                                    "Type the Spanish for 'Good night'",
                                    "Good night",
                                    None,
                                    "Buenas noches",
                                    "Two words starting with 'B' and 'n'.",
                                    "'Buenas noches' means 'Good night'.",
                                ),
                            ],
                        },
                    ],
                },
            ],
        },
    ]

    for u_idx, unit_data in enumerate(units_spec, start=1):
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
            completed_count = skill_data["completed_lessons"]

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
                    )
                    db.add(exercise)

                # Seed completed LessonAttempt rows for pre-completed lessons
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

            # Seed UserSkillProgress for the main learner
            db.add(
                UserSkillProgress(
                    user_id=main_user.id,
                    skill_id=skill.id,
                    completed_lessons=completed_count,
                    total_lessons=len(lessons_list),
                    is_unlocked=skill_data["is_unlocked"],
                    is_completed=(completed_count >= len(lessons_list)),
                )
            )

    db.commit()
