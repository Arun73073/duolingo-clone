from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.services.tts import get_active_tts_info, synthesize_speech

router = APIRouter(prefix="/api/tts", tags=["Text-to-Speech"])


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=600)
    lang: str = Field(default="en-GB")
    speed: str = Field(default="normal", pattern="^(normal|slow)$")


@router.get("/status")
def tts_status():
    """Report active neural TTS provider and selected voices (never exposes API keys)."""
    return get_active_tts_info()


@router.post("")
def generate_tts(payload: TtsRequest):
    """Return cached or freshly synthesized MP3 audio for the given text and language."""
    try:
        audio_bytes, meta = synthesize_speech(
            text=payload.text,
            lang=payload.lang,
            speed=payload.speed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=503,
            detail={"code": "TTS_UNAVAILABLE", "message": str(exc)},
        ) from exc

    return Response(
        content=audio_bytes,
        media_type=meta.get("media_type", "audio/mpeg"),
        headers={
            "Cache-Control": "public, max-age=86400",
            "X-TTS-Provider": meta["provider"],
            "X-TTS-Voice": meta["voice"],
            "X-TTS-Lang": meta["lang"],
            "X-TTS-Cache": meta["cached"],
        },
    )
