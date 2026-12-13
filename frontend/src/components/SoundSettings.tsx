"use client";

import { useEffect, useState } from "react";
import { getTtsStatus, TtsStatusResponse } from "@/lib/api";
import {
  DEFAULT_HINDI_INSTALL_INSTRUCTIONS,
  getBestBrowserVoiceName,
  SpeechSpeed,
  playSfx,
} from "@/lib/audioManager";
import { SpeakerButton } from "./SpeakerButton";

interface SoundSettingsProps {
  soundEffects: boolean;
  spokenAudio: boolean;
  autoPronounce: boolean;
  speechSpeed: SpeechSpeed;
  onChangeSoundEffects: (val: boolean) => void;
  onChangeSpokenAudio: (val: boolean) => void;
  onChangeAutoPronounce: (val: boolean) => void;
  onChangeSpeechSpeed: (val: SpeechSpeed) => void;
}

export function SoundSettings({
  soundEffects,
  spokenAudio,
  autoPronounce,
  speechSpeed,
  onChangeSoundEffects,
  onChangeSpokenAudio,
  onChangeAutoPronounce,
  onChangeSpeechSpeed,
}: SoundSettingsProps) {
  const [ttsStatus, setTtsStatus] = useState<TtsStatusResponse | null>(null);

  useEffect(() => {
    getTtsStatus()
      .then(setTtsStatus)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      {/* Active Free Voice Status Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] p-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black uppercase tracking-wider text-[var(--text-secondary)]">
            Free Voice Engine (en-GB &amp; hi-IN)
          </p>
          <p className="mt-0.5 text-sm font-extrabold text-[var(--text-primary)]">
            {ttsStatus
              ? `${ttsStatus.provider_label} • EN: ${
                  getBestBrowserVoiceName("en-GB") || ttsStatus.english_voice
                }${
                  ttsStatus.hindi_voice || getBestBrowserVoiceName("hi-IN")
                    ? ` • HI: ${
                        getBestBrowserVoiceName("hi-IN") || ttsStatus.hindi_voice
                      }`
                    : ""
                }`
              : "Checking free browser & local OS voices..."}
          </p>
          {ttsStatus &&
            !ttsStatus.hindi_available &&
            !getBestBrowserVoiceName("hi-IN") && (
              <div className="mt-2 rounded-xl border border-[#FFC800] bg-[#FFC800]/15 p-2.5 text-[11px] font-bold text-[var(--text-primary)]">
                ⚠️{" "}
                {ttsStatus.install_instructions ||
                  DEFAULT_HINDI_INSTALL_INSTRUCTIONS}
              </div>
            )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SpeakerButton
            text="I would like a cup of tea."
            lang="en-GB"
            spokenAudioEnabled={spokenAudio}
            speechSpeed={speechSpeed}
            label="Test en-GB"
          />
          <SpeakerButton
            text="आप कैसे हैं?"
            lang="hi-IN"
            spokenAudioEnabled={spokenAudio}
            speechSpeed={speechSpeed}
            label="Test hi-IN"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-4">
        <div>
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            Sound Effects
          </p>
          <p className="text-xs font-bold text-[var(--text-secondary)]">
            Play short chimes on correct answers, mistakes, and level completions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              playSfx("correct", true);
            }}
            className="rounded-xl border-2 border-[var(--border-color)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            Test
          </button>
          <input
            type="checkbox"
            checked={soundEffects}
            onChange={(e) => onChangeSoundEffects(e.target.checked)}
            className="h-5 w-5 accent-[#58CC02]"
          />
        </div>
      </label>

      <label className="flex cursor-pointer items-center justify-between gap-4">
        <div>
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            Spoken Audio
          </p>
          <p className="text-xs font-bold text-[var(--text-secondary)]">
            Enable spoken pronunciation and speaker replay buttons
          </p>
        </div>
        <input
          type="checkbox"
          checked={spokenAudio}
          onChange={(e) => onChangeSpokenAudio(e.target.checked)}
          className="h-5 w-5 accent-[#58CC02]"
        />
      </label>

      <label
        className={`flex items-center justify-between gap-4 ${
          spokenAudio ? "cursor-pointer" : "cursor-not-allowed opacity-50"
        }`}
      >
        <div>
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            Automatic Pronunciation
          </p>
          <p className="text-xs font-bold text-[var(--text-secondary)]">
            Automatically read each new exercise aloud when it appears
          </p>
        </div>
        <input
          type="checkbox"
          disabled={!spokenAudio}
          checked={autoPronounce}
          onChange={(e) => onChangeAutoPronounce(e.target.checked)}
          className="h-5 w-5 accent-[#58CC02]"
        />
      </label>

      <div className="pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-[var(--text-primary)]">
              Speech Speed
            </p>
            <p className="text-xs font-bold text-[var(--text-secondary)]">
              Choose normal tutor pace or slower pronunciation for learners
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(["normal", "slow"] as const).map((speed) => {
              const active = speechSpeed === speed;
              return (
                <button
                  key={speed}
                  type="button"
                  onClick={() => onChangeSpeechSpeed(speed)}
                  className={`rounded-xl border-2 border-b-4 px-3.5 py-1.5 text-xs font-extrabold uppercase transition active:translate-y-[1px] ${
                    active
                      ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                      : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {speed === "normal" ? "Normal" : "🐢 Slow"}
                </button>
              );
            })}
            <SpeakerButton
              text="Where is the nearest railway station?"
              lang="en-GB"
              spokenAudioEnabled={spokenAudio}
              speechSpeed={speechSpeed}
              size="sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
