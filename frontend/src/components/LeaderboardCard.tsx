"use client";

import Link from "next/link";

interface LeaderboardCardProps {
  completedLessonsCount: number;
  xp: number;
}

export function LeaderboardCard({
  completedLessonsCount,
  xp,
}: LeaderboardCardProps) {
  const lessonsTarget = 5;
  const remaining = Math.max(0, lessonsTarget - completedLessonsCount);

  return (
    <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5 transition hover:border-[var(--border-strong)]">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-black text-[var(--text-primary)]">
          {remaining === 0 ? "Emerald League" : "Unlock Leaderboards!"}
        </h3>
        <Link
          href="/leaderboard"
          className="text-xs font-black uppercase tracking-wider text-[#1CB0F6] hover:underline"
        >
          View
        </Link>
      </div>

      <div className="mt-3.5 flex items-center gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] text-2xl">
          🛡️
        </div>
        <p className="text-sm font-bold leading-snug text-[var(--text-secondary)]">
          {remaining === 0
            ? `You are competing with ${xp} XP! Climb to the top 3 podium.`
            : `Complete ${remaining} more lesson${remaining === 1 ? "" : "s"} to boost your rank (currently ${xp} XP).`}
        </p>
      </div>
    </div>
  );
}
