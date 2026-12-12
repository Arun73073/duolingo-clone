"use client";

interface UnitIllustrationProps {
  unitOrder: number;
  color: string;
}

export function UnitIllustration({ unitOrder, color }: UnitIllustrationProps) {
  const badges: Record<number, { emoji: string; label: string }> = {
    1: { emoji: "👋", label: "Basics" },
    2: { emoji: "💬", label: "Chat" },
    3: { emoji: "🥐", label: "Food" },
    4: { emoji: "🧳", label: "Travel" },
    5: { emoji: "☀️", label: "Routine" },
    6: { emoji: "🚀", label: "Fluency" },
  };
  const info = badges[unitOrder] || { emoji: "🦉", label: "Learn" };

  return (
    <div
      className="flex flex-col items-center justify-center rounded-3xl border-2 border-[#E5E5E5] bg-white p-4 shadow-sm"
      aria-hidden="true"
    >
      <div
        className="flex h-16 w-16 items-center justify-center rounded-2xl text-3xl shadow-inner"
        style={{ backgroundColor: `${color}22` }}
      >
        {info.emoji}
      </div>
      <span
        className="mt-2 rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-white"
        style={{ backgroundColor: color }}
      >
        {info.label}
      </span>
    </div>
  );
}
