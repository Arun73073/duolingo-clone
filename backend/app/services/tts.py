import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from typing import Dict, Optional, Tuple
from xml.sax.saxutils import escape

# Cache generated audio files on disk so repeated phrases never synthesize twice
TTS_CACHE_DIR = Path(__file__).resolve().parent.parent.parent / "tts_cache"
MEMORY_AUDIO_CACHE: Dict[str, bytes] = {}
MAX_MEMORY_CACHE_ITEMS = 250

# Voice configuration per language for Azure AI Speech, Google Cloud TTS, and macOS Say
AZURE_VOICES = {
    "en-GB": "en-GB-SoniaNeural",
    "hi-IN": "hi-IN-SwaraNeural",
    "es-ES": "es-ES-ElviraNeural",
    "fr-FR": "fr-FR-DeniseNeural",
}

GOOGLE_VOICES = {
    "en-GB": "en-GB-Neural2-A",
    "hi-IN": "hi-IN-Neural2-A",
    "es-ES": "es-ES-Neural2-A",
    "fr-FR": "fr-FR-Neural2-A",
}

MACOS_SAY_VOICES = {
    "en-GB": "Shelley (English (UK))",
    "hi-IN": "Lekha",
    "es-ES": "Mónica",
    "fr-FR": "Shelley (French (France))",
}

# Curated British English IPA pronunciation dictionary for tricky or commonly
# mispronounced vocabulary — preserves exact displayed spelling in SSML.
BRITISH_IPA_DICTIONARY = {
    "schedule": "ˈʃɛdjuːl",
    "tomato": "təˈmɑːtəʊ",
    "water": "ˈwɔːtə",
    "tea": "tiː",
    "station": "ˈsteɪʃən",
    "railway": "ˈreɪlweɪ",
    "library": "ˈlaɪbrəri",
    "wednesday": "ˈwɛnzdeɪ",
    "comfortable": "ˈkʌmftəbl",
    "pronunciation": "prəˌnʌnsiˈeɪʃən",
    "queue": "kjuː",
    "herb": "hɜːb",
    "often": "ˈɒfən",
    "neither": "ˈnaɪðə",
    "either": "ˈaɪðə",
    "vitamin": "ˈvɪtəmɪn",
    "route": "ruːt",
    "passport": "ˈpɑːspɔːt",
    "breakfast": "ˈbrɛkfəst",
    "restaurant": "ˈrɛstrɒnt",
    "medicine": "ˈmɛdsɪn",
    "congratulations": "kənˌɡrætʃʊˈleɪʃənz",
    "nearest": "ˈnɪərɪst",
}


def normalize_speech_lang(lang: str) -> str:
    """Normalize any language tag; all English defaults strictly to British English (en-GB)."""
    cleaned = (lang or "en-GB").strip()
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


def get_active_tts_info() -> dict:
    """Inspect environment credentials and system TTS to report active voices."""
    azure_key = os.getenv("AZURE_SPEECH_KEY", "").strip()
    azure_region = os.getenv("AZURE_SPEECH_REGION", "").strip()
    google_key = os.getenv("GOOGLE_TTS_API_KEY", "").strip()

    if azure_key and azure_region:
        return {
            "provider": "azure",
            "provider_label": "Azure AI Speech (Neural)",
            "english_voice": AZURE_VOICES["en-GB"],
            "hindi_voice": AZURE_VOICES["hi-IN"],
            "voices": AZURE_VOICES,
            "configured": True,
        }

    if google_key:
        return {
            "provider": "google",
            "provider_label": "Google Cloud Text-to-Speech (Neural2)",
            "english_voice": GOOGLE_VOICES["en-GB"],
            "hindi_voice": GOOGLE_VOICES["hi-IN"],
            "voices": GOOGLE_VOICES,
            "configured": True,
        }

    if _is_macos_say_available():
        return {
            "provider": "macos_say",
            "provider_label": "macOS Speech Synthesizer (en-GB & hi-IN)",
            "english_voice": MACOS_SAY_VOICES["en-GB"],
            "hindi_voice": MACOS_SAY_VOICES["hi-IN"],
            "voices": MACOS_SAY_VOICES,
            "configured": True,
        }

    return {
        "provider": "browser_fallback",
        "provider_label": "Browser Web Speech API Fallback (en-GB & hi-IN)",
        "english_voice": AZURE_VOICES["en-GB"],
        "hindi_voice": AZURE_VOICES["hi-IN"],
        "voices": AZURE_VOICES,
        "configured": False,
    }


def _apply_british_ipa_ssml(escaped_text: str) -> str:
    """
    Wrap difficult British vocabulary with SSML <phoneme alphabet="ipa"> tags
    while keeping the exact visible words intact.
    """
    word_pattern = re.compile(
        r"\b(" + "|".join(re.escape(w) for w in BRITISH_IPA_DICTIONARY.keys()) + r")\b",
        flags=re.IGNORECASE,
    )

    def _replace(match: re.Match) -> str:
        word = match.group(0)
        ipa = BRITISH_IPA_DICTIONARY.get(word.lower())
        if not ipa:
            return word
        return f'<phoneme alphabet="ipa" ph="{ipa}">{word}</phoneme>'

    return word_pattern.sub(_replace, escaped_text)


def build_ssml(text: str, lang: str, speed: str, voice_name: str) -> str:
    """
    Build clean SSML with natural punctuation pauses, learner-friendly rate,
    and British English IPA guidance for tricky words.
    """
    norm_lang = normalize_speech_lang(lang)
    escaped = escape(text.strip())

    if norm_lang == "en-GB":
        escaped = _apply_british_ipa_ssml(escaped)

    # Add natural short pauses at commas and sentence boundaries (when followed by text)
    escaped = re.sub(r",\s+", ', <break time="160ms"/>', escaped)
    escaped = re.sub(r"([.?!।])\s+(?=\S)", r'\1 <break time="280ms"/>', escaped)

    # Slightly unhurried tutor pace for normal, clear slow pace for learners
    rate = "-28%" if speed == "slow" else "-6%"

    return (
        f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{norm_lang}">'
        f'<voice name="{voice_name}">'
        f'<prosody rate="{rate}">{escaped}</prosody>'
        f"</voice>"
        f"</speak>"
    )


def _cache_key(provider: str, voice: str, lang: str, speed: str, text: str) -> str:
    raw = f"{provider}|{voice}|{lang}|{speed}|{text.strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _synthesize_azure(ssml: str, api_key: str, region: str) -> bytes:
    endpoint = f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    req = urllib.request.Request(
        endpoint,
        data=ssml.encode("utf-8"),
        method="POST",
        headers={
            "Ocp-Apim-Subscription-Key": api_key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
            "User-Agent": "duolingo-clone-tts",
        },
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        return resp.read()


def _synthesize_google(ssml: str, lang: str, voice_name: str, speed: str, api_key: str) -> bytes:
    endpoint = f"https://texttospeech.googleapis.com/v1/text:synthesize?key={api_key}"
    payload = json.dumps(
        {
            "input": {"ssml": ssml},
            "voice": {
                "languageCode": lang,
                "name": voice_name,
                "ssmlGender": "FEMALE",
            },
            "audioConfig": {
                "audioEncoding": "MP3",
                "speakingRate": 0.72 if speed == "slow" else 0.94,
            },
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        endpoint,
        data=payload,
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return base64.b64decode(data["audioContent"])


def _synthesize_macos_say(text: str, voice_name: str, speed: str) -> bytes:
    """
    Synthesize UTF-8 text (including Devanagari Hindi) into AAC (.m4a) audio
    using the native macOS speech synthesizer without altering the original text.
    """
    say_bin = shutil.which("say") or "/usr/bin/say"
    rate_wpm = "130" if speed == "slow" else "168"
    tmp_file = tempfile.NamedTemporaryFile(suffix=".m4a", delete=False)
    tmp_path = tmp_file.name
    tmp_file.close()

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
    Generate or return cached speech audio bytes using Azure AI Speech,
    Google Cloud TTS, or native macOS Speech Synthesizer (en-GB & hi-IN).
    Raises RuntimeError with a clear message if no TTS backend is available or synthesis fails.
    """
    clean_text = (text or "").strip()
    if not clean_text:
        raise ValueError("Text for speech synthesis cannot be empty.")

    norm_lang = normalize_speech_lang(lang)
    norm_speed = "slow" if speed == "slow" else "normal"
    info = get_active_tts_info()

    if not info["configured"]:
        raise RuntimeError(
            "No backend TTS engine or cloud credentials are configured."
        )

    provider = info["provider"]
    voice_name = info["voices"].get(norm_lang, info["english_voice"])
    ext = "m4a" if provider == "macos_say" else "mp3"
    media_type = "audio/mp4" if provider == "macos_say" else "audio/mpeg"
    key = _cache_key(provider, voice_name, norm_lang, norm_speed, clean_text)

    # 1. Check in-memory cache
    if key in MEMORY_AUDIO_CACHE:
        return MEMORY_AUDIO_CACHE[key], {
            "provider": provider,
            "voice": voice_name,
            "lang": norm_lang,
            "media_type": media_type,
            "cached": "memory",
        }

    # 2. Check disk cache
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = TTS_CACHE_DIR / f"{key}.{ext}"
    if cache_file.exists():
        audio_bytes = cache_file.read_bytes()
        if len(MEMORY_AUDIO_CACHE) >= MAX_MEMORY_CACHE_ITEMS:
            MEMORY_AUDIO_CACHE.pop(next(iter(MEMORY_AUDIO_CACHE)))
        MEMORY_AUDIO_CACHE[key] = audio_bytes
        return audio_bytes, {
            "provider": provider,
            "voice": voice_name,
            "lang": norm_lang,
            "media_type": media_type,
            "cached": "disk",
        }

    # 3. Synthesize via configured backend engine
    try:
        if provider == "azure":
            ssml = build_ssml(clean_text, norm_lang, norm_speed, voice_name)
            audio_bytes = _synthesize_azure(
                ssml,
                os.getenv("AZURE_SPEECH_KEY", "").strip(),
                os.getenv("AZURE_SPEECH_REGION", "").strip(),
            )
        elif provider == "google":
            ssml = build_ssml(clean_text, norm_lang, norm_speed, voice_name)
            audio_bytes = _synthesize_google(
                ssml,
                norm_lang,
                voice_name,
                norm_speed,
                os.getenv("GOOGLE_TTS_API_KEY", "").strip(),
            )
        else:
            audio_bytes = _synthesize_macos_say(clean_text, voice_name, norm_speed)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"TTS provider error ({exc.code}): {body[:160]}") from exc
    except Exception as exc:
        raise RuntimeError(f"TTS synthesis failed: {exc}") from exc

    # Persist to disk and memory cache
    cache_file.write_bytes(audio_bytes)
    if len(MEMORY_AUDIO_CACHE) >= MAX_MEMORY_CACHE_ITEMS:
        MEMORY_AUDIO_CACHE.pop(next(iter(MEMORY_AUDIO_CACHE)))
    MEMORY_AUDIO_CACHE[key] = audio_bytes

    return audio_bytes, {
        "provider": provider,
        "voice": voice_name,
        "lang": norm_lang,
        "media_type": media_type,
        "cached": "miss",
    }
