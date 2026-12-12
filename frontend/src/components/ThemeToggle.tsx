"use client";

import { ThemeMode, useTheme } from "./ThemeProvider";

interface ThemeToggleProps {
  variant?: "pill" | "segmented";
}

export function ThemeToggle({ variant = "pill" }: ThemeToggleProps) {
  const { theme, resolvedTheme, mounted, setTheme, toggleTheme } = useTheme();

  if (variant === "segmented") {
    const options: { value: ThemeMode; label: string; icon: string }[] = [
      { value: "light", label: "Light", icon: "☀️" },
      { value: "dark", label: "Dark", icon: "🌙" },
      { value: "system", label: "System", icon: "💻" },
    ];

    return (
      <div className="grid grid-cols-3 gap-2.5">
        {options.map((opt) => {
          // Wait until mounted so server & client initial HTML match exactly
          const active = mounted && theme === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setTheme(opt.value)}
              className={`flex items-center justify-center gap-2 rounded-2xl border-2 border-b-4 px-3 py-3 text-sm font-extrabold transition active:translate-y-[2px] active:border-b-2 ${
                active
                  ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                  : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <span>{opt.icon}</span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  // Render a consistent neutral state before hydration completes
  const icon = mounted ? (resolvedTheme === "dark" ? "🌙" : "☀️") : "🌗";
  const label = mounted ? (resolvedTheme === "dark" ? "Dark" : "Light") : "Theme";
  const title = mounted
    ? `Switch to ${resolvedTheme === "dark" ? "Light" : "Dark"} mode`
    : "Toggle color theme";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={title}
      aria-label="Toggle color theme"
      className="flex items-center gap-1.5 rounded-xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-extrabold text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
    >
      <span>{icon}</span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
