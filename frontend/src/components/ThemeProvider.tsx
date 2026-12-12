"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  mounted: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  mounted: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

const STORAGE_KEY = "duo_theme";
const THEME_EVENT = "duo-theme-change";

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "system";
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") {
    return saved;
  }
  return "system";
}

function applyThemeToDom(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  const resolved = mode === "system" ? getSystemTheme() : mode;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.dataset.theme = resolved;
}

function subscribeMounted() {
  return () => {};
}

function subscribeThemeStore(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    applyThemeToDom(readStoredTheme());
    callback();
  };
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
    media.removeEventListener("change", onChange);
  };
}

function getThemeSnapshot(): string {
  const mode = readStoredTheme();
  const resolved = mode === "system" ? getSystemTheme() : mode;
  return `${mode}:${resolved}`;
}

function getThemeServerSnapshot(): string {
  return "system:light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Always matches server during hydration, then reads client preferences cleanly
  const mounted = useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false
  );

  const snapshot = useSyncExternalStore(
    subscribeThemeStore,
    getThemeSnapshot,
    getThemeServerSnapshot
  );

  const [theme, resolvedTheme] = snapshot.split(":") as [
    ThemeMode,
    "light" | "dark"
  ];

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme, resolvedTheme]);

  function setTheme(mode: ThemeMode) {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, mode);
      applyThemeToDom(mode);
      window.dispatchEvent(new Event(THEME_EVENT));
    }
  }

  function toggleTheme() {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
  }

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, mounted, setTheme, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
