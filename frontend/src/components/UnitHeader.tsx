"use client";

import { UnitPath } from "@/lib/types";
import { SpeakerButton } from "./SpeakerButton";

interface UnitHeaderProps {
  unit: UnitPath;
  courseLangCode: string;
  darkerColor: string;
  guidebookOpen: boolean;
  onToggleGuidebook: () => void;
  spokenAudioEnabled?: boolean;
  speechSpeed?: "normal" | "slow";
}

function mapSpeechCode(code: string): string {
  if (code === "es") return "es-ES";
  if (code === "fr") return "fr-FR";
  if (code === "hi") return "hi-IN";
  return "en-GB";
}

export function UnitHeader({
  unit,
  courseLangCode,
  darkerColor,
  guidebookOpen,
  onToggleGuidebook,
  spokenAudioEnabled,
  speechSpeed,
}: UnitHeaderProps) {
  return (
    <div
      className="rounded-2xl border-b-[5px] px-5 py-4 text-white shadow-sm"
      style={{
        backgroundColor: unit.color,
        borderBottomColor: darkerColor,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase tracking-widest opacity-90">
              ← Section 1, Unit {unit.order_index}
            </span>
            <span className="rounded-xl bg-black/15 px-2.5 py-0.5 text-[11px] font-black">
              {unit.is_completed
                ? "✓ Unit Complete"
                : `${unit.completed_skills}/${unit.total_skills} Skills`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <h2 className="mt-1 text-xl font-black sm:text-2xl">{unit.title}</h2>
            <SpeakerButton
              text={`${unit.title}. ${unit.description}`}
              lang="en-GB"
              spokenAudioEnabled={spokenAudioEnabled}
              speechSpeed={speechSpeed}
              size="sm"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleGuidebook}
          className="flex shrink-0 items-center gap-2 rounded-2xl border-2 border-white/35 bg-black/10 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:bg-black/20 active:translate-y-[1px]"
        >
          <span>📖</span>
          <span>{guidebookOpen ? "Hide Guidebook" : "Guidebook"}</span>
        </button>
      </div>

      {guidebookOpen && (
        <div className="animate-pop-in mt-4 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4 text-sm text-[var(--text-primary)] shadow-inner">
          <p className="mb-2.5 text-xs font-black uppercase tracking-wider text-[var(--text-secondary)]">
            Unit {unit.order_index} Key Phrases & Tips
          </p>
          <div className="space-y-2.5">
            {unit.skills.map((skill) => (
              <div
                key={skill.id}
                className="flex items-start justify-between gap-3 rounded-xl bg-[var(--bg-subtle)] p-2.5"
              >
                <p className="text-xs font-bold leading-relaxed">
                  <span style={{ color: darkerColor }}>
                    {skill.icon} {skill.title}:
                  </span>{" "}
                  {skill.guidebook_tips || skill.description}
                </p>
                <SpeakerButton
                  text={skill.guidebook_tips || `${skill.title}: ${skill.description || ""}`}
                  lang="en-GB"
                  mixedTargetLang={mapSpeechCode(courseLangCode)}
                  spokenAudioEnabled={spokenAudioEnabled}
                  speechSpeed={speechSpeed}
                  size="sm"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
