import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401 - ensures all SQLAlchemy models are registered
from app.database import Base, SessionLocal, engine
from app.routers import courses_router, lessons_router, users_router
from app.seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create tables and seed starter data automatically on startup
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Duolingo Clone API", lifespan=lifespan)

# Allow local dev and production frontend origins via CORS_ORIGINS env var
raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(courses_router)
app.include_router(lessons_router)
app.include_router(users_router)


@app.get("/")
def home():
    return {"message": "Duolingo Clone API is running!"}


@app.get("/health")
def health():
    return {"status": "healthy"}
