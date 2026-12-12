"use client";

export type SpeechSpeed = "normal" | "slow";
export type SfxKind = "correct" | "incorrect" | "complete" | "achievement";

export interface SoundSettingsState {
  soundEffects: boolean;
  spokenAudio: boolean;
  autoPronounce: boolean;
  speechSpeed: SpeechSpeed;
}

const SOUND_STORAGE_KEY = "duo_sound_settings";

const DEFAULT_SOUND_SETTINGS: SoundSettingsState = {
  soundEffects: true,
  spokenAudio: true,
  autoPronounce: true,
  speechSpeed: "normal",
};

let activeAudioCtx: AudioContext | null = null;
let currentSpeechListener: ((speaking: boolean) => void) | null = null;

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
      return "en-US";
  }
}

/**
 * Determine the correct BCP-47 speech language for a prompt/question
 * so English prompts use an English voice and Hindi/Spanish/French
 * phrases use their matching native voice.
 */
export function detectExerciseSpeechLang(
  text: string,
  courseLangCode?: string,
  exercisePrompt?: string
): string {
  // Any Devanagari characters always belong to Hindi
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
    return "en-US";
  }

  return mapCourseCodeToSpeechLang(courseLangCode);
}

export function stopSpeech(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech cancel errors
  }
  if (currentSpeechListener) {
    currentSpeechListener(false);
    currentSpeechListener = null;
  }
}

function findMatchingVoice(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const target = lang.toLowerCase();
  const prefix = target.split("-")[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === target);
  if (exact) return exact;

  const byPrefix = voices.find((v) =>
    v.lang.toLowerCase().startsWith(`${prefix}-`) || v.lang.toLowerCase() === prefix
  );
  return byPrefix || null;
}

export interface SpeakResult {
  started: boolean;
  reason?: "muted" | "unsupported" | "empty";
  voiceMatched?: boolean;
}

export function speakText(
  text: string,
  options: {
    lang: string;
    speed?: SpeechSpeed;
    spokenAudioEnabled?: boolean;
    onStateChange?: (speaking: boolean) => void;
  }
): SpeakResult {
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

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { started: false, reason: "unsupported" };
  }

  stopSpeech();

  try {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = options.lang;

    const speed = options.speed || settings.speechSpeed;
    utterance.rate = speed === "slow" ? 0.68 : 0.95;

    const matchedVoice = findMatchingVoice(options.lang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    currentSpeechListener = options.onStateChange || null;
    utterance.onstart = () => {
      options.onStateChange?.(true);
    };
    utterance.onend = () => {
      options.onStateChange?.(false);
      if (currentSpeechListener === options.onStateChange) {
        currentSpeechListener = null;
      }
    };
    utterance.onerror = () => {
      options.onStateChange?.(false);
      if (currentSpeechListener === options.onStateChange) {
        currentSpeechListener = null;
      }
    };

    options.onStateChange?.(true);
    window.speechSynthesis.speak(utterance);
    return { started: true, voiceMatched: !!matchedVoice };
  } catch {
    options.onStateChange?.(false);
    return { started: false, reason: "unsupported" };
  }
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

    // Close previous context so multiple sound effects never overlap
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
      playNote(523.25, 0, 0.14, "sine", 0.08); // C5
      playNote(659.25, 0.08, 0.2, "sine", 0.09); // E5
    } else if (kind === "incorrect") {
      playNote(246.94, 0, 0.14, "triangle", 0.08); // B3
      playNote(196.0, 0.1, 0.22, "triangle", 0.08); // G3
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
