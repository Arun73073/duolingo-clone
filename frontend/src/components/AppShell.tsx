"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { switchActiveCourse } from "@/lib/api";
import { saveSoundSettingsLocally } from "@/lib/audioManager";
import { UserProfile } from "@/lib/types";
import { DailyQuests } from "./DailyQuests";
import { HeartsModal } from "./HeartsModal";
import { LeaderboardCard } from "./LeaderboardCard";
import { Sidebar } from "./Sidebar";
import { ThemeToggle } from "./ThemeToggle";
import { TopStatusBar } from "./TopStatusBar";

interface AppShellProps {
  profile: UserProfile | null;
  onProfileUpdate?: (updated: UserProfile) => void;
  onCourseSwitched?: (courseId: number) => void;
  children: React.ReactNode;
}

const MOBILE_NAV = [
  { href: "/", label: "Learn", icon: "🏠" },
  { href: "/letters", label: "Letters", icon: "क" },
  { href: "/leaderboard", label: "Ranks", icon: "🛡️" },
  { href: "/quests", label: "Quests", icon: "🎁" },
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
  const [switchingCourse, setSwitchingCourse] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stats = profile?.stats;
  const courses = profile?.courses_progress ?? [];
  const activeCourse =
    courses.find((c) => c.id === stats?.active_course_id) || courses[0] || null;

  // Keep local audio settings synchronized with backend profile
  useEffect(() => {
    if (!stats) return;
    saveSoundSettingsLocally({
      soundEffects: stats.sound_effects,
      spokenAudio: stats.spoken_audio,
      autoPronounce: stats.auto_pronounce,
      speechSpeed: stats.speech_speed === "slow" ? "slow" : "normal",
    });
  }, [stats]);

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
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {toast && (
        <div className="fixed right-4 top-4 z-50 animate-pop-in rounded-2xl border-2 border-[#46A302] bg-[#58CC02] px-5 py-3 text-sm font-extrabold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Mobile / Tablet Top Status Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-2.5 lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-xl font-black tracking-tight text-[#58CC02]">
            duolingo
          </span>
        </Link>

        <div className="flex items-center gap-2.5 text-sm font-extrabold">
          {stats && (
            <>
              <span title={activeCourse?.title || "Hindi"} className="text-lg">
                {activeCourse?.flag_emoji || "🇮🇳"}
              </span>
              <span className="flex items-center gap-1 text-[#FF9600]">
                🔥 {stats.current_streak}
              </span>
              <span className="flex items-center gap-1 text-[#1CB0F6]">
                💎 {stats.gems}
              </span>
              <button
                type="button"
                onClick={() => setHeartsModalOpen(true)}
                className="flex items-center gap-1 rounded-xl px-1.5 py-0.5 text-[#FF4B4B] hover:bg-[#FF4B4B]/10"
              >
                ❤️ {stats.hearts}
              </button>
            </>
          )}
          <ThemeToggle variant="pill" />
        </div>
      </header>

      <div className="mx-auto flex max-w-[1260px]">
        {/* Left Navigation Sidebar */}
        <Sidebar />

        {/* Center Content */}
        <main className="min-w-0 flex-1 px-4 pb-24 pt-6 sm:px-8 lg:pb-12">
          {children}
        </main>

        {/* Right Sidebar matching Light & Dark Mode screenshots */}
        <aside className="sticky top-0 hidden h-screen w-[345px] shrink-0 flex-col gap-5 overflow-y-auto py-5 pr-6 xl:flex">
          {stats ? (
            <>
              <TopStatusBar
                stats={stats}
                courses={courses}
                onSelectCourse={handleSelectCourse}
                onOpenHearts={() => setHeartsModalOpen(true)}
              />

              <LeaderboardCard
                completedLessonsCount={profile?.completed_lessons_count ?? 0}
                xp={stats.xp}
              />

              <DailyQuests quests={profile?.daily_quests ?? []} />

              {/* Profile / Save Progress Card matching screenshot */}
              {profile && (
                <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-black text-white"
                      style={{ backgroundColor: profile.avatar_color }}
                    >
                      {profile.display_name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-[var(--text-primary)]">
                        {profile.display_name}&apos;s Progress Saved
                      </p>
                      <p className="text-xs font-bold text-[var(--text-secondary)]">
                        ⚡ {stats.xp} Total XP • Today: {stats.today_xp}/
                        {stats.daily_xp_goal} XP
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2.5">
                    <Link
                      href="/profile"
                      className="w-full rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] py-2.5 text-center text-xs font-black uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2"
                    >
                      View Profile
                    </Link>
                    <Link
                      href="/settings"
                      className="w-full rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] py-2.5 text-center text-xs font-black uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2"
                    >
                      Sound & Theme Settings
                    </Link>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-2 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <Link href="/letters" className="hover:underline">
                  Letters
                </Link>
                <Link href="/quests" className="hover:underline">
                  Quests
                </Link>
                <Link href="/shop" className="hover:underline">
                  Shop
                </Link>
                <Link href="/settings" className="hover:underline">
                  Settings
                </Link>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="h-12 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
              <div className="h-32 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
              <div className="h-44 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
            </div>
          )}
        </aside>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t-2 border-[var(--border-color)] bg-[var(--bg-surface)] py-2 lg:hidden">
        {MOBILE_NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-extrabold ${
                active
                  ? "text-[var(--nav-active-text)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <span className="text-lg">{item.icon}</span>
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
