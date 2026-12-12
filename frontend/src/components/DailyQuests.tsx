"use client";

import Link from "next/link";
import { DailyQuest } from "@/lib/types";

interface DailyQuestsProps {
  quests: DailyQuest[];
}

export function DailyQuests({ quests }: DailyQuestsProps) {
  if (!quests.length) return null;

  return (
    <div className="rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5 transition hover:border-[var(--border-strong)]">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-black text-[var(--text-primary)]">
          Daily Quests
        </h3>
        <Link
          href="/quests"
          className="text-xs font-black uppercase tracking-wider text-[#1CB0F6] hover:underline"
        >
          View all
        </Link>
      </div>

      <div className="mt-4 space-y-4">
        {quests.slice(0, 2).map((quest) => {
          const pct = Math.min(
            100,
            Math.round((quest.current / Math.max(1, quest.target)) * 100)
          );
          return (
            <div key={quest.id} className="flex items-center gap-3">
              <span className="text-2xl">{quest.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                    {quest.title}
                  </p>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="relative h-4 flex-1 overflow-hidden rounded-full bg-[var(--border-color)]">
                    <div
                      className="h-full rounded-full bg-[#FFC800] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-[#3C3C3C]">
                      {quest.current} / {quest.target}
                    </span>
                  </div>
                  <span
                    className="text-xl"
                    title={`Reward: ${quest.reward_label}`}
                  >
                    {quest.is_completed ? "✅" : "🧰"}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
