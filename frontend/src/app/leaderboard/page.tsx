"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { OwlMascot } from "@/components/OwlMascot";
import { getLeaderboard, getUserProfile } from "@/lib/api";
import { LeaderboardEntry, UserProfile } from "@/lib/types";

function getMedal(rank: number): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return `#${rank}`;
}

export default function LeaderboardPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getUserProfile(), getLeaderboard()])
      .then(([prof, lb]) => {
        setProfile(prof);
        setEntries(lb);
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Failed to load leaderboard"
        )
      )
      .finally(() => setLoading(false));
  }, []);

  const topThree = entries.slice(0, 3);
  const currentUserRank = entries.find((e) => e.is_current_user);

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        {/* League Banner */}
        <div className="rounded-3xl border-2 border-[#46A302] border-b-[5px] bg-[#58CC02] p-6 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <OwlMascot mood="cheering" size={64} />
              <div>
                <span className="rounded-xl bg-black/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-widest">
                  Weekly League
                </span>
                <h1 className="mt-1 text-2xl font-black sm:text-3xl">
                  Emerald League
                </h1>
                <p className="mt-0.5 text-sm font-bold opacity-95">
                  Top 3 learners finish on the podium! Earn XP across Hindi, Spanish, or French.
                </p>
              </div>
            </div>

            {currentUserRank && (
              <div className="rounded-2xl bg-white/20 px-4 py-2.5 text-center">
                <p className="text-[11px] font-black uppercase tracking-wider">
                  Your Rank
                </p>
                <p className="text-2xl font-black">#{currentUserRank.rank}</p>
              </div>
            )}
          </div>
        </div>

        {loading && (
          <div className="mt-6 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-3xl bg-[var(--bg-subtle)]"
                />
              ))}
            </div>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl bg-[var(--bg-subtle)]"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="mt-6 rounded-2xl border-2 border-[#FF4B4B] bg-[#FFDFE0] p-5 text-sm font-bold text-[#EA2B2B]">
            {error}
          </div>
        )}

        {!loading && !error && (
          <>
            {/* Top 3 Podium */}
            {topThree.length === 3 && (
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {topThree.map((entry) => (
                  <div
                    key={entry.user_id}
                    className={`flex flex-col items-center rounded-3xl border-2 border-b-4 p-4 text-center transition hover:scale-[1.01] ${
                      entry.rank === 1
                        ? "border-[#FFC800] bg-[#FFC800]/10"
                        : entry.is_current_user
                        ? "border-[var(--nav-active-border)] bg-[var(--nav-active-bg)]"
                        : "border-[var(--border-color)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <span className="text-3xl">{getMedal(entry.rank)}</span>
                    <div
                      className="mt-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-white text-lg font-black text-white shadow"
                      style={{ backgroundColor: entry.avatar_color }}
                    >
                      {entry.display_name.slice(0, 2).toUpperCase()}
                    </div>
                    <p className="mt-2 truncate text-sm font-black text-[var(--text-primary)]">
                      {entry.display_name}
                    </p>
                    <p className="mt-0.5 text-sm font-black text-[#58CC02]">
                      {entry.xp} XP
                    </p>
                    <p className="text-xs font-bold text-[#FF9600]">
                      🔥 {entry.current_streak}d streak
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Full Ranked List */}
            <div className="mt-6 overflow-hidden rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)]">
              <div className="flex items-center justify-between border-b-2 border-[var(--border-color)] bg-[var(--bg-subtle)] px-5 py-3 text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                <span>Learner</span>
                <span>Total XP</span>
              </div>

              {entries.map((entry, idx) => (
                <div
                  key={entry.user_id}
                  className={`flex items-center justify-between px-5 py-4 transition ${
                    idx !== entries.length - 1
                      ? "border-b-2 border-[var(--border-color)]"
                      : ""
                  } ${
                    entry.is_current_user
                      ? "bg-[var(--nav-active-bg)]"
                      : "hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={`w-8 text-center text-lg font-black ${
                        entry.rank <= 3
                          ? "text-2xl"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {getMedal(entry.rank)}
                    </span>

                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-black text-white"
                      style={{ backgroundColor: entry.avatar_color }}
                    >
                      {entry.display_name.slice(0, 2).toUpperCase()}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-base font-extrabold text-[var(--text-primary)]">
                          {entry.display_name}
                        </p>
                        {entry.is_current_user && (
                          <span className="rounded-lg bg-[#1CB0F6] px-2 py-0.5 text-[10px] font-black uppercase text-white">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-[var(--text-secondary)]">
                        🔥 {entry.current_streak} day streak
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-base font-black text-[var(--text-primary)]">
                      {entry.xp} XP
                    </p>
                    {entry.rank <= 3 && (
                      <p className="text-[10px] font-black uppercase text-[#58CC02]">
                        Podium Zone
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
