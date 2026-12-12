"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { getUserProfile } from "@/lib/api";
import { UserProfile } from "@/lib/types";

export default function QuestsPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getUserProfile()
      .then(setProfile)
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        <div className="rounded-3xl border-2 border-[#A55EEA] border-b-[5px] bg-[#CE82FF] p-6 text-white">
          <p className="text-xs font-black uppercase tracking-widest opacity-90">
            Daily Challenges
          </p>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">
            Quests & Milestones
          </h1>
          <p className="mt-1 text-sm font-bold opacity-95">
            Complete daily goals and unlock achievement badges!
          </p>
        </div>

        {loading && (
          <div className="mt-6 space-y-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-[var(--bg-subtle)]"
              />
            ))}
          </div>
        )}

        {!loading && profile && (
          <div className="mt-6 space-y-8">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-black text-[var(--text-primary)]">
                  Daily Quests
                </h2>
                <Link
                  href="/"
                  className="text-xs font-black uppercase tracking-wider text-[#1CB0F6] hover:underline"
                >
                  Practice now →
                </Link>
              </div>

              <div className="space-y-3">
                {profile.daily_quests.map((quest) => {
                  const pct = Math.min(
                    100,
                    Math.round((quest.current / Math.max(1, quest.target)) * 100)
                  );
                  return (
                    <div
                      key={quest.id}
                      className={`rounded-2xl border-2 p-4 ${
                        quest.is_completed
                          ? "border-[#58CC02] bg-[#58CC02]/10"
                          : "border-[var(--border-color)] bg-[var(--bg-card)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="text-3xl">{quest.icon}</span>
                          <div>
                            <p className="text-base font-black text-[var(--text-primary)]">
                              {quest.title}
                            </p>
                            <p className="text-xs font-bold text-[var(--text-secondary)]">
                              {quest.description}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 rounded-xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-black text-[#1CB0F6]">
                          {quest.is_completed ? "✓ Done" : quest.reward_label}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center gap-3">
                        <div className="relative h-4 flex-1 overflow-hidden rounded-full bg-[var(--border-color)]">
                          <div
                            className="h-full rounded-full bg-[#FFC800] transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-black text-[var(--text-secondary)]">
                          {quest.current} / {quest.target}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-lg font-black text-[var(--text-primary)]">
                Milestone Achievements (
                {profile.achievements.filter((a) => a.unlocked).length}/
                {profile.achievements.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {profile.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className={`flex items-center gap-3.5 rounded-2xl border-2 p-4 ${
                      ach.unlocked
                        ? "border-[#FFC800] bg-[#FFC800]/10"
                        : "border-[var(--border-color)] bg-[var(--bg-card)] opacity-70"
                    }`}
                  >
                    <span className="text-3xl">{ach.icon}</span>
                    <div>
                      <p className="text-sm font-black text-[var(--text-primary)]">
                        {ach.title}
                      </p>
                      <p className="text-xs font-bold text-[var(--text-secondary)]">
                        {ach.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
