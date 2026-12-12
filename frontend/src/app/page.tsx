"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { HeartsModal } from "@/components/HeartsModal";
import { OwlMascot } from "@/components/OwlMascot";
import { getLearningPath, getUserProfile } from "@/lib/api";
import {
  LearningPathResponse,
  SkillPath,
  UserProfile,
} from "@/lib/types";

// Gentle winding path horizontal offsets (in px) like Duolingo's path
const PATH_OFFSETS = [0, 52, 72, 32, -36, -68, -42];

function getDarkerShade(hex: string): string {
  switch (hex.toUpperCase()) {
    case "#58CC02":
      return "#46A302";
    case "#CE82FF":
      return "#A55EEA";
    case "#00CD9C":
      return "#00A37B";
    default:
      return "#46A302";
  }
}

export default function HomePage() {
  const router = useRouter();
  const [pathData, setPathData] = useState<LearningPathResponse | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSkillId, setSelectedSkillId] = useState<number | null>(null);
  const [openGuidebookUnitId, setOpenGuidebookUnitId] = useState<number | null>(null);
  const [heartsModalOpen, setHeartsModalOpen] = useState(false);

  async function fetchDashboardData() {
    const [learningPath, userProfile] = await Promise.all([
      getLearningPath(),
      getUserProfile(),
    ]);
    setPathData(learningPath);
    setProfile(userProfile);

    // Automatically highlight the first unlocked & incomplete skill
    const activeSkill = learningPath.units
      .flatMap((u) => u.skills)
      .find((s) => s.is_unlocked && !s.is_completed);
    if (activeSkill) {
      setSelectedSkillId(activeSkill.id);
    }
  }

  function loadDashboard() {
    setLoading(true);
    setError(null);
    fetchDashboardData()
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your learning path. Make sure the backend server is running."
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }

  useEffect(() => {
    let active = true;
    Promise.all([getLearningPath(), getUserProfile()])
      .then(([learningPath, userProfile]) => {
        if (!active) return;
        setPathData(learningPath);
        setProfile(userProfile);
        const activeSkill = learningPath.units
          .flatMap((u) => u.skills)
          .find((s) => s.is_unlocked && !s.is_completed);
        if (activeSkill) {
          setSelectedSkillId(activeSkill.id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your learning path. Make sure the backend server is running."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleStartLesson(lessonId: number | null) {
    if (!lessonId) return;
    if (profile && profile.stats.hearts <= 0) {
      setHeartsModalOpen(true);
      return;
    }
    router.push(`/lesson/${lessonId}`);
  }

  // Find which single skill is the current active "START" target
  const activeSkillId =
    pathData?.units
      .flatMap((u) => u.skills)
      .find((s) => s.is_unlocked && !s.is_completed)?.id ?? null;

  let globalSkillIndex = 0;

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-xl">
        {/* Course Title Header */}
        {pathData && (
          <div className="mb-6 flex items-center justify-between rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-5 py-3.5">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{pathData.course.flag_emoji}</span>
              <div>
                <h1 className="text-lg font-black text-[#3C3C3C]">
                  {pathData.course.title} Course
                </h1>
                <p className="text-xs font-bold text-[#777777]">
                  From {pathData.course.from_language} • Interactive Path
                </p>
              </div>
            </div>
            {profile && (
              <span className="rounded-xl bg-[#D7FFB8] px-3 py-1.5 text-xs font-extrabold text-[#46A302]">
                {profile.completed_skills_count} /{" "}
                {pathData.units.reduce((sum, u) => sum + u.skills.length, 0)} Skills
              </span>
            )}
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="space-y-6">
            <div className="h-24 animate-pulse rounded-2xl bg-[#E5E5E5]" />
            <div className="flex flex-col items-center gap-8 py-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 w-20 animate-pulse rounded-full bg-[#E5E5E5]"
                />
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="rounded-3xl border-2 border-[#FF4B4B] bg-[#FFDFE0] p-6 text-center">
            <OwlMascot mood="sad" size={64} className="mx-auto" />
            <h2 className="mt-3 text-lg font-extrabold text-[#EA2B2B]">
              Unable to connect to backend
            </h2>
            <p className="mt-1 text-sm font-semibold text-[#777777]">{error}</p>
            <button
              type="button"
              onClick={loadDashboard}
              className="mt-4 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-6 py-2.5 text-sm font-extrabold uppercase text-white"
            >
              Retry
            </button>
          </div>
        )}

        {/* Units and Winding Skill Path */}
        {!loading &&
          !error &&
          pathData?.units.map((unit) => {
            const darkerColor = getDarkerShade(unit.color);
            const guidebookOpen = openGuidebookUnitId === unit.id;

            return (
              <section key={unit.id} className="mb-10">
                {/* Unit Banner */}
                <div
                  className="rounded-2xl border-b-4 px-5 py-4 text-white shadow-sm"
                  style={{
                    backgroundColor: unit.color,
                    borderBottomColor: darkerColor,
                  }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-widest opacity-90">
                        Unit {unit.order_index}
                      </p>
                      <h2 className="mt-0.5 text-xl font-black">{unit.title}</h2>
                      <p className="mt-1 text-sm font-semibold opacity-95">
                        {unit.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenGuidebookUnitId(guidebookOpen ? null : unit.id)
                      }
                      className="shrink-0 rounded-xl border-2 border-white/40 bg-black/10 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-black/20"
                    >
                      📖 {guidebookOpen ? "Hide Tips" : "Guidebook"}
                    </button>
                  </div>

                  {guidebookOpen && (
                    <div className="mt-3 rounded-xl bg-white/95 p-4 text-sm text-[#3C3C3C]">
                      <p className="mb-2 text-xs font-black uppercase tracking-wider text-[#777777]">
                        Quick Tips for {unit.title}
                      </p>
                      <ul className="space-y-1.5">
                        {unit.skills.map((s) => (
                          <li key={s.id} className="text-xs font-bold">
                            <span className="text-[#46A302]">{s.icon} {s.title}:</span>{" "}
                            {s.guidebook_tips || s.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Circular Skill Nodes */}
                <div className="mt-8 flex flex-col items-center gap-7">
                  {unit.skills.map((skill: SkillPath) => {
                    const offset =
                      PATH_OFFSETS[globalSkillIndex % PATH_OFFSETS.length];
                    globalSkillIndex += 1;

                    const isSelected = selectedSkillId === skill.id;
                    const isCurrentActive = skill.id === activeSkillId;
                    const progressRatio =
                      skill.total_lessons > 0
                        ? skill.completed_lessons / skill.total_lessons
                        : 0;
                    const radius = 42;
                    const circumference = 2 * Math.PI * radius;
                    const strokeOffset =
                      circumference * (1 - progressRatio);

                    const nodeBg = !skill.is_unlocked
                      ? "#E5E5E5"
                      : skill.is_completed
                      ? "#FFC800"
                      : unit.color;
                    const nodeBorder = !skill.is_unlocked
                      ? "#CECECE"
                      : skill.is_completed
                      ? "#E5A400"
                      : darkerColor;

                    return (
                      <div
                        key={skill.id}
                        className="flex w-full flex-col items-center"
                      >
                        <div
                          className="relative flex flex-col items-center transition-transform"
                          style={{ transform: `translateX(${offset}px)` }}
                        >
                          {/* Pulsing START bubble on active skill */}
                          {isCurrentActive && (
                            <div className="animate-float-pulse mb-2 rounded-xl border-2 border-[#E5E5E5] bg-white px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#58CC02] shadow-md">
                              START
                            </div>
                          )}

                          {/* Progress Ring + Circular Node Button */}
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
                                stroke="#E5E5E5"
                                strokeWidth="6"
                              />
                              {skill.is_unlocked && progressRatio > 0 && (
                                <circle
                                  cx="48"
                                  cy="48"
                                  r={radius}
                                  fill="none"
                                  stroke={skill.is_completed ? "#FFC800" : "#58CC02"}
                                  strokeWidth="6"
                                  strokeLinecap="round"
                                  strokeDasharray={circumference}
                                  strokeDashoffset={strokeOffset}
                                />
                              )}
                            </svg>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedSkillId(isSelected ? null : skill.id)
                              }
                              aria-label={`${skill.title} skill`}
                              className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full border-b-[6px] text-3xl transition active:translate-y-[3px] active:border-b-[2px]"
                              style={{
                                backgroundColor: nodeBg,
                                borderBottomColor: nodeBorder,
                              }}
                            >
                              <span
                                className={
                                  !skill.is_unlocked ? "opacity-50 grayscale" : ""
                                }
                              >
                                {skill.is_unlocked ? skill.icon : "🔒"}
                              </span>

                              {skill.is_completed && (
                                <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#58CC02] text-xs font-black text-white shadow">
                                  ✓
                                </span>
                              )}
                            </button>
                          </div>

                          <p className="mt-1.5 text-center text-sm font-extrabold text-[#3C3C3C]">
                            {skill.title}
                          </p>
                          <p className="text-xs font-bold text-[#777777]">
                            {skill.is_unlocked
                              ? `${skill.completed_lessons}/${skill.total_lessons} lessons`
                              : "Locked"}
                          </p>
                        </div>

                        {/* Popover Card for Selected Skill */}
                        {isSelected && (
                          <div
                            className="animate-pop-in mt-4 w-full max-w-sm rounded-2xl border-2 p-5 shadow-lg"
                            style={{
                              borderColor: skill.is_unlocked ? unit.color : "#CECECE",
                              backgroundColor: "#FFFFFF",
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="text-lg font-black text-[#3C3C3C]">
                                  {skill.icon} {skill.title}
                                </h3>
                                <p className="mt-0.5 text-xs font-bold text-[#777777]">
                                  {skill.description}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedSkillId(null)}
                                className="rounded-lg px-2 py-1 text-xs font-extrabold text-[#777777] hover:bg-[#F7F7F7]"
                              >
                                ✕
                              </button>
                            </div>

                            {!skill.is_unlocked ? (
                              <div className="mt-4 rounded-xl bg-[#F7F7F7] p-3 text-center text-xs font-bold text-[#777777]">
                                🔒 Finish the earlier skills in this path to unlock{" "}
                                <span className="text-[#3C3C3C]">{skill.title}</span>!
                              </div>
                            ) : (
                              <>
                                <div className="mt-4 space-y-2">
                                  {skill.lessons.map((lesson) => (
                                    <div
                                      key={lesson.id}
                                      className="flex items-center justify-between rounded-xl border-2 border-[#E5E5E5] px-3.5 py-2.5"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <span
                                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${
                                            lesson.is_completed
                                              ? "bg-[#D7FFB8] text-[#46A302]"
                                              : "bg-[#DDF4FF] text-[#1CB0F6]"
                                          }`}
                                        >
                                          {lesson.is_completed
                                            ? "✓"
                                            : lesson.order_index}
                                        </span>
                                        <div>
                                          <p className="text-sm font-extrabold text-[#3C3C3C]">
                                            {lesson.title}
                                          </p>
                                          <p className="text-[11px] font-bold text-[#777777]">
                                            +{lesson.xp_reward} XP
                                          </p>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => handleStartLesson(lesson.id)}
                                        className="rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-3.5 py-1.5 text-xs font-extrabold uppercase text-white transition active:translate-y-[2px] active:border-b-2"
                                      >
                                        {lesson.is_completed ? "Practice" : "Start"}
                                      </button>
                                    </div>
                                  ))}
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStartLesson(skill.next_lesson_id)
                                  }
                                  className="mt-4 w-full rounded-2xl border-2 border-b-4 py-3 text-sm font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2"
                                  style={{
                                    backgroundColor: unit.color,
                                    borderColor: darkerColor,
                                  }}
                                >
                                  {skill.is_completed
                                    ? `Practice ${skill.title}`
                                    : `Start Lesson (+${
                                        skill.lessons.find(
                                          (l) => l.id === skill.next_lesson_id
                                        )?.xp_reward ?? 15
                                      } XP)`}
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
      </div>

      {profile && (
        <HeartsModal
          isOpen={heartsModalOpen}
          hearts={profile.stats.hearts}
          maxHearts={profile.stats.max_hearts}
          gems={profile.stats.gems}
          onClose={() => setHeartsModalOpen(false)}
          onRefilled={(newHearts, newGems) => {
            setProfile({
              ...profile,
              stats: { ...profile.stats, hearts: newHearts, gems: newGems },
            });
          }}
        />
      )}
    </AppShell>
  );
}
