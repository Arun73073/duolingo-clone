import hashlib
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Dict, Optional, Tuple

# Cache synthesized audio clips on disk and in memory so replay is instant
TTS_CACHE_DIR = Path(__file__).resolve().parent.parent.parent / "tts_cache"
MEMORY_AUDIO_CACHE: Dict[str, bytes] = {}
MAX_MEMORY_CACHE_ITEMS = 250

# Preferred free local macOS voices by BCP-47 locale (checked dynamically via `say -v ?`)
PREFERRED_MACOS_VOICES = {
    "en-GB": [
        "Serena",
        "Kate",
        "Shelley (English (UK))",
        "Sandy (English (UK))",
        "Flo (English (UK))",
    ],
    "hi-IN": [
        "Lekha (Hindi (India))",
        "Lekha",
    ],
    "es-ES": [
        "Mónica (Spanish (Spain))",
        "Mónica",
        "Shelley (Spanish (Spain))",
    ],
    "fr-FR": [
        "Amélie",
        "Shelley (French (France))",
        "Audrey",
    ],
}

INSTALL_INSTRUCTIONS = {
    "hi-IN": (
        "No Hindi (hi-IN) voice found in browser or OS. "
        "To install one for free: macOS → System Settings → Accessibility → Spoken Content → "
        "System Voice → Manage Voices → Download 'Lekha' (Hindi India); "
        "Windows → Settings → Time & Language → Speech → Add Hindi (India)."
    ),
    "en-GB": (
        "No British English (en-GB) voice found. Install a UK English speech voice in your OS "
        "or browser settings."
    ),
}

_DISCOVERED_VOICES_CACHE: Optional[Dict[str, Optional[str]]] = None


class TTSUnavailableError(RuntimeError):
    """Structured error raised when no free local OS voice exists for a language."""

    def __init__(self, code: str, message: str, install_hint: Optional[str] = None):
        super().__init__(message)
        self.code = code
        self.install_hint = install_hint


def normalize_speech_lang(lang: str) -> str:
    """Normalize any language tag; English defaults strictly to British English (en-GB)."""
    cleaned = (lang or "en-GB").strip().replace("_", "-")
    lower = cleaned.lower()
    if lower.startswith("en"):
        return "en-GB"
    if lower.startswith("hi"):
        return "hi-IN"
    if lower.startswith("es"):
        return "es-ES"
    if lower.startswith("fr"):
        return "fr-FR"
    return "en-GB"


def _is_macos_say_available() -> bool:
    return sys.platform == "darwin" and bool(shutil.which("say"))


def _parse_say_voices_output(raw_output: str) -> Dict[str, Optional[str]]:
    """
    Parse `say -v '?'` output into the best genuine installed voice per locale.
    Never assigns an English voice to Hindi or another target language.
    """
    available_by_locale: Dict[str, list[str]] = {
        "en-GB": [],
        "hi-IN": [],
        "es-ES": [],
        "fr-FR": [],
    }
    line_re = re.compile(r"^(.+?)\s+([a-z]{2}[_-][A-Z]{2})\s+#")

    for line in raw_output.splitlines():
        match = line_re.match(line.strip())
        if not match:
            continue
        voice_name = match.group(1).strip()
        locale = normalize_speech_lang(match.group(2))
        raw_locale = match.group(2).replace("_", "-").lower()

        if raw_locale.startswith("en") and raw_locale != "en-gb":
            continue
        if locale in available_by_locale and voice_name not in available_by_locale[locale]:
            available_by_locale[locale].append(voice_name)

    selected: Dict[str, Optional[str]] = {}
    for locale, installed in available_by_locale.items():
        if not installed:
            selected[locale] = None
            continue
        preferred = PREFERRED_MACOS_VOICES.get(locale, [])
        chosen = None
        for pref in preferred:
            for inst in installed:
                if inst.lower() == pref.lower():
                    chosen = inst
                    break
            if chosen:
                break
        if not chosen:
            # Skip novelty voices if possible
            novelty = ("eddy", "reed", "rocko", "grandma", "grandpa", "albert", "fred", "daniel", "jacques", "thomas")
            non_novelty = [v for v in installed if not any(n in v.lower() for n in novelty)]
            chosen = non_novelty[0] if non_novelty else installed[0]
        selected[locale] = chosen

    return selected


def discover_macos_voices(force_refresh: bool = False) -> Dict[str, Optional[str]]:
    """Inspect free local macOS `say` voices installed on this machine."""
    global _DISCOVERED_VOICES_CACHE
    if _DISCOVERED_VOICES_CACHE is not None and not force_refresh:
        return _DISCOVERED_VOICES_CACHE

    if not _is_macos_say_available():
        _DISCOVERED_VOICES_CACHE = {
            "en-GB": None,
            "hi-IN": None,
            "es-ES": None,
            "fr-FR": None,
        }
        return _DISCOVERED_VOICES_CACHE

    say_bin = shutil.which("say") or "/usr/bin/say"
    try:
        proc = subprocess.run(
            [say_bin, "-v", "?"],
            check=True,
            capture_output=True,
            text=True,
            timeout=5,
        )
        _DISCOVERED_VOICES_CACHE = _parse_say_voices_output(proc.stdout)
    except Exception:
        _DISCOVERED_VOICES_CACHE = {
            "en-GB": "Shelley (English (UK))",
            "hi-IN": "Lekha",
            "es-ES": "Mónica",
            "fr-FR": "Shelley (French (France))",
        }
    return _DISCOVERED_VOICES_CACHE


def get_active_tts_info() -> dict:
    """Report free local macOS TTS voices and browser Web Speech capability."""
    has_macos = _is_macos_say_available()
    voices = discover_macos_voices() if has_macos else {
        "en-GB": None,
        "hi-IN": None,
        "es-ES": None,
        "fr-FR": None,
    }
    hindi_voice = voices.get("hi-IN")
    english_voice = voices.get("en-GB")

    if has_macos and (hindi_voice or english_voice):
        return {
            "provider": "macos_say",
            "provider_label": "Free Browser Web Speech + Local macOS Voice (say)",
            "english_voice": english_voice or "Browser en-GB",
            "hindi_voice": hindi_voice,
            "hindi_available": bool(hindi_voice),
            "voices": {k: v for k, v in voices.items() if v},
            "configured": True,
            "is_free": True,
            "install_instructions": None if hindi_voice else INSTALL_INSTRUCTIONS["hi-IN"],
        }

    return {
        "provider": "browser_only",
        "provider_label": "Free Browser Web Speech API",
        "english_voice": "Browser en-GB",
        "hindi_voice": None,
        "hindi_available": False,
        "voices": {},
        "configured": False,
        "is_free": True,
        "install_instructions": INSTALL_INSTRUCTIONS["hi-IN"],
    }


def _cache_key(provider: str, voice: str, lang: str, speed: str, text: str) -> str:
    raw = f"{provider}|{voice}|{lang}|{speed}|{text.strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _synthesize_macos_say(text: str, voice_name: str, speed: str) -> bytes:
    """
    Synthesize UTF-8 text (including Devanagari Hindi) into playable AAC (.m4a) audio
    using the free native macOS `say` speech engine without altering original text.
    """
    say_bin = shutil.which("say") or "/usr/bin/say"
    rate_wpm = "128" if speed == "slow" else "166"
    tmp_file = tempfile.NamedTemporaryFile(suffix=".m4a", delete=False)
    tmp_path = tmp_file.name
    tmp_file.close()

    # Use short bare voice name if needed (e.g. "Lekha (Hindi (India))" -> "Lekha" works, or full name)
    try:
        subprocess.run(
            [
                say_bin,
                "-v",
                voice_name,
                "-r",
                rate_wpm,
                "-o",
                tmp_path,
                "--data-format=aac",
                text,
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=15,
        )
        return Path(tmp_path).read_bytes()
    finally:
        try:
            Path(tmp_path).unlink(missing_ok=True)
        except OSError:
            pass


def synthesize_speech(
    text: str, lang: str = "en-GB", speed: str = "normal"
) -> Tuple[bytes, dict]:
    """
    Generate or return cached free audio bytes via local macOS `say` when a native
    voice for that language is installed. Never substitutes an English voice for Hindi.
    """
    clean_text = (text or "").strip()
    if not clean_text:
        raise ValueError("Text for speech synthesis cannot be empty.")

    norm_lang = normalize_speech_lang(lang)
    # Safety guard: Devanagari script ALWAYS enforces hi-IN (never an English voice)
    if any("\u0900" <= ch <= "\u097F" for ch in clean_text):
        norm_lang = "hi-IN"

    norm_speed = "slow" if speed == "slow" else "normal"

    if not _is_macos_say_available():
        raise TTSUnavailableError(
            "VOICE_UNAVAILABLE",
            f"No local backend voice available for {norm_lang}.",
            INSTALL_INSTRUCTIONS.get(norm_lang, INSTALL_INSTRUCTIONS["hi-IN"]),
        )

    voices = discover_macos_voices()
    voice_name = voices.get(norm_lang)
    if not voice_name:
        raise TTSUnavailableError(
            "VOICE_UNAVAILABLE",
            f"No {norm_lang} voice is installed on this computer.",
            INSTALL_INSTRUCTIONS.get(norm_lang, INSTALL_INSTRUCTIONS["hi-IN"]),
        )

    provider = "macos_say"
    key = _cache_key(provider, voice_name, norm_lang, norm_speed, clean_text)

    # 1. Check in-memory cache
    if key in MEMORY_AUDIO_CACHE:
        return MEMORY_AUDIO_CACHE[key], {
            "provider": provider,
            "voice": voice_name,
            "lang": norm_lang,
            "media_type": "audio/mp4",
            "cached": "memory",
        }

    # 2. Check disk cache
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = TTS_CACHE_DIR / f"{key}.m4a"
    if cache_file.exists():
        audio_bytes = cache_file.read_bytes()
        if len(MEMORY_AUDIO_CACHE) >= MAX_MEMORY_CACHE_ITEMS:
            MEMORY_AUDIO_CACHE.pop(next(iter(MEMORY_AUDIO_CACHE)))
        MEMORY_AUDIO_CACHE[key] = audio_bytes
        return audio_bytes, {
            "provider": provider,
            "voice": voice_name,
            "lang": norm_lang,
            "media_type": "audio/mp4",
            "cached": "disk",
        }

    # 3. Synthesize locally via free macOS `say`
    try:
        audio_bytes = _synthesize_macos_say(clean_text, voice_name, norm_speed)
    except Exception as exc:
        raise TTSUnavailableError(
            "TTS_SYNTHESIS_ERROR",
            f"Local macOS voice synthesis failed ({type(exc).__name__}).",
            INSTALL_INSTRUCTIONS.get(norm_lang),
        ) from exc

    cache_file.write_bytes(audio_bytes)
    if len(MEMORY_AUDIO_CACHE) >= MAX_MEMORY_CACHE_ITEMS:
        MEMORY_AUDIO_CACHE.pop(next(iter(MEMORY_AUDIO_CACHE)))
    MEMORY_AUDIO_CACHE[key] = audio_bytes

    return audio_bytes, {
        "provider": provider,
        "voice": voice_name,
        "lang": norm_lang,
        "media_type": "audio/mp4",
        "cached": "miss",
    }
