"use client";

import { SkillPath } from "@/lib/types";
import { SpeakerButton } from "./SpeakerButton";

interface LessonNodeProps {
  skill: SkillPath;
  indexInUnit: number;
  offsetPx: number;
  unitColor: string;
  darkerColor: string;
  courseTitle: string;
  isCurrentActive: boolean;
  isSelected: boolean;
  animationsEnabled: boolean;
  spokenAudioEnabled?: boolean;
  speechSpeed?: "normal" | "slow";
  onToggleSelect: () => void;
  onStartLesson: (lessonId: number | null) => void;
}

function getNodeSymbol(skill: SkillPath, indexInUnit: number): string {
  if (!skill.is_unlocked) {
    if (indexInUnit === 2) return "🏋️";
    if (indexInUnit === 3) return "🏆";
    return "★";
  }
  if (skill.is_completed) return "✓";
  return "★";
}

export function LessonNode({
  skill,
  indexInUnit,
  offsetPx,
  unitColor,
  darkerColor,
  courseTitle,
  isCurrentActive,
  isSelected,
  animationsEnabled,
  spokenAudioEnabled,
  speechSpeed,
  onToggleSelect,
  onStartLesson,
}: LessonNodeProps) {
  const progressRatio =
    skill.total_lessons > 0
      ? skill.completed_lessons / skill.total_lessons
      : 0;

  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progressRatio);

  const nodeStyle = !skill.is_unlocked
    ? {
        backgroundColor: "var(--node-locked-bg)",
        borderBottomColor: "var(--node-locked-border)",
        color: "var(--node-locked-icon)",
      }
    : skill.is_completed
    ? {
        backgroundColor: "#FFC800",
        borderBottomColor: "#E5A400",
        color: "#FFFFFF",
      }
    : {
        backgroundColor: unitColor,
        borderBottomColor: darkerColor,
        color: "#FFFFFF",
      };

  const symbol = getNodeSymbol(skill, indexInUnit);

  return (
    <div className="flex w-full flex-col items-center">
      <div
        className="relative flex flex-col items-center transition-transform"
        style={{ transform: `translateX(${offsetPx}px)` }}
      >
        {/* Floating START speech bubble like screenshot */}
        {isCurrentActive && (
          <div
            className={`${
              animationsEnabled ? "animate-float-pulse" : ""
            } relative mb-2 rounded-xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-1 text-xs font-black uppercase tracking-wider text-[#58CC02] shadow-md`}
          >
            START
            <span className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-[var(--border-color)] bg-[var(--bg-card)]" />
          </div>
        )}

        {/* Circular Progress Ring + Tactile 3D Node */}
        <div className="relative flex h-24 w-24 items-center justify-center">
          <svg
            className="pointer-events-none absolute inset-0 -rotate-90"
            width="96"
            height="96"
            viewBox="0 0 96 96"
          >
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="var(--border-color)"
              strokeWidth="6"
            />
            {skill.is_unlocked && (
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke={skill.is_completed ? "#FFC800" : unitColor}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={
                  progressRatio > 0 ? strokeOffset : circumference * 0.72
                }
                className="transition-all duration-500"
              />
            )}
          </svg>

          <button
            type="button"
            onClick={onToggleSelect}
            aria-label={`${skill.title} skill`}
            style={nodeStyle}
            className="relative flex h-[70px] w-[70px] items-center justify-center rounded-full border-b-[6px] text-2xl font-black shadow-sm transition-transform hover:scale-105 active:translate-y-[3px] active:border-b-[2px]"
          >
            <span>{symbol}</span>

            {skill.is_completed && (
              <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--bg-page)] bg-[#58CC02] text-[11px] text-white shadow">
                👑
              </span>
            )}
          </button>
        </div>

        <p className="mt-1 text-center text-sm font-black text-[var(--text-primary)]">
          {skill.title}
        </p>
        <p className="text-[11px] font-bold text-[var(--text-secondary)]">
          {skill.is_unlocked
            ? `${skill.completed_lessons}/${skill.total_lessons} lessons`
            : "Locked"}
        </p>
      </div>

      {/* Popover Lesson Picker Card */}
      {isSelected && (
        <div
          className="animate-pop-in mt-4 w-full max-w-sm rounded-3xl border-2 bg-[var(--bg-card)] p-5 shadow-xl"
          style={{
            borderColor: skill.is_unlocked ? unitColor : "var(--border-color)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-[var(--text-primary)]">
                  {skill.icon} {skill.title}
                </h3>
                <SpeakerButton
                  text={`${skill.title}. ${skill.description || ""}`}
                  lang="en-GB"
                  spokenAudioEnabled={spokenAudioEnabled}
                  speechSpeed={speechSpeed}
                  size="sm"
                />
              </div>
              <p className="mt-0.5 text-xs font-bold text-[var(--text-secondary)]">
                {skill.description}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleSelect}
              className="rounded-lg px-2 py-1 text-xs font-extrabold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              ✕
            </button>
          </div>

          {!skill.is_unlocked ? (
            <div className="mt-4 rounded-2xl bg-[var(--bg-subtle)] p-3.5 text-center text-xs font-bold text-[var(--text-secondary)]">
              🔒 Finish earlier skills in{" "}
              <span className="text-[var(--text-primary)]">{courseTitle}</span>{" "}
              to unlock {skill.title}!
            </div>
          ) : (
            <>
              <div className="mt-4 space-y-2">
                {skill.lessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="flex items-center justify-between rounded-2xl border-2 border-[var(--border-color)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                          lesson.is_completed
                            ? "bg-[#58CC02]/20 text-[#58CC02]"
                            : "bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                        }`}
                      >
                        {lesson.is_completed ? "✓" : lesson.order_index}
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-[var(--text-primary)]">
                          {lesson.title}
                        </p>
                        <p className="text-[11px] font-bold text-[var(--text-secondary)]">
                          +{lesson.xp_reward} XP
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartLesson(lesson.id)}
                      className="rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-3.5 py-1.5 text-xs font-extrabold uppercase text-white transition active:translate-y-[2px] active:border-b-2"
                    >
                      {lesson.is_completed ? "Practice" : "Start"}
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onStartLesson(skill.next_lesson_id)}
                className="mt-4 w-full rounded-2xl border-2 border-b-4 py-3 text-sm font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2"
                style={{
                  backgroundColor: unitColor,
                  borderColor: darkerColor,
                }}
              >
                {skill.is_completed
                  ? `Practice ${skill.title}`
                  : `Start Lesson (+${
                      skill.lessons.find((l) => l.id === skill.next_lesson_id)
                        ?.xp_reward ?? 15
                    } XP)`}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
