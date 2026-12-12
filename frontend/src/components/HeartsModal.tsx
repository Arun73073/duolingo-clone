"use client";

import { useState } from "react";
import { refillHearts } from "@/lib/api";
import { OwlMascot } from "./OwlMascot";

interface HeartsModalProps {
  isOpen: boolean;
  hearts: number;
  maxHearts: number;
  gems: number;
  onClose: () => void;
  onRefilled: (newHearts: number, newGems: number, message: string) => void;
}

export function HeartsModal({
  isOpen,
  hearts,
  maxHearts,
  gems,
  onClose,
  onRefilled,
}: HeartsModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleRefill(method: "gems" | "practice") {
    setLoading(true);
    setError(null);
    try {
      const res = await refillHearts(method);
      onRefilled(res.hearts, res.gems, res.message);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not refill hearts right now."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="animate-pop-in w-full max-w-md rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-6 shadow-xl">
        <div className="flex flex-col items-center text-center">
          <OwlMascot mood={hearts === 0 ? "sad" : "happy"} size={84} />
          <h2 className="mt-3 text-2xl font-extrabold text-[var(--text-primary)]">
            {hearts === 0 ? "You ran out of hearts!" : "Hearts"}
          </h2>
          <p className="mt-1 text-sm font-semibold text-[var(--text-secondary)]">
            {hearts >= maxHearts
              ? "Your hearts are completely full!"
              : `You currently have ${hearts} of ${maxHearts} hearts. Hearts also regenerate 1 every 30 minutes.`}
          </p>

          <div className="my-4 flex items-center gap-2">
            {Array.from({ length: maxHearts }).map((_, idx) => (
              <span
                key={idx}
                className={`text-3xl transition-transform ${
                  idx < hearts ? "scale-100" : "opacity-30 grayscale"
                }`}
              >
                ❤️
              </span>
            ))}
          </div>

          {error && (
            <div className="mb-3 w-full rounded-xl bg-[#FFDFE0] px-4 py-2 text-sm font-bold text-[#EA2B2B]">
              {error}
            </div>
          )}

          {hearts < maxHearts && (
            <div className="mt-2 flex w-full flex-col gap-3">
              <button
                type="button"
                disabled={loading || gems < 50}
                onClick={() => handleRefill("gems")}
                className="flex w-full items-center justify-between rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-5 py-3.5 text-base font-extrabold text-white transition active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Refill All Hearts</span>
                <span className="rounded-xl bg-white/20 px-3 py-1 text-sm">
                  💎 50 Gems
                </span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleRefill("practice")}
                className="flex w-full items-center justify-between rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-5 py-3.5 text-base font-extrabold text-white transition active:translate-y-[2px] active:border-b-2 disabled:opacity-50"
              >
                <span>Free Heart Recharge</span>
                <span className="rounded-xl bg-white/20 px-3 py-1 text-sm">
                  ✨ Free
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-4 w-full rounded-2xl border-2 border-[var(--border-color)] border-b-4 bg-[var(--bg-subtle)] py-3 text-sm font-extrabold uppercase tracking-wide text-[var(--text-secondary)] transition hover:opacity-90 active:translate-y-[2px] active:border-b-2"
          >
            {hearts === 0 ? "Back to Learning Path" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
