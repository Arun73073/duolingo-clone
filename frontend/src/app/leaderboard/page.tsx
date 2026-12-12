"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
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

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        {/* League Banner */}
        <div className="rounded-3xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] p-6 text-white">
          <div className="flex items-center gap-4">
            <span className="text-4xl">🏆</span>
            <div>
              <p className="text-xs font-black uppercase tracking-widest opacity-90">
                Weekly Competition
              </p>
              <h1 className="text-2xl font-black">Emerald League</h1>
              <p className="mt-0.5 text-sm font-bold opacity-95">
                Earn XP by completing Spanish lessons to rise in the rankings!
              </p>
            </div>
          </div>
        </div>

        {loading && (
          <div className="mt-6 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl bg-[#F0F0F0]"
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
          <div className="mt-6 overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white">
            {entries.map((entry, idx) => (
              <div
                key={entry.user_id}
                className={`flex items-center justify-between px-5 py-4 ${
                  idx !== entries.length - 1 ? "border-b-2 border-[#F0F0F0]" : ""
                } ${
                  entry.is_current_user ? "bg-[#DDF4FF]" : "hover:bg-[#FAFAFA]"
                }`}
              >
                <div className="flex items-center gap-4">
                  <span
                    className={`w-8 text-center text-lg font-black ${
                      entry.rank <= 3 ? "text-2xl" : "text-[#777777]"
                    }`}
                  >
                    {getMedal(entry.rank)}
                  </span>

                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-black text-white"
                    style={{ backgroundColor: entry.avatar_color }}
                  >
                    {entry.display_name.slice(0, 2).toUpperCase()}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-base font-extrabold text-[#3C3C3C]">
                        {entry.display_name}
                      </p>
                      {entry.is_current_user && (
                        <span className="rounded-lg bg-[#1CB0F6] px-2 py-0.5 text-[10px] font-black uppercase text-white">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-[#777777]">
                      🔥 {entry.current_streak} day streak
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-base font-black text-[#3C3C3C]">
                    {entry.xp} XP
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
