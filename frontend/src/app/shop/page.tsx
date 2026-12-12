"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { getUserProfile, refillHearts } from "@/lib/api";
import { UserProfile } from "@/lib/types";

export default function ShopPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    getUserProfile()
      .then(setProfile)
      .finally(() => setLoading(false));
  }, []);

  async function handleRefill(method: "gems" | "practice") {
    if (!profile || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await refillHearts(method);
      setProfile({
        ...profile,
        stats: {
          ...profile.stats,
          hearts: res.hearts,
          gems: res.gems,
        },
      });
      setMessage(res.message);
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Could not complete request."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        <div className="rounded-3xl border-2 border-[#1899D6] border-b-[5px] bg-[#1CB0F6] p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-black uppercase tracking-widest opacity-90">
                Power-ups & Hearts
              </p>
              <h1 className="mt-1 text-2xl font-black sm:text-3xl">
                Duolingo Shop
              </h1>
              <p className="mt-1 text-sm font-bold opacity-95">
                Spend your hard-earned gems to refill hearts and stay on track.
              </p>
            </div>
            {profile && (
              <div className="rounded-2xl bg-white/20 px-4 py-2 text-center">
                <p className="text-[11px] font-black uppercase">Balance</p>
                <p className="text-xl font-black">💎 {profile.stats.gems}</p>
              </div>
            )}
          </div>
        </div>

        {message && (
          <div className="mt-4 animate-pop-in rounded-2xl border-2 border-[#58CC02] bg-[#58CC02]/15 px-4 py-3 text-sm font-extrabold text-[#58CC02]">
            {message}
          </div>
        )}

        {!loading && profile && (
          <div className="mt-6 space-y-4">
            {/* Heart Refill with Gems */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <div className="flex items-center gap-4">
                <span className="text-4xl">❤️</span>
                <div>
                  <h2 className="text-base font-black text-[var(--text-primary)]">
                    Refill Hearts
                  </h2>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Restore your hearts to {profile.stats.max_hearts}/
                    {profile.stats.max_hearts} (currently {profile.stats.hearts}
                    ).
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  busy ||
                  profile.stats.hearts >= profile.stats.max_hearts ||
                  profile.stats.gems < 50
                }
                onClick={() => handleRefill("gems")}
                className="rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {profile.stats.hearts >= profile.stats.max_hearts
                  ? "Full"
                  : "💎 50 Gems"}
              </button>
            </div>

            {/* Free Heart Recharge */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <div className="flex items-center gap-4">
                <span className="text-4xl">✨</span>
                <div>
                  <h2 className="text-base font-black text-[var(--text-primary)]">
                    Practice Heart Recharge
                  </h2>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Free recharge so you can always keep practicing!
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  busy || profile.stats.hearts >= profile.stats.max_hearts
                }
                onClick={() => handleRefill("practice")}
                className="rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {profile.stats.hearts >= profile.stats.max_hearts
                  ? "Full"
                  : "Recharge Free"}
              </button>
            </div>

            {/* Streak Freeze Preview */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5 opacity-80">
              <div className="flex items-center gap-4">
                <span className="text-4xl">🧊</span>
                <div>
                  <h2 className="text-base font-black text-[var(--text-primary)]">
                    Streak Freeze
                  </h2>
                  <p className="text-xs font-bold text-[var(--text-secondary)]">
                    Protects your {profile.stats.current_streak}-day streak for
                    one missed day.
                  </p>
                </div>
              </div>
              <span className="rounded-xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-black uppercase text-[var(--text-muted)]">
                Coming Soon
              </span>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
