"use client";

import { useState, useSyncExternalStore } from "react";
import {
  DEFAULT_HINDI_INSTALL_INSTRUCTIONS,
  getStoredSoundSettings,
  SpeechSpeed,
  speakText,
} from "@/lib/audioManager";

interface SpeakerButtonProps {
  text: string;
  lang: string;
  mixedTargetLang?: string;
  spokenAudioEnabled?: boolean;
  speechSpeed?: SpeechSpeed;
  size?: "sm" | "md";
  label?: string;
  className?: string;
}

function emptySubscribe() {
  return () => {};
}

export function SpeakerButton({
  text,
  lang,
  mixedTargetLang,
  spokenAudioEnabled,
  speechSpeed,
  size = "md",
  label,
  className = "",
}: SpeakerButtonProps) {
  const [playState, setPlayState] = useState<"idle" | "loading" | "playing">(
    "idle"
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const enabled =
    spokenAudioEnabled !== undefined
      ? spokenAudioEnabled
      : mounted
      ? getStoredSoundSettings().spokenAudio
      : true;

  function handleSpeak(e: React.MouseEvent) {
    e.stopPropagation();
    const currentlyAllowed =
      spokenAudioEnabled !== undefined
        ? spokenAudioEnabled
        : getStoredSoundSettings().spokenAudio;

    if (!currentlyAllowed) {
      setStatusMessage("Spoken audio is OFF in Settings");
      setTimeout(() => setStatusMessage(null), 2000);
      return;
    }

    const handleResult = (res: {
      started: boolean;
      reason?: string;
      installInstructions?: string;
    }) => {
      if (res.started) return;
      if (res.reason === "no_voice_for_lang") {
        setStatusMessage(
          res.installInstructions || DEFAULT_HINDI_INSTALL_INSTRUCTIONS
        );
        setTimeout(() => setStatusMessage(null), 5500);
      } else if (res.reason === "unsupported") {
        setStatusMessage("Audio playback unavailable in this browser.");
        setTimeout(() => setStatusMessage(null), 2800);
      }
    };

    // Call speakText synchronously without awaiting before speechSynthesis.speak()
    const maybePromise = speakText(text, {
      lang,
      speed: speechSpeed,
      spokenAudioEnabled: currentlyAllowed,
      mixedTargetLang,
      onStateChange: setPlayState,
    });

    if (maybePromise instanceof Promise) {
      maybePromise.then(handleResult);
    } else {
      handleResult(maybePromise);
    }
  }

  const sizeClasses =
    size === "sm"
      ? "h-9 w-9 rounded-xl text-sm"
      : "h-11 w-11 rounded-2xl text-lg";

  return (
    <div className={`relative inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={handleSpeak}
        aria-label={
          enabled ? `Listen to "${text}"` : "Spoken audio is turned off"
        }
        title={
          enabled
            ? `Listen (${lang})`
            : "Spoken audio is disabled in Sound Settings"
        }
        className={`flex shrink-0 items-center justify-center border-2 transition active:scale-95 ${sizeClasses} ${
          !enabled
            ? "cursor-not-allowed border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-muted)] opacity-70"
            : playState === "playing"
            ? "scale-105 border-[#1CB0F6] bg-[#1CB0F6] text-white shadow-sm"
            : playState === "loading"
            ? "animate-pulse border-[#84D8FF] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
            : "border-[#84D8FF] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] hover:scale-105"
        }`}
      >
        {!enabled
          ? "🔇"
          : playState === "loading"
          ? "⏳"
          : playState === "playing"
          ? "🔊"
          : "🔈"}
      </button>

      {label && (
        <span className="text-xs font-extrabold text-[var(--text-secondary)]">
          {label}
        </span>
      )}

      {statusMessage && (
        <span className="animate-pop-in absolute left-0 top-12 z-30 w-max max-w-xs rounded-xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-1.5 text-[11px] font-extrabold leading-snug text-[var(--text-secondary)] shadow-md">
          {statusMessage}
        </span>
      )}
    </div>
  );
}
