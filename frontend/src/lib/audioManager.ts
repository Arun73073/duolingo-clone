"use client";

export type SpeechSpeed = "normal" | "slow";
export type SfxKind = "correct" | "incorrect" | "complete" | "achievement";

export interface SoundSettingsState {
  soundEffects: boolean;
  spokenAudio: boolean;
  autoPronounce: boolean;
  speechSpeed: SpeechSpeed;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

const SOUND_STORAGE_KEY = "duo_sound_settings";

const DEFAULT_SOUND_SETTINGS: SoundSettingsState = {
  soundEffects: true,
  spokenAudio: true,
  autoPronounce: true,
  speechSpeed: "normal",
};

// Client-side MP3 ObjectURL cache so replays never call /api/tts twice
const clientAudioCache = new Map<string, string>();
let activeAudioElement: HTMLAudioElement | null = null;
let activeAudioCtx: AudioContext | null = null;
let currentSpeechListener: ((speaking: boolean) => void) | null = null;
let speechRequestSeq = 0;

export function getStoredSoundSettings(): SoundSettingsState {
  if (typeof window === "undefined") return DEFAULT_SOUND_SETTINGS;
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (!raw) return DEFAULT_SOUND_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      soundEffects:
        typeof parsed.soundEffects === "boolean" ? parsed.soundEffects : true,
      spokenAudio:
        typeof parsed.spokenAudio === "boolean" ? parsed.spokenAudio : true,
      autoPronounce:
        typeof parsed.autoPronounce === "boolean" ? parsed.autoPronounce : true,
      speechSpeed: parsed.speechSpeed === "slow" ? "slow" : "normal",
    };
  } catch {
    return DEFAULT_SOUND_SETTINGS;
  }
}

export function saveSoundSettingsLocally(settings: SoundSettingsState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function mapCourseCodeToSpeechLang(courseCode?: string): string {
  switch ((courseCode || "hi").toLowerCase()) {
    case "hi":
      return "hi-IN";
    case "es":
      return "es-ES";
    case "fr":
      return "fr-FR";
    default:
      return "en-GB";
  }
}

/**
 * Determine the correct BCP-47 speech language for a prompt/question
 * so English uses British English (en-GB) and Hindi/Spanish/French
 * use their matching native language voice.
 */
export function detectExerciseSpeechLang(
  text: string,
  courseLangCode?: string,
  exercisePrompt?: string
): string {
  if (/[\u0900-\u097F]/.test(text)) {
    return "hi-IN";
  }

  const promptLower = (exercisePrompt || "").toLowerCase();
  const askingToTranslateIntoTarget =
    promptLower.includes("into hindi") ||
    promptLower.includes("into spanish") ||
    promptLower.includes("into french") ||
    promptLower.includes("for '") ||
    promptLower.includes("choose the best phrase");

  if (askingToTranslateIntoTarget) {
    return "en-GB";
  }

  return mapCourseCodeToSpeechLang(courseLangCode);
}

export function normalizeSpeechLang(lang: string): string {
  const lower = (lang || "en-GB").toLowerCase();
  if (lower.startsWith("en")) return "en-GB";
  if (lower.startsWith("hi")) return "hi-IN";
  if (lower.startsWith("es")) return "es-ES";
  if (lower.startsWith("fr")) return "fr-FR";
  return "en-GB";
}

export function stopSpeech(): void {
  speechRequestSeq += 1;

  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeAudioElement = null;
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancel errors
    }
  }

  if (currentSpeechListener) {
    currentSpeechListener(false);
    currentSpeechListener = null;
  }
}

function findBestBrowserVoice(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const target = normalizeSpeechLang(lang).toLowerCase();
  const prefix = target.split("-")[0];

  // Filter voices matching exact locale first, then language prefix
  const candidates = voices.filter(
    (v) => v.lang.toLowerCase() === target
  );
  const pool =
    candidates.length > 0
      ? candidates
      : voices.filter(
          (v) =>
            v.lang.toLowerCase().startsWith(`${prefix}-`) ||
            v.lang.toLowerCase() === prefix
        );

  if (!pool.length) return null;

  // Prefer natural female voices per language and avoid novelty/robotic voices
  const preferredNamesByLang: Record<string, string[]> = {
    "en-gb": [
      "sonia",
      "libby",
      "serena",
      "kate",
      "shelley",
      "martha",
      "hazel",
      "google uk english female",
      "female",
    ],
    "hi-in": ["swara", "lekha", "google हिन्दी", "female"],
    "es-es": ["elvira", "mónica", "monica", "luciana", "female"],
    "fr-fr": ["denise", "amélie", "amelie", "audrey", "female"],
  };
  const avoidNames = ["eddy", "reed", "rocko", "grandma", "grandpa", "albert", "fred", "daniel"];

  const preferred = preferredNamesByLang[target] || [];
  const scored = [...pool].sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();

    const aAvoid = avoidNames.some((w) => aName.includes(w)) ? -50 : 0;
    const bAvoid = avoidNames.some((w) => bName.includes(w)) ? -50 : 0;

    const aPrefIdx = preferred.findIndex((p) => aName.includes(p));
    const bPrefIdx = preferred.findIndex((p) => bName.includes(p));

    const aScore = aAvoid + (aPrefIdx >= 0 ? 100 - aPrefIdx * 5 : 0);
    const bScore = bAvoid + (bPrefIdx >= 0 ? 100 - bPrefIdx * 5 : 0);
    return bScore - aScore;
  });

  return scored[0] || null;
}

function playBrowserFallback(
  text: string,
  lang: string,
  speed: SpeechSpeed,
  requestSeq: number,
  onStateChange?: (speaking: boolean) => void
): SpeakResult {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onStateChange?.(false);
    return { started: false, reason: "unsupported" };
  }
  if (requestSeq !== speechRequestSeq) {
    return { started: false, reason: "cancelled" };
  }

  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = speed === "slow" ? 0.72 : 0.94;
    utterance.pitch = 1.02;

    const matchedVoice = findBestBrowserVoice(lang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    currentSpeechListener = onStateChange || null;
    utterance.onstart = () => {
      if (requestSeq === speechRequestSeq) onStateChange?.(true);
    };
    utterance.onend = () => {
      onStateChange?.(false);
      if (currentSpeechListener === onStateChange) {
        currentSpeechListener = null;
      }
    };
    utterance.onerror = () => {
      onStateChange?.(false);
      if (currentSpeechListener === onStateChange) {
        currentSpeechListener = null;
      }
    };

    onStateChange?.(true);
    window.speechSynthesis.speak(utterance);
    return { started: true, voiceMatched: !!matchedVoice, engine: "browser" };
  } catch {
    onStateChange?.(false);
    return { started: false, reason: "unsupported" };
  }
}

function playBlobUrl(
  blobUrl: string,
  requestSeq: number,
  onStateChange?: (speaking: boolean) => void
): Promise<SpeakResult> {
  return new Promise((resolve) => {
    if (requestSeq !== speechRequestSeq) {
      resolve({ started: false, reason: "cancelled" });
      return;
    }

    const audio = new Audio(blobUrl);
    activeAudioElement = audio;
    currentSpeechListener = onStateChange || null;

    audio.onended = () => {
      if (activeAudioElement === audio) activeAudioElement = null;
      onStateChange?.(false);
      if (currentSpeechListener === onStateChange) currentSpeechListener = null;
    };
    audio.onerror = () => {
      if (activeAudioElement === audio) activeAudioElement = null;
      onStateChange?.(false);
      if (currentSpeechListener === onStateChange) currentSpeechListener = null;
    };

    onStateChange?.(true);
    audio
      .play()
      .then(() => {
        resolve({ started: true, voiceMatched: true, engine: "neural" });
      })
      .catch(() => {
        if (activeAudioElement === audio) activeAudioElement = null;
        onStateChange?.(false);
        resolve({ started: false, reason: "unsupported" });
      });
  });
}

export interface SpeakResult {
  started: boolean;
  reason?: "muted" | "unsupported" | "empty" | "cancelled";
  voiceMatched?: boolean;
  engine?: "neural" | "browser";
}

export async function speakText(
  text: string,
  options: {
    lang: string;
    speed?: SpeechSpeed;
    spokenAudioEnabled?: boolean;
    onStateChange?: (speaking: boolean) => void;
  }
): Promise<SpeakResult> {
  const cleanText = (text || "").trim();
  if (!cleanText) return { started: false, reason: "empty" };

  const settings = getStoredSoundSettings();
  const isSpokenEnabled =
    options.spokenAudioEnabled !== undefined
      ? options.spokenAudioEnabled
      : settings.spokenAudio;

  if (!isSpokenEnabled) {
    stopSpeech();
    return { started: false, reason: "muted" };
  }

  stopSpeech();
  const mySeq = speechRequestSeq;
  const normLang = normalizeSpeechLang(options.lang);
  const speed = options.speed || settings.speechSpeed;
  const cacheKey = `${normLang}:${speed}:${cleanText}`;

  // 1. Instant replay from client cache if already synthesized
  const cachedBlobUrl = clientAudioCache.get(cacheKey);
  if (cachedBlobUrl) {
    return playBlobUrl(cachedBlobUrl, mySeq, options.onStateChange);
  }

  // 2. Request high-quality neural MP3 from FastAPI backend (/api/tts)
  try {
    options.onStateChange?.(true);
    const resp = await fetch(`${API_BASE_URL}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleanText, lang: normLang, speed }),
    });

    if (mySeq !== speechRequestSeq) {
      options.onStateChange?.(false);
      return { started: false, reason: "cancelled" };
    }

    if (resp.ok) {
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      clientAudioCache.set(cacheKey, blobUrl);
      return playBlobUrl(blobUrl, mySeq, options.onStateChange);
    }
  } catch {
    // Backend unavailable or 503 (no cloud key configured): fall back cleanly below
  }

  if (mySeq !== speechRequestSeq) {
    options.onStateChange?.(false);
    return { started: false, reason: "cancelled" };
  }

  // 3. Graceful fallback to browser Web Speech API preferring British female (en-GB)
  return playBrowserFallback(
    cleanText,
    normLang,
    speed,
    mySeq,
    options.onStateChange
  );
}

export function playSfx(kind: SfxKind, enabledOverride?: boolean): void {
  const settings = getStoredSoundSettings();
  const enabled =
    enabledOverride !== undefined ? enabledOverride : settings.soundEffects;

  if (!enabled || typeof window === "undefined") return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (activeAudioCtx && activeAudioCtx.state !== "closed") {
      activeAudioCtx.close().catch(() => {});
    }

    const ctx = new AudioCtx();
    activeAudioCtx = ctx;
    const now = ctx.currentTime;

    const playNote = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = "sine",
      volume = 0.08
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.linearRampToValueAtTime(volume, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    if (kind === "correct") {
      playNote(523.25, 0, 0.14, "sine", 0.08);
      playNote(659.25, 0.08, 0.2, "sine", 0.09);
    } else if (kind === "incorrect") {
      playNote(246.94, 0, 0.14, "triangle", 0.08);
      playNote(196.0, 0.1, 0.22, "triangle", 0.08);
    } else if (kind === "complete") {
      playNote(523.25, 0, 0.12, "sine", 0.08);
      playNote(659.25, 0.09, 0.12, "sine", 0.08);
      playNote(783.99, 0.18, 0.14, "sine", 0.09);
      playNote(1046.5, 0.27, 0.3, "sine", 0.09);
    } else if (kind === "achievement") {
      playNote(587.33, 0, 0.14, "sine", 0.08);
      playNote(783.99, 0.09, 0.14, "sine", 0.08);
      playNote(987.77, 0.18, 0.28, "sine", 0.09);
    }
  } catch {
    // Gracefully ignore browser audio restrictions
  }
}
