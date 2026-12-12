"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { HeartsModal } from "@/components/HeartsModal";
import { LearningPath } from "@/components/LearningPath";
import { OwlMascot } from "@/components/OwlMascot";
import {
  claimUnitChest,
  getLearningPath,
  getUserProfile,
  switchActiveCourse,
} from "@/lib/api";
import {
  Course,
  LearningPathResponse,
  UserProfile,
} from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const [pathData, setPathData] = useState<LearningPathResponse | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingCourse, setSwitchingCourse] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedSkillId, setSelectedSkillId] = useState<number | null>(null);
  const [openGuidebookUnitId, setOpenGuidebookUnitId] = useState<number | null>(
    null
  );
  const [heartsModalOpen, setHeartsModalOpen] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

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

  async function handleClaimChest(unitId: number) {
    try {
      const res = await claimUnitChest(unitId);
      if (profile) {
        setProfile({
          ...profile,
          stats: {
            ...profile.stats,
            gems: res.total_gems,
            claimed_chest_unit_ids: res.claimed_chest_unit_ids,
          },
        });
      }
      showToast(res.message);
    } catch {
      showToast("Could not open chest right now.");
    }
  }

  const activeSkillId =
    pathData?.units
      .flatMap((u) => u.skills)
      .find((s) => s.is_unlocked && !s.is_completed)?.id ?? null;

  const animationsEnabled = profile?.stats.animations_enabled ?? true;

  return (
    <AppShell
      profile={profile}
      onProfileUpdate={setProfile}
      onCourseSwitched={(courseId) => {
        setSwitchingCourse(true);
        refreshPath(courseId).finally(() => setSwitchingCourse(false));
      }}
    >
      {toast && (
        <div className="fixed bottom-20 right-4 z-50 animate-pop-in rounded-2xl border-2 border-[#E5A400] bg-[#FFC800] px-5 py-3 text-sm font-black text-[#3C3C3C] shadow-lg lg:bottom-6">
          🧰 {toast}
        </div>
      )}

      <div className="mx-auto max-w-[620px]">
        {/* Course Selector Strip */}
        {profile && profile.courses_progress.length > 0 && (
          <div className="mb-6 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-xs font-black uppercase tracking-wider text-[var(--text-secondary)]">
                My Courses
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
                        ? "border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                        : "border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="text-2xl">{course.flag_emoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black">
                        {course.title}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border-color)]">
                          <div
                            className="h-full rounded-full bg-[#58CC02]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-extrabold text-[var(--text-secondary)]">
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

        {/* Loading State */}
        {(loading || switchingCourse) && (
          <div className="space-y-6">
            <div className="h-24 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
            <div className="flex flex-col items-center gap-8 py-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 w-20 animate-pulse rounded-full bg-[var(--bg-subtle)]"
                />
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && !switchingCourse && error && (
          <div className="rounded-3xl border-2 border-[#FF4B4B] bg-[#FFDFE0] p-6 text-center text-[#3C3C3C]">
            <OwlMascot mood="sad" size={68} className="mx-auto" />
            <h2 className="mt-3 text-lg font-extrabold text-[#EA2B2B]">
              Unable to connect to backend
            </h2>
            <p className="mt-1 text-sm font-semibold text-[#555555]">{error}</p>
            <button
              type="button"
              onClick={loadDashboard}
              className="mt-4 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-6 py-2.5 text-sm font-extrabold uppercase text-white"
            >
              Retry
            </button>
          </div>
        )}

        {/* Learning Path */}
        {!loading && !switchingCourse && !error && pathData && (
          <LearningPath
            units={pathData.units}
            courseTitle={pathData.course.title}
            courseLangCode={pathData.course.language_code}
            activeSkillId={activeSkillId}
            selectedSkillId={selectedSkillId}
            openGuidebookUnitId={openGuidebookUnitId}
            claimedChestUnitIds={profile?.stats.claimed_chest_unit_ids ?? []}
            animationsEnabled={animationsEnabled}
            spokenAudioEnabled={profile?.stats.spoken_audio}
            speechSpeed={profile?.stats.speech_speed}
            onSelectSkill={setSelectedSkillId}
            onToggleGuidebook={(unitId) =>
              setOpenGuidebookUnitId(
                openGuidebookUnitId === unitId ? null : unitId
              )
            }
            onStartLesson={handleStartLesson}
            onClaimChest={handleClaimChest}
          />
        )}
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
