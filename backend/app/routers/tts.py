from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.services.tts import (
    TTSUnavailableError,
    get_active_tts_info,
    synthesize_speech,
)

router = APIRouter(prefix="/api/tts", tags=["Text-to-Speech"])


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    lang: str = Field(default="en-GB")
    speed: str = Field(default="normal", pattern="^(normal|slow)$")


@router.get("/status")
def tts_status():
    """Report free local TTS voices and availability."""
    return get_active_tts_info()


@router.post("")
def generate_tts(payload: TtsRequest):
    """Return cached or freshly synthesized free local audio for the requested language."""
    try:
        audio_bytes, meta = synthesize_speech(
            text=payload.text,
            lang=payload.lang,
            speed=payload.speed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TTSUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail={
                "code": exc.code,
                "message": str(exc),
                "install_instructions": exc.install_hint,
            },
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=503,
            detail={"code": "TTS_UNAVAILABLE", "message": str(exc)},
        ) from exc

    return Response(
        content=audio_bytes,
        media_type=meta.get("media_type", "audio/wav"),
        headers={
            "Cache-Control": "public, max-age=86400",
            "X-TTS-Provider": meta["provider"],
            "X-TTS-Voice": meta["voice"],
            "X-TTS-Lang": meta["lang"],
            "X-TTS-Cache": meta["cached"],
        },
    )
