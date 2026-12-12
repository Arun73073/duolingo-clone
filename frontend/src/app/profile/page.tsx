"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { getUserProfile } from "@/lib/api";
import { UserProfile } from "@/lib/types";

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUserProfile()
      .then(setProfile)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load profile")
      )
      .finally(() => setLoading(false));
  }, []);

  const maxDailyXp =
    profile?.recent_activity.reduce(
      (max, item) => Math.max(max, item.xp_earned),
      50
    ) ?? 50;

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-black text-[#3C3C3C]">Learner Profile</h1>

        {loading && (
          <div className="mt-6 space-y-4">
            <div className="h-32 animate-pulse rounded-2xl bg-[#F0F0F0]" />
            <div className="h-44 animate-pulse rounded-2xl bg-[#F0F0F0]" />
          </div>
        )}

        {!loading && error && (
          <div className="mt-6 rounded-2xl border-2 border-[#FF4B4B] bg-[#FFDFE0] p-5 text-sm font-bold text-[#EA2B2B]">
            {error}
          </div>
        )}

        {!loading && profile && (
          <div className="mt-6 space-y-6">
            {/* Profile Header Card */}
            <div className="flex flex-col items-center gap-5 rounded-3xl border-2 border-[#E5E5E5] bg-white p-6 sm:flex-row">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-white text-3xl font-black text-white shadow-md"
                style={{ backgroundColor: profile.avatar_color }}
              >
                {profile.display_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-center sm:text-left">
                <h2 className="text-2xl font-black text-[#3C3C3C]">
                  {profile.display_name}
                </h2>
                <p className="text-sm font-bold text-[#777777]">
                  @{profile.username} • Learning Spanish 🇪🇸
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <span className="rounded-xl bg-[#D7FFB8] px-3 py-1 text-xs font-extrabold text-[#46A302]">
                    {profile.completed_lessons_count} Lessons Completed
                  </span>
                  <span className="rounded-xl bg-[#DDF4FF] px-3 py-1 text-xs font-extrabold text-[#1899D6]">
                    {profile.completed_skills_count} Skills Mastered
                  </span>
                </div>
              </div>
            </div>

            {/* Statistics Grid */}
            <div>
              <h3 className="mb-3 text-lg font-black text-[#3C3C3C]">
                Statistics
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border-2 border-[#E5E5E5] p-4">
                  <p className="text-2xl">⚡</p>
                  <p className="mt-1 text-xl font-black text-[#3C3C3C]">
                    {profile.stats.xp}
                  </p>
                  <p className="text-xs font-bold text-[#777777]">Total XP</p>
                </div>
                <div className="rounded-2xl border-2 border-[#E5E5E5] p-4">
                  <p className="text-2xl">🔥</p>
                  <p className="mt-1 text-xl font-black text-[#FF9600]">
                    {profile.stats.current_streak} days
                  </p>
                  <p className="text-xs font-bold text-[#777777]">
                    Current Streak
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-[#E5E5E5] p-4">
                  <p className="text-2xl">🏅</p>
                  <p className="mt-1 text-xl font-black text-[#1CB0F6]">
                    {profile.stats.longest_streak} days
                  </p>
                  <p className="text-xs font-bold text-[#777777]">
                    Longest Streak
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-[#E5E5E5] p-4">
                  <p className="text-2xl">💎</p>
                  <p className="mt-1 text-xl font-black text-[#1CB0F6]">
                    {profile.stats.gems}
                  </p>
                  <p className="text-xs font-bold text-[#777777]">Gems</p>
                </div>
              </div>
            </div>

            {/* Recent Daily Activity Chart */}
            <div className="rounded-3xl border-2 border-[#E5E5E5] bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-[#3C3C3C]">
                  Recent Daily Activity
                </h3>
                <span className="text-xs font-extrabold text-[#777777]">
                  Goal: {profile.stats.daily_xp_goal} XP/day
                </span>
              </div>

              {profile.recent_activity.length === 0 ? (
                <p className="mt-4 text-sm font-bold text-[#777777]">
                  Complete a lesson today to start your activity graph!
                </p>
              ) : (
                <div className="mt-6 flex items-end justify-around gap-3 h-40">
                  {profile.recent_activity.map((day) => {
                    const heightPct = Math.max(
                      12,
                      Math.round((day.xp_earned / maxDailyXp) * 100)
                    );
                    const dateLabel = new Date(
                      day.activity_date + "T00:00:00"
                    ).toLocaleDateString("en-US", { weekday: "short" });
                    return (
                      <div
                        key={day.activity_date}
                        className="flex flex-1 flex-col items-center gap-2"
                      >
                        <span className="text-xs font-extrabold text-[#58CC02]">
                          {day.xp_earned} XP
                        </span>
                        <div className="flex h-24 w-full max-w-[44px] items-end rounded-xl bg-[#F7F7F7] p-1">
                          <div
                            className="w-full rounded-lg bg-[#58CC02] transition-all"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-[#777777]">
                          {dateLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Achievements Showcase */}
            <div>
              <h3 className="mb-3 text-lg font-black text-[#3C3C3C]">
                Achievements (
                {profile.achievements.filter((a) => a.unlocked).length} /{" "}
                {profile.achievements.length})
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {profile.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className={`flex items-center gap-3.5 rounded-2xl border-2 p-4 ${
                      ach.unlocked
                        ? "border-[#FFC800] bg-[#FFFDF0]"
                        : "border-[#E5E5E5] bg-[#F7F7F7] opacity-65"
                    }`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
                        ach.unlocked
                          ? "bg-[#FFC800]/20"
                          : "bg-[#E5E5E5] grayscale"
                      }`}
                    >
                      {ach.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-black text-[#3C3C3C]">
                          {ach.title}
                        </p>
                        {ach.unlocked && (
                          <span className="rounded-md bg-[#D7FFB8] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#46A302]">
                            Unlocked
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-bold text-[#777777]">
                        {ach.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
