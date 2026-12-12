from app.routers.courses import router as courses_router
from app.routers.lessons import router as lessons_router
from app.routers.tts import router as tts_router
from app.routers.users import router as users_router

__all__ = ["courses_router", "lessons_router", "tts_router", "users_router"]
