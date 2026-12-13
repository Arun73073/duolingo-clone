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

// Module-level state so utterances aren't GC'd and audio never overlaps
const clientAudioCache = new Map<string, string>();
let activeAudioElement: HTMLAudioElement | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudioCtx: AudioContext | null = null;
let currentSpeechListener: ((state: "idle" | "loading" | "playing") => void) | null = null;
let speechRequestSeq = 0;
let pendingSpeechTimer: ReturnType<typeof setTimeout> | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let cloudTtsConfigured: boolean | null = null;
let cloudEnglishVoiceName = "Shelley (English (UK))";
let cloudVoicesByLang: Record<string, string> = {
  "en-GB": "Shelley (English (UK))",
  "hi-IN": "Lekha (Hindi (India))",
  "es-ES": "Mónica (Spanish (Spain))",
  "fr-FR": "Amélie",
};
let backendInstallInstructions: string | null = null;

export const DEFAULT_HINDI_INSTALL_INSTRUCTIONS =
  "No Hindi (hi-IN) voice found in this browser or OS. To install one free: " +
  "macOS → System Settings → Accessibility → Spoken Content → System Voice → Manage Voices → Download 'Lekha' (Hindi India); " +
  "Windows → Settings → Time & Language → Speech → Add Hindi (India).";

// Warm up browser speech synthesis voices as soon as module loads on client
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  const loadVoices = () => {
    try {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) cachedVoices = list;
    } catch {
      // Ignore browser voice enumeration errors
    }
  };
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

export async function refreshCloudTtsStatus(): Promise<{
  configured: boolean;
  providerLabel: string;
  englishVoice: string;
  hindiVoice: string | null;
  hindiAvailable: boolean;
  installInstructions: string | null;
}> {
  const browserHindi = getBestBrowserVoiceName("hi-IN");
  const browserEnglish = getBestBrowserVoiceName("en-GB");
  try {
    const resp = await fetch(`${API_BASE_URL}/api/tts/status`, {
      cache: "no-store",
    });
    if (resp.ok) {
      const data = await resp.json();
      cloudTtsConfigured = Boolean(data.configured);
      cloudEnglishVoiceName =
        data.english_voice || browserEnglish || "en-GB";
      if (data.voices && typeof data.voices === "object") {
        cloudVoicesByLang = data.voices;
      }
      backendInstallInstructions = data.install_instructions || null;
      return {
        configured: cloudTtsConfigured,
        providerLabel: data.provider_label || "Free Web Speech + Local macOS Voice",
        englishVoice: browserEnglish || cloudEnglishVoiceName,
        hindiVoice: browserHindi || data.hindi_voice || null,
        hindiAvailable: Boolean(browserHindi || data.hindi_available),
        installInstructions:
          browserHindi || data.hindi_available
            ? null
            : data.install_instructions || DEFAULT_HINDI_INSTALL_INSTRUCTIONS,
      };
    }
  } catch {
    // Backend status unavailable
  }
  cloudTtsConfigured = false;
  return {
    configured: false,
    providerLabel: "Free Browser Web Speech API",
    englishVoice: browserEnglish || "en-GB",
    hindiVoice: browserHindi,
    hindiAvailable: Boolean(browserHindi),
    installInstructions: browserHindi ? null : DEFAULT_HINDI_INSTALL_INSTRUCTIONS,
  };
}

export function isCloudTtsActive(): boolean {
  return cloudTtsConfigured === true;
}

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

export function normalizeSpeechLang(lang: string): string {
  const lower = (lang || "en-GB").toLowerCase();
  if (lower.startsWith("en")) return "en-GB";
  if (lower.startsWith("hi")) return "hi-IN";
  if (lower.startsWith("es")) return "es-ES";
  if (lower.startsWith("fr")) return "fr-FR";
  return "en-GB";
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

export function formatBlankForSpeech(
  text: string,
  fallbackCourseLang = "hi-IN"
): string {
  const isHindiOrTarget =
    /[\u0900-\u097F]/.test(text) || fallbackCourseLang !== "en-GB";
  return text.replace(/___/g, isHindiOrTarget ? " , " : "blank");
}

export function detectOptionSpeechLang(
  optionText: string,
  questionLang: string,
  targetCourseLang: string,
  explicitOptionLang?: string
): string {
  if (/[\u0900-\u097F]/.test(optionText)) {
    return "hi-IN";
  }
  if (explicitOptionLang) {
    return normalizeSpeechLang(explicitOptionLang);
  }
  return questionLang === "en-GB" ? targetCourseLang : "en-GB";
}

export function resolveSpeechLang(
  text: string,
  explicitLang?: string | null,
  fallbackLang = "en-GB"
): string {
  if (/[\u0900-\u097F]/.test(text)) {
    return "hi-IN";
  }
  if (explicitLang) {
    return normalizeSpeechLang(explicitLang);
  }
  return normalizeSpeechLang(fallbackLang);
}

export interface SpeechSegment {
  text: string;
  lang: string;
}

/**
 * Split mixed-script prose (e.g. English explanations quoting Hindi Devanagari words)
 * into clean sequential segments so each phrase is pronounced by its native voice.
 */
export function splitMixedTextSegments(
  text: string,
  baseLang = "en-GB"
): SpeechSegment[] {
  const hasHindi = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (!hasHindi || !hasLatin) {
    return [
      {
        text: text.trim(),
        lang: hasHindi ? "hi-IN" : normalizeSpeechLang(baseLang),
      },
    ];
  }

  // Match contiguous Devanagari runs vs non-Devanagari runs
  const regex =
    /([\u0900-\u097F][\u0900-\u097F\s।,?!]*[\u0900-\u097F।?!]|[\u0900-\u097F])/g;
  const rawParts = text.split(regex);
  const segments: SpeechSegment[] = [];

  for (const part of rawParts) {
    const cleaned = part.replace(/^[\s'"“”‘’()]+|[\s'"“”‘’()]+$/g, "").trim();
    if (!cleaned || !/[A-Za-z0-9\u0900-\u097F]/.test(cleaned)) continue;
    segments.push({
      text: cleaned,
      lang: /[\u0900-\u097F]/.test(cleaned)
        ? "hi-IN"
        : normalizeSpeechLang(baseLang),
    });
  }

  return segments.length > 0
    ? segments
    : [{ text: text.trim(), lang: normalizeSpeechLang(baseLang) }];
}

export function stopSpeech(): void {
  speechRequestSeq += 1;
  if (pendingSpeechTimer) {
    clearTimeout(pendingSpeechTimer);
    pendingSpeechTimer = null;
  }

  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeAudioElement = null;
  }

  activeUtterance = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore browser speech cancel errors
    }
  }

  if (currentSpeechListener) {
    currentSpeechListener("idle");
    currentSpeechListener = null;
  }
}

function getVoicesList(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const live = window.speechSynthesis.getVoices();
  if (live.length > 0) cachedVoices = live;
  return cachedVoices;
}

function findBestBrowserVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = getVoicesList();
  if (!voices.length) return null;

  const target = normalizeSpeechLang(lang).toLowerCase();
  const prefix = target.split("-")[0];

  const exactLocale = voices.filter(
    (v) => v.lang.replace(/_/g, "-").toLowerCase() === target
  );
  const pool =
    exactLocale.length > 0
      ? exactLocale
      : voices.filter((v) => {
          const vLang = v.lang.replace(/_/g, "-").toLowerCase();
          return vLang.startsWith(`${prefix}-`) || vLang === prefix;
        });

  if (!pool.length) return null;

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
    "hi-in": ["swara", "lekha", "kalpana", "heera", "google हिन्दी", "hindi", "female"],
    "es-es": ["elvira", "mónica", "monica", "luciana", "female"],
    "fr-fr": ["denise", "amélie", "amelie", "audrey", "female"],
  };
  const avoidNames = [
    "eddy",
    "reed",
    "rocko",
    "grandma",
    "grandpa",
    "albert",
    "fred",
    "daniel",
  ];

  const preferred = preferredNamesByLang[target] || [];
  const scored = [...pool].sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();

    const aAvoid = avoidNames.some((w) => aName.includes(w)) ? -50 : 0;
    const bAvoid = avoidNames.some((w) => bName.includes(w)) ? -50 : 0;

    const aPrefIdx = preferred.findIndex((p) => aName.includes(p));
    const bPrefIdx = preferred.findIndex((p) => bName.includes(p));

    const aLocal = a.localService ? 15 : 0;
    const bLocal = b.localService ? 15 : 0;

    const aScore = aAvoid + aLocal + (aPrefIdx >= 0 ? 100 - aPrefIdx * 5 : 0);
    const bScore = bAvoid + bLocal + (bPrefIdx >= 0 ? 100 - bPrefIdx * 5 : 0);
    return bScore - aScore;
  });

  return scored[0] || null;
}

export function getBestBrowserVoiceName(lang = "en-GB"): string | null {
  const v = findBestBrowserVoice(lang);
  return v ? `${v.name} (${v.lang})` : null;
}

export interface SpeakResult {
  started: boolean;
  reason?:
    | "muted"
    | "unsupported"
    | "empty"
    | "cancelled"
    | "autoplay_blocked"
    | "no_voice_for_lang";
  voiceMatched?: boolean;
  voiceName?: string;
  engine?: "local_os" | "browser";
  installInstructions?: string;
}

function speakWithBrowserSync(
  text: string,
  lang: string,
  speed: SpeechSpeed,
  requestSeq: number,
  isAuto: boolean,
  onStateChange?: (state: "idle" | "loading" | "playing") => void,
  onAutoplayBlocked?: () => void,
  onFinishCallback?: () => void,
  onFallbackNeeded?: () => void
): SpeakResult {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onStateChange?.("idle");
    return { started: false, reason: "unsupported" };
  }
  if (requestSeq !== speechRequestSeq) {
    return { started: false, reason: "cancelled" };
  }

  try {
    const voicesLoaded = getVoicesList();
    const chosenVoice = findBestBrowserVoice(lang);
    // Never silently read Hindi/Spanish/French using an English voice
    if (voicesLoaded.length > 0 && lang !== "en-GB" && !chosenVoice) {
      onStateChange?.("idle");
      return {
        started: false,
        reason: "no_voice_for_lang",
        voiceMatched: false,
        engine: "browser",
      };
    }

    const synth = window.speechSynthesis;
    const wasBusy = synth.speaking || synth.pending;

    const issueSpeak = () => {
      if (requestSeq !== speechRequestSeq) return;

      if (synth.paused) {
        synth.resume();
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = chosenVoice?.lang || lang;
      utterance.rate = speed === "slow" ? 0.72 : 0.94;
      utterance.pitch = 1.02;

      if (chosenVoice) {
        utterance.voice = chosenVoice;
      }

      // Hold strong reference so Chromium doesn't GC the utterance mid-playback
      activeUtterance = utterance;
      currentSpeechListener = onStateChange || null;

      let didStart = false;
      utterance.onstart = () => {
        didStart = true;
        if (requestSeq === speechRequestSeq) {
          onStateChange?.("playing");
        }
      };
      utterance.onend = () => {
        if (activeUtterance === utterance) activeUtterance = null;
        onStateChange?.("idle");
        if (currentSpeechListener === onStateChange) {
          currentSpeechListener = null;
        }
        onFinishCallback?.();
      };
      utterance.onerror = (ev) => {
        if (activeUtterance === utterance) activeUtterance = null;
        if (currentSpeechListener === onStateChange) {
          currentSpeechListener = null;
        }
        if (
          isAuto &&
          (ev.error === "not-allowed" || ev.error === "audio-busy")
        ) {
          onStateChange?.("idle");
          onAutoplayBlocked?.();
          onFinishCallback?.();
          return;
        }
        if (
          onFallbackNeeded &&
          ev.error !== "interrupted" &&
          ev.error !== "canceled" &&
          requestSeq === speechRequestSeq
        ) {
          onFallbackNeeded();
          onFinishCallback?.();
          return;
        }
        onStateChange?.("idle");
        onFinishCallback?.();
      };

      onStateChange?.("playing");
      synth.speak(utterance);

      // Verify autoplay actually started; if Chrome blocked auto-speech, inform UI honestly
      if (isAuto) {
        setTimeout(() => {
          if (requestSeq !== speechRequestSeq) return;
          if (!didStart && !synth.speaking && !synth.pending) {
            if (activeUtterance === utterance) activeUtterance = null;
            onStateChange?.("idle");
            onAutoplayBlocked?.();
          }
        }, 350);
      }
    };

    if (wasBusy) {
      // Brief pause after cancel avoids macOS Chromium swallowing the new utterance
      synth.cancel();
      pendingSpeechTimer = setTimeout(issueSpeak, 65);
    } else {
      // Run immediately synchronously inside user click to preserve gesture activation!
      issueSpeak();
    }

    return {
      started: true,
      voiceMatched: !!chosenVoice,
      voiceName: chosenVoice?.name,
      engine: "browser",
    };
  } catch {
    onStateChange?.("idle");
    return { started: false, reason: "unsupported" };
  }
}

function playBlobUrl(
  blobUrl: string,
  lang: string,
  requestSeq: number,
  isAuto: boolean,
  onStateChange?: (state: "idle" | "loading" | "playing") => void,
  onAutoplayBlocked?: () => void,
  waitForEnd = false
): Promise<SpeakResult> {
  return new Promise((resolve) => {
    if (requestSeq !== speechRequestSeq) {
      resolve({ started: false, reason: "cancelled" });
      return;
    }

    const audio = new Audio(blobUrl);
    activeAudioElement = audio;
    currentSpeechListener = onStateChange || null;
    let resolved = false;

    const finalizePlay = (res: SpeakResult) => {
      if (!resolved) {
        resolved = true;
        resolve(res);
      }
    };

    audio.onended = () => {
      if (activeAudioElement === audio) activeAudioElement = null;
      onStateChange?.("idle");
      if (currentSpeechListener === onStateChange) currentSpeechListener = null;
      if (waitForEnd) {
        finalizePlay({
          started: true,
          voiceMatched: true,
          voiceName: cloudVoicesByLang[lang] || cloudEnglishVoiceName,
          engine: "local_os",
        });
      }
    };
    audio.onerror = () => {
      if (activeAudioElement === audio) activeAudioElement = null;
      onStateChange?.("idle");
      if (currentSpeechListener === onStateChange) currentSpeechListener = null;
      finalizePlay({ started: false, reason: "unsupported" });
    };

    onStateChange?.("playing");
    audio
      .play()
      .then(() => {
        if (!waitForEnd) {
          finalizePlay({
            started: true,
            voiceMatched: true,
            voiceName: cloudVoicesByLang[lang] || cloudEnglishVoiceName,
            engine: "local_os",
          });
        }
      })
      .catch((err) => {
        if (activeAudioElement === audio) activeAudioElement = null;
        onStateChange?.("idle");
        const isBlocked =
          isAuto ||
          (err instanceof DOMException && err.name === "NotAllowedError");
        if (isBlocked) {
          onAutoplayBlocked?.();
          finalizePlay({ started: false, reason: "autoplay_blocked" });
        } else {
          finalizePlay({ started: false, reason: "unsupported" });
        }
      });
  });
}

async function speakViaFreeBackend(
  cleanText: string,
  normLang: string,
  speed: SpeechSpeed,
  mySeq: number,
  isAuto: boolean,
  waitForEnd: boolean,
  onStateChange?: (state: "idle" | "loading" | "playing") => void,
  onAutoplayBlocked?: () => void
): Promise<SpeakResult> {
  const cacheKey = `${normLang}:${speed}:${cleanText}`;
  const cachedBlobUrl = clientAudioCache.get(cacheKey);
  if (cachedBlobUrl) {
    return playBlobUrl(
      cachedBlobUrl,
      normLang,
      mySeq,
      isAuto,
      onStateChange,
      onAutoplayBlocked,
      waitForEnd
    );
  }

  let installInstructions =
    normLang === "hi-IN"
      ? backendInstallInstructions || DEFAULT_HINDI_INSTALL_INSTRUCTIONS
      : undefined;

  if (cloudTtsConfigured !== false) {
    try {
      onStateChange?.("loading");
      const resp = await fetch(`${API_BASE_URL}/api/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, lang: normLang, speed }),
      });

      if (mySeq !== speechRequestSeq) {
        onStateChange?.("idle");
        return { started: false, reason: "cancelled" };
      }

      if (resp.ok) {
        cloudTtsConfigured = true;
        const voiceHeader = resp.headers.get("x-tts-voice");
        if (voiceHeader) {
          cloudVoicesByLang[normLang] = voiceHeader;
        }
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        clientAudioCache.set(cacheKey, blobUrl);
        return playBlobUrl(
          blobUrl,
          normLang,
          mySeq,
          isAuto,
          onStateChange,
          onAutoplayBlocked,
          waitForEnd
        );
      }

      if (resp.status === 503) {
        try {
          const errJson = await resp.json();
          if (errJson?.detail?.install_instructions) {
            installInstructions = errJson.detail.install_instructions;
            backendInstallInstructions = installInstructions ?? null;
          }
        } catch {
          // Ignore parse errors
        }
      }
    } catch {
      // Backend unreachable
    }
  }

  onStateChange?.("idle");
  return {
    started: false,
    reason: normLang === "en-GB" ? "unsupported" : "no_voice_for_lang",
    voiceMatched: false,
    installInstructions,
  };
}

function shouldTryBrowserVoiceFirst(normLang: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  const browserVoice = findBestBrowserVoice(normLang);
  if (normLang === "en-GB") {
    return browserVoice !== null || cloudTtsConfigured === false;
  }
  // On macOS Chrome, SpeechSynthesis often silently drops non-English voices like Lekha.
  // When our free local macOS voice backend is available, use it for reliable audible hi-IN WAV playback.
  if (cloudTtsConfigured !== false) {
    return false;
  }
  return browserVoice !== null;
}

async function speakSingleSegment(
  cleanText: string,
  normLang: string,
  speed: SpeechSpeed,
  mySeq: number,
  isAuto: boolean,
  waitForEnd: boolean,
  onStateChange?: (state: "idle" | "loading" | "playing") => void,
  onAutoplayBlocked?: () => void
): Promise<SpeakResult> {
  const cacheKey = `${normLang}:${speed}:${cleanText}`;
  const cachedBlobUrl = clientAudioCache.get(cacheKey);
  if (cachedBlobUrl) {
    return playBlobUrl(
      cachedBlobUrl,
      normLang,
      mySeq,
      isAuto,
      onStateChange,
      onAutoplayBlocked,
      waitForEnd
    );
  }

  // 1. Check browser SpeechSynthesis voices first when reliable for this locale
  if (shouldTryBrowserVoiceFirst(normLang)) {
    if (!waitForEnd) {
      const syncRes = speakWithBrowserSync(
        cleanText,
        normLang,
        speed,
        mySeq,
        isAuto,
        onStateChange,
        onAutoplayBlocked,
        undefined,
        () => {
          void speakViaFreeBackend(
            cleanText,
            normLang,
            speed,
            mySeq,
            false,
            false,
            onStateChange,
            onAutoplayBlocked
          );
        }
      );
      if (syncRes.started) return syncRes;
    } else {
      const waitedRes = await new Promise<SpeakResult>((resolve) => {
        let settled = false;
        let fellBack = false;
        const syncRes = speakWithBrowserSync(
          cleanText,
          normLang,
          speed,
          mySeq,
          isAuto,
          onStateChange,
          onAutoplayBlocked,
          () => {
            if (!fellBack && !settled) {
              settled = true;
              resolve(syncRes);
            }
          },
          () => {
            fellBack = true;
            speakViaFreeBackend(
              cleanText,
              normLang,
              speed,
              mySeq,
              false,
              true,
              onStateChange,
              onAutoplayBlocked
            ).then((fbRes) => {
              if (!settled) {
                settled = true;
                resolve(fbRes);
              }
            });
          }
        );
        if (!syncRes.started && !settled) {
          settled = true;
          resolve(syncRes);
        }
      });
      if (waitedRes.started) return waitedRes;
    }
  }

  if (mySeq !== speechRequestSeq) {
    onStateChange?.("idle");
    return { started: false, reason: "cancelled" };
  }

  // 2. If browser lacks Hindi (or selected locale) voice, fall back to free local macOS voice via backend
  return speakViaFreeBackend(
    cleanText,
    normLang,
    speed,
    mySeq,
    isAuto,
    waitForEnd,
    onStateChange,
    onAutoplayBlocked
  );
}

export function speakText(
  text: string,
  options: {
    lang: string;
    speed?: SpeechSpeed;
    spokenAudioEnabled?: boolean;
    isAuto?: boolean;
    mixedTargetLang?: string;
    onStateChange?: (state: "idle" | "loading" | "playing") => void;
    onAutoplayBlocked?: () => void;
  }
): Promise<SpeakResult> | SpeakResult {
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
  const speed = options.speed || settings.speechSpeed;
  const isAuto = Boolean(options.isAuto);

  // If mixed-script prose (e.g. English tip/explanation containing Devanagari words),
  // speak each segment in its exact native voice sequentially.
  if (
    options.mixedTargetLang ||
    (/[\u0900-\u097F]/.test(cleanText) && /[A-Za-z]/.test(cleanText))
  ) {
    const segments = splitMixedTextSegments(cleanText, options.lang);
    if (segments.length > 1) {
      return (async () => {
        let lastResult: SpeakResult = { started: false, reason: "empty" };
        for (let idx = 0; idx < segments.length; idx++) {
          if (mySeq !== speechRequestSeq) {
            options.onStateChange?.("idle");
            return { started: false, reason: "cancelled" as const };
          }
          const seg = segments[idx];
          const isLast = idx === segments.length - 1;
          lastResult = await speakSingleSegment(
            seg.text,
            seg.lang,
            speed,
            mySeq,
            isAuto && idx === 0,
            !isLast,
            (st) => {
              if (mySeq !== speechRequestSeq) return;
              if (st === "idle" && !isLast) return;
              options.onStateChange?.(st);
            },
            options.onAutoplayBlocked
          );
          if (!lastResult.started && lastResult.reason !== "no_voice_for_lang") {
            break;
          }
        }
        return lastResult;
      })();
    }
  }

  // Never read Devanagari Hindi characters with an English voice
  const normLang = /[\u0900-\u097F]/.test(cleanText)
    ? "hi-IN"
    : normalizeSpeechLang(options.lang);
  const cacheKey = `${normLang}:${speed}:${cleanText}`;

  // 1. Instant client audio replay if already cached
  const cachedBlobUrl = clientAudioCache.get(cacheKey);
  if (cachedBlobUrl) {
    return playBlobUrl(
      cachedBlobUrl,
      normLang,
      mySeq,
      isAuto,
      options.onStateChange,
      options.onAutoplayBlocked
    );
  }

  // 2. Check browser SpeechSynthesis voices first!
  // If browser supports this locale reliably, run immediately inside click gesture.
  if (shouldTryBrowserVoiceFirst(normLang)) {
    const syncRes = speakWithBrowserSync(
      cleanText,
      normLang,
      speed,
      mySeq,
      isAuto,
      options.onStateChange,
      options.onAutoplayBlocked,
      undefined,
      () => {
        void speakViaFreeBackend(
          cleanText,
          normLang,
          speed,
          mySeq,
          false,
          false,
          options.onStateChange,
          options.onAutoplayBlocked
        );
      }
    );
    if (syncRes.started) {
      return syncRes;
    }
  }

  // 3. Browser has no genuine voice for this language (e.g. hi-IN missing in Chrome):
  // use free local macOS voice (Lekha hi-IN) through the backend without ever falling back to English!
  return speakViaFreeBackend(
    cleanText,
    normLang,
    speed,
    mySeq,
    isAuto,
    false,
    options.onStateChange,
    options.onAutoplayBlocked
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
