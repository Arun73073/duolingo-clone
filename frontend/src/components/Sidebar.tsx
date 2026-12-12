"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

const SIDEBAR_ITEMS = [
  { href: "/", label: "Learn", icon: "🏠" },
  { href: "/letters", label: "Letters", icon: "क" },
  { href: "/leaderboard", label: "Leaderboards", icon: "🛡️" },
  { href: "/quests", label: "Quests", icon: "🎁" },
  { href: "/shop", label: "Shop", icon: "🏪" },
  { href: "/profile", label: "Profile", icon: "👤" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = pathname === "/settings";

  return (
    <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r-2 border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-6 lg:flex">
      {/* Duolingo-inspired lowercase green logo */}
      <Link href="/" className="mb-7 flex items-center gap-2 px-3">
        <span className="text-[28px] font-black tracking-tight text-[#58CC02]">
          duolingo
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-1.5">
        {SIDEBAR_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3.5 rounded-2xl border-2 px-3.5 py-2.5 text-[13px] font-extrabold uppercase tracking-wider transition ${
                active
                  ? "border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                  : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg text-lg ${
                  item.href === "/letters"
                    ? "bg-[#1CB0F6]/15 font-black text-[#1CB0F6]"
                    : ""
                }`}
              >
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}

        {/* MORE dropdown matching screenshot */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className={`flex w-full items-center gap-3.5 rounded-2xl border-2 px-3.5 py-2.5 text-left text-[13px] font-extrabold uppercase tracking-wider transition ${
              isMoreActive || moreOpen
                ? "border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            }`}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#CE82FF]/20 text-base font-black text-[#CE82FF]">
              •••
            </span>
            <span>More</span>
          </button>

          {moreOpen && (
            <div className="animate-pop-in absolute left-0 right-0 top-14 z-40 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-2.5 shadow-xl">
              <Link
                href="/settings"
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <span>⚙️</span>
                <span>Settings</span>
              </Link>
              <div className="mt-2 border-t border-[var(--border-color)] pt-2">
                <p className="mb-1.5 px-2 text-[10px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                  Theme
                </p>
                <ThemeToggle variant="segmented" />
              </div>
            </div>
          )}
        </div>
      </nav>
    </aside>
  );
}
