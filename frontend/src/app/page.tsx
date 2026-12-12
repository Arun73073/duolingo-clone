"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { HeartsModal } from "@/components/HeartsModal";
import { OwlMascot } from "@/components/OwlMascot";
import { UnitIllustration } from "@/components/UnitIllustration";
import {
  getLearningPath,
  getUserProfile,
  switchActiveCourse,
} from "@/lib/api";
import {
  Course,
  LearningPathResponse,
  SkillPath,
  UserProfile,
} from "@/lib/types";

// Gentle winding path horizontal offsets (in px) like Duolingo's path
const PATH_OFFSETS = [0, 44, 62, 24, -32, -56, -28];

function getDarkerShade(hex: string): string {
  switch (hex.toUpperCase()) {
    case "#58CC02":
      return "#46A302";
    case "#CE82FF":
      return "#A55EEA";
    case "#1CB0F6":
      return "#1899D6";
    case "#FF9600":
      return "#CC7A00";
    case "#00CD9C":
      return "#00A37B";
    case "#2B70C9":
      return "#1F559C";
    default:
      return "#46A302";
  }
}

export default function HomePage() {
  const router = useRouter();
  const [pathData, setPathData] = useState<LearningPathResponse | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingCourse, setSwitchingCourse] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedSkillId, setSelectedSkillId] = useState<number | null>(null);
  const [openGuidebookUnitId, setOpenGuidebookUnitId] = useState<number | null>(
    null
  );
  const [heartsModalOpen, setHeartsModalOpen] = useState(false);

  async function refreshPath(courseId?: number) {
    const [learningPath, userProfile] = await Promise.all([
      getLearningPath(courseId),
      getUserProfile(),
    ]);
    setPathData(learningPath);
    setProfile(userProfile);

    const activeSkill = learningPath.units
      .flatMap((u) => u.skills)
      .find((s) => s.is_unlocked && !s.is_completed);
    setSelectedSkillId(activeSkill ? activeSkill.id : null);
  }

  function loadDashboard() {
    setLoading(true);
    setError(null);
    refreshPath()
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your learning path. Make sure the backend server is running."
        );
      })
      .finally(() => setLoading(false));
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

  async function handleCourseSwitch(course: Course) {
    if (pathData?.course.id === course.id || switchingCourse) return;
    setSwitchingCourse(true);
    setError(null);
    try {
      await switchActiveCourse(course.id);
      await refreshPath(course.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not switch language course."
      );
    } finally {
      setSwitchingCourse(false);
    }
  }

  function handleStartLesson(lessonId: number | null) {
    if (!lessonId) return;
    if (profile && profile.stats.hearts <= 0) {
      setHeartsModalOpen(true);
      return;
    }
    router.push(`/lesson/${lessonId}`);
  }

  const activeSkillId =
    pathData?.units
      .flatMap((u) => u.skills)
      .find((s) => s.is_unlocked && !s.is_completed)?.id ?? null;

  const animationsEnabled = profile?.stats.animations_enabled ?? true;
  let globalSkillIndex = 0;

  return (
    <AppShell
      profile={profile}
      onProfileUpdate={setProfile}
      onCourseSwitched={(courseId) => {
        setSwitchingCourse(true);
        refreshPath(courseId).finally(() => setSwitchingCourse(false));
      }}
    >
      <div className="mx-auto max-w-2xl">
        {/* Course Selector Strip */}
        {profile && profile.courses_progress.length > 0 && (
          <div className="mb-6 rounded-3xl border-2 border-[#E5E5E5] bg-[#FAFAFA] p-4 shadow-xs">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-xs font-black uppercase tracking-wider text-[#777777]">
                Choose Language Course
              </p>
              {pathData && (
                <span className="text-xs font-extrabold text-[#58CC02]">
                  {pathData.course.completed_lessons}/
                  {pathData.course.total_lessons} Lessons Done
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {profile.courses_progress.map((course) => {
                const isSelected = pathData?.course.id === course.id;
                const pct =
                  course.total_lessons > 0
                    ? Math.round(
                        (course.completed_lessons / course.total_lessons) * 100
                      )
                    : 0;

                return (
                  <button
                    key={course.id}
                    type="button"
                    disabled={switchingCourse}
                    onClick={() => handleCourseSwitch(course)}
                    className={`flex items-center gap-3 rounded-2xl border-2 border-b-4 px-3.5 py-2.5 text-left transition active:translate-y-[2px] active:border-b-2 ${
                      isSelected
                        ? "border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]"
                        : "border-[#E5E5E5] bg-white text-[#3C3C3C] hover:bg-[#F7F7F7]"
                    }`}
                  >
                    <span className="text-2xl">{course.flag_emoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black">
                        {course.title}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E5E5]">
                          <div
                            className="h-full rounded-full bg-[#58CC02]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-extrabold text-[#777777]">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Mobile Daily XP Banner */}
        {profile && (
          <div className="mb-6 rounded-2xl border-2 border-[#E5E5E5] bg-white p-4 xl:hidden">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-[#3C3C3C]">
                Daily Goal: ⚡ {profile.stats.today_xp} /{" "}
                {profile.stats.daily_xp_goal} XP
              </span>
              <span className="text-[#58CC02]">
                {profile.daily_quests.filter((q) => q.is_completed).length}/
                {profile.daily_quests.length} Quests
              </span>
            </div>
            <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[#E5E5E5]">
              <div
                className="h-full rounded-full bg-[#FFC800] transition-all duration-500"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (profile.stats.today_xp /
                        Math.max(1, profile.stats.daily_xp_goal)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Loading State */}
        {(loading || switchingCourse) && (
          <div className="space-y-6">
            <div className="h-28 animate-pulse rounded-3xl bg-[#F0F0F0]" />
            <div className="flex flex-col items-center gap-8 py-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 w-20 animate-pulse rounded-full bg-[#F0F0F0]"
                />
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && !switchingCourse && error && (
          <div className="rounded-3xl border-2 border-[#FF4B4B] bg-[#FFDFE0] p-6 text-center">
            <OwlMascot mood="sad" size={68} className="mx-auto" />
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

        {/* Units & Winding Skill Path */}
        {!loading &&
          !switchingCourse &&
          !error &&
          pathData?.units.map((unit) => {
            const darkerColor = getDarkerShade(unit.color);
            const guidebookOpen = openGuidebookUnitId === unit.id;

            return (
              <section key={unit.id} className="mb-12">
                {/* Unit Header Banner */}
                <div
                  className="rounded-3xl border-b-[5px] px-5 py-5 text-white shadow-sm"
                  style={{
                    backgroundColor: unit.color,
                    borderBottomColor: darkerColor,
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-xl bg-black/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-widest">
                          Unit {unit.order_index}
                        </span>
                        <span className="rounded-xl bg-white/20 px-2.5 py-0.5 text-[11px] font-black">
                          {unit.is_completed
                            ? "✓ Unit Complete"
                            : `${unit.completed_skills}/${unit.total_skills} Skills`}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-xl font-black sm:text-2xl">
                        {unit.title}
                      </h2>
                      <p className="mt-1 text-sm font-semibold opacity-95">
                        {unit.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenGuidebookUnitId(guidebookOpen ? null : unit.id)
                      }
                      className="shrink-0 rounded-2xl border-2 border-white/40 bg-black/10 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-black/20"
                    >
                      📖 {guidebookOpen ? "Hide Tips" : "Guidebook"}
                    </button>
                  </div>

                  {guidebookOpen && (
                    <div className="mt-4 rounded-2xl bg-white/95 p-4 text-sm text-[#3C3C3C] shadow-inner">
                      <p className="mb-2 text-xs font-black uppercase tracking-wider text-[#777777]">
                        Quick Grammar & Vocabulary Tips
                      </p>
                      <ul className="space-y-1.5">
                        {unit.skills.map((s) => (
                          <li key={s.id} className="text-xs font-bold">
                            <span style={{ color: darkerColor }}>
                              {s.icon} {s.title}:
                            </span>{" "}
                            {s.guidebook_tips || s.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Path Body with Decorative Unit Mascot & Winding Nodes */}
                <div className="relative mt-8 flex items-start justify-center gap-6">
                  <div className="flex flex-1 flex-col items-center gap-6">
                    {unit.skills.map((skill: SkillPath, idxInUnit: number) => {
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
                            {/* Floating START Bubble on Active Skill */}
                            {isCurrentActive && (
                              <div
                                className={`${
                                  animationsEnabled ? "animate-float-pulse" : ""
                                } mb-2 rounded-2xl border-2 border-[#E5E5E5] bg-white px-4 py-1 text-xs font-black uppercase tracking-wider text-[#58CC02] shadow-md`}
                              >
                                START
                              </div>
                            )}

                            {/* Progress Ring + Circular 3D Node Button */}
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
                                    stroke={
                                      skill.is_completed ? "#FFC800" : unit.color
                                    }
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
                                  setSelectedSkillId(
                                    isSelected ? null : skill.id
                                  )
                                }
                                aria-label={`${skill.title} skill`}
                                className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full border-b-[6px] text-3xl shadow-sm transition active:translate-y-[3px] active:border-b-[2px]"
                                style={{
                                  backgroundColor: nodeBg,
                                  borderBottomColor: nodeBorder,
                                }}
                              >
                                <span
                                  className={
                                    !skill.is_unlocked
                                      ? "opacity-50 grayscale"
                                      : ""
                                  }
                                >
                                  {skill.is_unlocked ? skill.icon : "🔒"}
                                </span>

                                {skill.is_completed && (
                                  <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#58CC02] text-xs font-black text-white shadow">
                                    👑
                                  </span>
                                )}
                              </button>
                            </div>

                            <p className="mt-1.5 text-center text-sm font-black text-[#3C3C3C]">
                              {skill.title}
                            </p>
                            <p className="text-xs font-bold text-[#777777]">
                              {skill.is_unlocked
                                ? `${skill.completed_lessons}/${skill.total_lessons} lessons`
                                : "Locked"}
                            </p>
                          </div>

                          {/* Subtle connecting path dots between skills */}
                          {idxInUnit < unit.skills.length - 1 && !isSelected && (
                            <div
                              className="mt-3 flex flex-col gap-1.5 opacity-35"
                              aria-hidden="true"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#AFAFAF]" />
                              <span className="h-1.5 w-1.5 rounded-full bg-[#AFAFAF]" />
                            </div>
                          )}

                          {/* Popover Card for Selected Skill */}
                          {isSelected && (
                            <div
                              className="animate-pop-in mt-4 w-full max-w-sm rounded-3xl border-2 bg-white p-5 shadow-xl"
                              style={{
                                borderColor: skill.is_unlocked
                                  ? unit.color
                                  : "#CECECE",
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
                                <div className="mt-4 rounded-2xl bg-[#F7F7F7] p-3.5 text-center text-xs font-bold text-[#777777]">
                                  🔒 Finish earlier skills in{" "}
                                  <span className="text-[#3C3C3C]">
                                    {pathData.course.title}
                                  </span>{" "}
                                  to unlock {skill.title}!
                                </div>
                              ) : (
                                <>
                                  <div className="mt-4 space-y-2">
                                    {skill.lessons.map((lesson) => (
                                      <div
                                        key={lesson.id}
                                        className="flex items-center justify-between rounded-2xl border-2 border-[#E5E5E5] px-3.5 py-2.5"
                                      >
                                        <div className="flex items-center gap-2.5">
                                          <span
                                            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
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
                                          onClick={() =>
                                            handleStartLesson(lesson.id)
                                          }
                                          className="rounded-xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-3.5 py-1.5 text-xs font-extrabold uppercase text-white transition active:translate-y-[2px] active:border-b-2"
                                        >
                                          {lesson.is_completed
                                            ? "Practice"
                                            : "Start"}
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

                  {/* Decorative Unit Character on larger screens */}
                  <div className="sticky top-24 hidden sm:block">
                    <UnitIllustration
                      unitOrder={unit.order_index}
                      color={unit.color}
                    />
                  </div>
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
