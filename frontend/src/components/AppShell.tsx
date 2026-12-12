"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { switchActiveCourse } from "@/lib/api";
import { UserProfile } from "@/lib/types";
import { HeartsModal } from "./HeartsModal";
import { OwlMascot } from "./OwlMascot";

interface AppShellProps {
  profile: UserProfile | null;
  onProfileUpdate?: (updated: UserProfile) => void;
  onCourseSwitched?: (courseId: number) => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Learn", icon: "🏠" },
  { href: "/leaderboard", label: "Leaderboard", icon: "🏆" },
  { href: "/profile", label: "Profile", icon: "👤" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

export function AppShell({
  profile,
  onProfileUpdate,
  onCourseSwitched,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [heartsModalOpen, setHeartsModalOpen] = useState(false);
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);
  const [switchingCourse, setSwitchingCourse] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stats = profile?.stats;
  const courses = profile?.courses_progress ?? [];
  const activeCourse =
    courses.find((c) => c.id === stats?.active_course_id) || courses[0] || null;

  const dailyGoalPct = stats
    ? Math.min(
        100,
        Math.round((stats.today_xp / Math.max(1, stats.daily_xp_goal)) * 100)
      )
    : 0;

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  function handleHeartsRefilled(
    newHearts: number,
    newGems: number,
    message: string
  ) {
    if (profile && onProfileUpdate) {
      onProfileUpdate({
        ...profile,
        stats: {
          ...profile.stats,
          hearts: newHearts,
          gems: newGems,
        },
      });
    }
    showToast(message);
  }

  async function handleSelectCourse(courseId: number) {
    setCourseMenuOpen(false);
    if (stats?.active_course_id === courseId || switchingCourse) return;
    setSwitchingCourse(true);
    try {
      const updated = await switchActiveCourse(courseId);
      onProfileUpdate?.(updated);
      onCourseSwitched?.(courseId);
      const chosen = updated.courses_progress.find((c) => c.id === courseId);
      if (chosen) {
        showToast(`Switched to ${chosen.flag_emoji} ${chosen.title}!`);
      }
    } catch {
      showToast("Could not switch course right now.");
    } finally {
      setSwitchingCourse(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#3C3C3C]">
      {toast && (
        <div className="fixed right-4 top-4 z-50 animate-pop-in rounded-2xl border-2 border-[#46A302] bg-[#58CC02] px-5 py-3 text-sm font-extrabold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Mobile / Tablet Top Stats Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-[#E5E5E5] bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <OwlMascot size={34} />
          <span className="text-xl font-black tracking-tight text-[#58CC02]">
            duolingo
          </span>
        </Link>

        {stats && (
          <div className="flex items-center gap-2.5 text-sm font-extrabold">
            {activeCourse && (
              <span
                title={`Course: ${activeCourse.title}`}
                className="rounded-xl border-2 border-[#E5E5E5] px-2 py-0.5 text-base"
              >
                {activeCourse.flag_emoji}
              </span>
            )}
            <span className="flex items-center gap-1 text-[#FF9600]">
              🔥 {stats.current_streak}
            </span>
            <span className="flex items-center gap-1 text-[#1CB0F6]">
              💎 {stats.gems}
            </span>
            <button
              type="button"
              onClick={() => setHeartsModalOpen(true)}
              className="flex items-center gap-1 rounded-xl px-1.5 py-0.5 text-[#FF4B4B] hover:bg-[#FFDFE0]"
            >
              ❤️ {stats.hearts}
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-[1260px]">
        {/* Left Navigation Sidebar (Desktop) */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r-2 border-[#E5E5E5] bg-white px-4 py-6 lg:flex">
          <Link href="/" className="mb-7 flex items-center gap-2.5 px-3">
            <OwlMascot size={42} />
            <span className="text-2xl font-black tracking-tight text-[#58CC02]">
              duolingo
            </span>
          </Link>

          <nav className="flex flex-1 flex-col gap-2">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3.5 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold uppercase tracking-wider transition ${
                    active
                      ? "border-[#84D8FF] bg-[#DDF4FF] text-[#1CB0F6]"
                      : "border-transparent text-[#777777] hover:bg-[#F7F7F7]"
                  }`}
                >
                  <span className="text-xl">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {activeCourse && (
            <div className="mb-3 rounded-2xl border-2 border-[#E5E5E5] bg-[#FAFAFA] p-3.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#AFAFAF]">
                Active Course
              </p>
              <div className="mt-1.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{activeCourse.flag_emoji}</span>
                  <div>
                    <p className="text-sm font-black text-[#3C3C3C]">
                      {activeCourse.title}
                    </p>
                    <p className="text-[11px] font-bold text-[#777777]">
                      {activeCourse.completed_skills}/{activeCourse.total_skills} skills
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {profile && (
            <Link
              href="/profile"
              className="rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] p-3.5 transition hover:border-[#CECECE]"
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black text-white shadow-sm"
                  style={{ backgroundColor: profile.avatar_color }}
                >
                  {profile.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#3C3C3C]">
                    {profile.display_name}
                  </p>
                  <p className="text-xs font-bold text-[#58CC02]">
                    ⚡ {profile.stats.xp} Total XP
                  </p>
                </div>
              </div>
            </Link>
          )}
        </aside>

        {/* Center Content */}
        <main className="min-w-0 flex-1 px-4 pb-24 pt-6 sm:px-8 lg:pb-12">
          {children}
        </main>

        {/* Right Gamification Rail (Desktop) */}
        <aside className="sticky top-0 hidden h-screen w-[340px] shrink-0 flex-col gap-4 overflow-y-auto py-6 pr-6 xl:flex">
          {stats ? (
            <>
              {/* Top Stats Bar with Interactive Course Switcher */}
              <div className="relative rounded-2xl border-2 border-[#E5E5E5] bg-white px-4 py-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setCourseMenuOpen((v) => !v)}
                    className="flex items-center gap-1.5 rounded-xl px-2 py-1 transition hover:bg-[#F7F7F7]"
                    title="Switch language course"
                  >
                    <span className="text-xl">
                      {activeCourse?.flag_emoji || "🇮🇳"}
                    </span>
                    <span className="text-xs font-black uppercase text-[#777777]">
                      {activeCourse?.language_code || "HI"} ▾
                    </span>
                  </button>

                  <div
                    className="flex items-center gap-1 font-extrabold text-[#FF9600]"
                    title="Current Streak"
                  >
                    <span>🔥</span>
                    <span>{stats.current_streak}</span>
                  </div>

                  <div
                    className="flex items-center gap-1 font-extrabold text-[#1CB0F6]"
                    title="Gems"
                  >
                    <span>💎</span>
                    <span>{stats.gems}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setHeartsModalOpen(true)}
                    className="flex items-center gap-1 rounded-xl px-2 py-1 font-extrabold text-[#FF4B4B] transition hover:bg-[#FFDFE0]"
                    title="Manage hearts"
                  >
                    <span>❤️</span>
                    <span>{stats.hearts}</span>
                  </button>
                </div>

                {courseMenuOpen && courses.length > 0 && (
                  <div className="animate-pop-in absolute left-0 right-0 top-14 z-40 rounded-2xl border-2 border-[#E5E5E5] bg-white p-2 shadow-xl">
                    <p className="px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#AFAFAF]">
                      My Courses
                    </p>
                    {courses.map((course) => {
                      const isCurrent = course.id === activeCourse?.id;
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => handleSelectCourse(course.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                            isCurrent
                              ? "bg-[#DDF4FF] text-[#1899D6]"
                              : "hover:bg-[#F7F7F7]"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 text-sm font-extrabold">
                            <span className="text-xl">{course.flag_emoji}</span>
                            <span>{course.title}</span>
                          </span>
                          <span className="text-xs font-bold text-[#777777]">
                            {course.completed_lessons}/{course.total_lessons}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Daily XP Goal Card */}
              <div className="rounded-2xl border-2 border-[#E5E5E5] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-[#3C3C3C]">
                    Daily XP Goal
                  </h3>
                  <span className="rounded-xl bg-[#FFF4D6] px-2.5 py-1 text-xs font-extrabold text-[#CC7A00]">
                    ⚡ {stats.today_xp} / {stats.daily_xp_goal} XP
                  </span>
                </div>

                <div className="mt-3 h-4 w-full overflow-hidden rounded-full bg-[#E5E5E5]">
                  <div
                    className="h-full rounded-full bg-[#FFC800] transition-all duration-500"
                    style={{ width: `${dailyGoalPct}%` }}
                  />
                </div>

                <p className="mt-2.5 text-xs font-bold text-[#777777]">
                  {stats.today_xp >= stats.daily_xp_goal
                    ? "🎉 Daily goal reached! Awesome focus!"
                    : `Earn ${stats.daily_xp_goal - stats.today_xp} more XP today to reach your goal.`}
                </p>
              </div>

              {/* Daily Quests Card */}
              {profile?.daily_quests && profile.daily_quests.length > 0 && (
                <div className="rounded-2xl border-2 border-[#E5E5E5] bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-[#3C3C3C]">
                      Daily Quests
                    </h3>
                    <span className="text-xs font-extrabold text-[#58CC02]">
                      {profile.daily_quests.filter((q) => q.is_completed).length}/
                      {profile.daily_quests.length} Done
                    </span>
                  </div>

                  <div className="mt-3 space-y-3">
                    {profile.daily_quests.map((quest) => {
                      const pct = Math.min(
                        100,
                        Math.round(
                          (quest.current / Math.max(1, quest.target)) * 100
                        )
                      );
                      return (
                        <div
                          key={quest.id}
                          className={`rounded-xl border-2 p-3 ${
                            quest.is_completed
                              ? "border-[#A5ED6E] bg-[#F4FFE8]"
                              : "border-[#F0F0F0] bg-[#FAFAFA]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">{quest.icon}</span>
                              <p className="text-xs font-extrabold text-[#3C3C3C]">
                                {quest.title}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-lg bg-white px-2 py-0.5 text-[10px] font-black text-[#1CB0F6]">
                              {quest.is_completed ? "✓" : quest.reward_label}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E5E5E5]">
                              <div
                                className="h-full rounded-full bg-[#58CC02] transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-extrabold text-[#777777]">
                              {quest.current}/{quest.target}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Hearts & Leaderboard Teaser */}
              <div className="rounded-2xl border-2 border-[#E5E5E5] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-[#3C3C3C]">
                    Emerald League
                  </h3>
                  <Link
                    href="/leaderboard"
                    className="text-xs font-extrabold uppercase tracking-wide text-[#1CB0F6] hover:underline"
                  >
                    View all
                  </Link>
                </div>
                <p className="mt-1.5 text-xs font-bold text-[#777777]">
                  You have ⚡ {stats.xp} XP and a 🔥 {stats.current_streak}-day streak!
                </p>

                {stats.hearts < stats.max_hearts && (
                  <button
                    type="button"
                    onClick={() => setHeartsModalOpen(true)}
                    className="mt-4 w-full rounded-xl border-2 border-[#EA2B2B] border-b-4 bg-[#FF4B4B] py-2.5 text-xs font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2"
                  >
                    ❤️ Refill Hearts ({stats.hearts}/{stats.max_hearts})
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="h-14 animate-pulse rounded-2xl bg-[#F0F0F0]" />
              <div className="h-32 animate-pulse rounded-2xl bg-[#F0F0F0]" />
              <div className="h-52 animate-pulse rounded-2xl bg-[#F0F0F0]" />
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t-2 border-[#E5E5E5] bg-white py-2 lg:hidden">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                active ? "text-[#1CB0F6]" : "text-[#777777]"
              }`}
            >
              <span className="text-xl">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {stats && (
        <HeartsModal
          isOpen={heartsModalOpen}
          hearts={stats.hearts}
          maxHearts={stats.max_hearts}
          gems={stats.gems}
          onClose={() => setHeartsModalOpen(false)}
          onRefilled={handleHeartsRefilled}
        />
      )}
    </div>
  );
}
