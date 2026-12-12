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

  const activeCourse =
    profile?.courses_progress.find(
      (c) => c.id === profile.stats.active_course_id
    ) || profile?.courses_progress[0];

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-black text-[var(--text-primary)]">
          Learner Profile
        </h1>

        {loading && (
          <div className="mt-6 space-y-4">
            <div className="h-32 animate-pulse rounded-3xl bg-[var(--bg-subtle)]" />
            <div className="h-44 animate-pulse rounded-3xl bg-[var(--bg-subtle)]" />
            <div className="h-44 animate-pulse rounded-3xl bg-[var(--bg-subtle)]" />
          </div>
        )}

        {!loading && error && (
          <div className="mt-6 rounded-2xl border-2 border-[#FF4B4B] bg-[#FFDFE0] p-5 text-sm font-bold text-[#EA2B2B]">
            {error}
          </div>
        )}

        {!loading && profile && (
          <div className="mt-6 space-y-6">
            {/* Profile Hero Card */}
            <div className="flex flex-col items-center gap-5 rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-6 sm:flex-row">
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-[var(--bg-page)] text-3xl font-black text-white shadow-md"
                style={{ backgroundColor: profile.avatar_color }}
              >
                {profile.display_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-center sm:text-left">
                <h2 className="text-2xl font-black text-[var(--text-primary)]">
                  {profile.display_name}
                </h2>
                <p className="text-sm font-bold text-[var(--text-secondary)]">
                  @{profile.username} • Learning{" "}
                  {activeCourse
                    ? `${activeCourse.title} ${activeCourse.flag_emoji}`
                    : "Hindi 🇮🇳"}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                  <span className="rounded-xl bg-[#58CC02]/20 px-3 py-1 text-xs font-extrabold text-[#58CC02]">
                    {profile.completed_lessons_count} Lessons Completed
                  </span>
                  <span className="rounded-xl bg-[var(--nav-active-bg)] px-3 py-1 text-xs font-extrabold text-[var(--nav-active-text)]">
                    {profile.completed_skills_count} Skills Mastered
                  </span>
                </div>
              </div>
            </div>

            {/* Statistics Grid */}
            <div>
              <h3 className="mb-3 text-lg font-black text-[var(--text-primary)]">
                Statistics
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                  <p className="text-2xl">⚡</p>
                  <p className="mt-1 text-xl font-black text-[var(--text-primary)]">
                    {profile.stats.xp}
                  </p>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Total XP
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                  <p className="text-2xl">🔥</p>
                  <p className="mt-1 text-xl font-black text-[#FF9600]">
                    {profile.stats.current_streak} days
                  </p>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Current Streak
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                  <p className="text-2xl">🏅</p>
                  <p className="mt-1 text-xl font-black text-[#1CB0F6]">
                    {profile.stats.longest_streak} days
                  </p>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Longest Streak
                  </p>
                </div>
                <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                  <p className="text-2xl">💎</p>
                  <p className="mt-1 text-xl font-black text-[#1CB0F6]">
                    {profile.stats.gems}
                  </p>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Gems
                  </p>
                </div>
              </div>
            </div>

            {/* 7-Day Streak Calendar & XP Chart */}
            <div className="rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black text-[var(--text-primary)]">
                    7-Day Streak Calendar
                  </h3>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Active days keep your streak flame burning!
                  </p>
                </div>
                <span className="rounded-xl bg-[#FFC800]/20 px-3 py-1 text-xs font-extrabold text-[#FFC800]">
                  Goal: {profile.stats.daily_xp_goal} XP/day
                </span>
              </div>

              <div className="mt-4 grid grid-cols-7 gap-2">
                {profile.recent_activity.map((day) => {
                  const isActive = day.xp_earned > 0;
                  const weekday = new Date(
                    day.activity_date + "T00:00:00"
                  ).toLocaleDateString("en-US", { weekday: "short" });
                  const dayNum = new Date(
                    day.activity_date + "T00:00:00"
                  ).getDate();

                  return (
                    <div
                      key={day.activity_date}
                      className={`flex flex-col items-center rounded-2xl border-2 py-2.5 text-center ${
                        isActive
                          ? "border-[#FF9600] bg-[#FF9600]/15"
                          : "border-[var(--border-color)] bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span className="text-[11px] font-extrabold text-[var(--text-secondary)]">
                        {weekday}
                      </span>
                      <span className="my-1 text-lg">
                        {isActive ? "🔥" : "⚪"}
                      </span>
                      <span className="text-[11px] font-black text-[var(--text-primary)]">
                        {dayNum}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex h-36 items-end justify-around gap-2">
                {profile.recent_activity.map((day) => {
                  const heightPct =
                    day.xp_earned === 0
                      ? 8
                      : Math.max(
                          18,
                          Math.round((day.xp_earned / maxDailyXp) * 100)
                        );
                  const dateLabel = new Date(
                    day.activity_date + "T00:00:00"
                  ).toLocaleDateString("en-US", { weekday: "short" });

                  return (
                    <div
                      key={`bar-${day.activity_date}`}
                      className="flex flex-1 flex-col items-center gap-1.5"
                    >
                      <span className="text-[11px] font-extrabold text-[#58CC02]">
                        {day.xp_earned > 0 ? `${day.xp_earned}` : "0"}
                      </span>
                      <div className="flex h-24 w-full max-w-[38px] items-end rounded-xl bg-[var(--bg-subtle)] p-1">
                        <div
                          className={`w-full rounded-lg transition-all ${
                            day.xp_earned > 0
                              ? "bg-[#58CC02]"
                              : "bg-[var(--border-color)]"
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                        {dateLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Courses Progress Breakdown */}
            {profile.courses_progress.length > 0 && (
              <div>
                <h3 className="mb-3 text-lg font-black text-[var(--text-primary)]">
                  My Language Courses
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {profile.courses_progress.map((course) => {
                    const pct =
                      course.total_lessons > 0
                        ? Math.round(
                            (course.completed_lessons / course.total_lessons) *
                              100
                          )
                        : 0;
                    return (
                      <div
                        key={course.id}
                        className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">{course.flag_emoji}</span>
                          <div>
                            <p className="text-sm font-black text-[var(--text-primary)]">
                              {course.title}
                            </p>
                            <p className="text-xs font-bold text-[var(--text-secondary)]">
                              {course.completed_skills}/{course.total_skills}{" "}
                              skills
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--border-color)]">
                          <div
                            className="h-full rounded-full bg-[#58CC02]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-right text-[11px] font-extrabold text-[#58CC02]">
                          {course.completed_lessons}/{course.total_lessons}{" "}
                          lessons ({pct}%)
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Achievements Showcase */}
            <div>
              <h3 className="mb-3 text-lg font-black text-[var(--text-primary)]">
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
                        ? "border-[#FFC800] bg-[#FFC800]/10"
                        : "border-[var(--border-color)] bg-[var(--bg-subtle)] opacity-65"
                    }`}
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
                        ach.unlocked
                          ? "bg-[#FFC800]/25"
                          : "bg-[var(--border-color)] grayscale"
                      }`}
                    >
                      {ach.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-black text-[var(--text-primary)]">
                          {ach.title}
                        </p>
                        {ach.unlocked && (
                          <span className="rounded-md bg-[#58CC02]/20 px-1.5 py-0.5 text-[10px] font-black uppercase text-[#58CC02]">
                            Unlocked
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs font-bold text-[var(--text-secondary)]">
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
