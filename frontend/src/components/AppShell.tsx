"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { UserProfile } from "@/lib/types";
import { HeartsModal } from "./HeartsModal";
import { OwlMascot } from "./OwlMascot";

interface AppShellProps {
  profile: UserProfile | null;
  onProfileUpdate?: (updated: UserProfile) => void;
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
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [heartsModalOpen, setHeartsModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stats = profile?.stats;
  const dailyGoalPct = stats
    ? Math.min(100, Math.round((stats.today_xp / Math.max(1, stats.daily_xp_goal)) * 100))
    : 0;

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  function handleHeartsRefilled(newHearts: number, newGems: number, message: string) {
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

  return (
    <div className="min-h-screen bg-white text-[#3C3C3C]">
      {toast && (
        <div className="fixed right-4 top-4 z-50 animate-pop-in rounded-2xl border-2 border-[#46A302] bg-[#58CC02] px-5 py-3 text-sm font-extrabold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Mobile / Tablet Top Stats Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-[#E5E5E5] bg-white px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <OwlMascot size={34} />
          <span className="text-xl font-black tracking-tight text-[#58CC02]">
            duolingo
          </span>
        </Link>

        {stats && (
          <div className="flex items-center gap-3 text-sm font-extrabold">
            <span title="Spanish Course" className="text-lg">
              🇪🇸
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
              className="flex items-center gap-1 rounded-xl px-1.5 py-0.5 text-[#FF4B4B] hover:bg-[#FFDFE0]"
            >
              ❤️ {stats.hearts}
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-[1220px]">
        {/* Left Navigation Sidebar (Desktop) */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r-2 border-[#E5E5E5] px-4 py-6 lg:flex">
          <Link href="/" className="mb-8 flex items-center gap-2.5 px-3">
            <OwlMascot size={40} />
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

          {profile && (
            <div className="rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] p-3.5">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-black text-white"
                  style={{ backgroundColor: profile.avatar_color }}
                >
                  {profile.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#3C3C3C]">
                    {profile.display_name}
                  </p>
                  <p className="text-xs font-bold text-[#777777]">
                    ⚡ {profile.stats.xp} Total XP
                  </p>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Center Content */}
        <main className="min-w-0 flex-1 px-4 pb-24 pt-6 sm:px-8 lg:pb-12">
          {children}
        </main>

        {/* Right Gamification Rail (Desktop) */}
        <aside className="sticky top-0 hidden h-screen w-80 shrink-0 flex-col gap-5 py-6 pr-6 xl:flex">
          {/* Top Stats Strip */}
          {stats ? (
            <>
              <div className="flex items-center justify-between rounded-2xl border-2 border-[#E5E5E5] bg-white px-4 py-3">
                <div className="flex items-center gap-1.5" title="Course: Spanish">
                  <span className="text-xl">🇪🇸</span>
                  <span className="text-xs font-extrabold text-[#777777]">ES</span>
                </div>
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
                  title="Click to manage hearts"
                >
                  <span>❤️</span>
                  <span>{stats.hearts}</span>
                </button>
              </div>

              {/* Daily XP Goal Card */}
              <div className="rounded-2xl border-2 border-[#E5E5E5] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[#3C3C3C]">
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
                    ? "🎉 Daily goal reached! Keep going!"
                    : `Earn ${stats.daily_xp_goal - stats.today_xp} more XP today to hit your goal.`}
                </p>
              </div>

              {/* Hearts & Quick Stats Card */}
              <div className="rounded-2xl border-2 border-[#E5E5E5] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[#3C3C3C]">
                    Your Progress
                  </h3>
                  <span className="text-sm font-extrabold text-[#58CC02]">
                    {stats.xp} XP
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#F7F7F7] p-3 text-center">
                    <p className="text-lg font-black text-[#FF9600]">
                      {stats.longest_streak}
                    </p>
                    <p className="text-xs font-bold text-[#777777]">Best Streak</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F7F7] p-3 text-center">
                    <p className="text-lg font-black text-[#58CC02]">
                      {profile?.completed_lessons_count ?? 0}
                    </p>
                    <p className="text-xs font-bold text-[#777777]">Lessons Done</p>
                  </div>
                </div>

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

              {/* Leaderboard CTA */}
              <div className="rounded-2xl border-2 border-[#E5E5E5] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[#3C3C3C]">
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
                  Complete lessons to earn XP and climb the weekly leaderboard!
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="h-14 animate-pulse rounded-2xl bg-[#F0F0F0]" />
              <div className="h-32 animate-pulse rounded-2xl bg-[#F0F0F0]" />
              <div className="h-40 animate-pulse rounded-2xl bg-[#F0F0F0]" />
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
