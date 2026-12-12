"use client";

import { useState } from "react";
import { Course, UserStats } from "@/lib/types";
import { ThemeToggle } from "./ThemeToggle";

interface TopStatusBarProps {
  stats: UserStats;
  courses: Course[];
  onSelectCourse: (courseId: number) => void;
  onOpenHearts: () => void;
}

export function TopStatusBar({
  stats,
  courses,
  onSelectCourse,
  onOpenHearts,
}: TopStatusBarProps) {
  const [courseMenuOpen, setCourseMenuOpen] = useState(false);

  const activeCourse =
    courses.find((c) => c.id === stats.active_course_id) || courses[0] || null;

  return (
    <div className="relative flex items-center justify-between gap-2 py-1">
      {/* Course Flag & Info */}
      <button
        type="button"
        onClick={() => setCourseMenuOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 transition hover:bg-[var(--bg-subtle)]"
        title="Switch language course"
      >
        <span className="text-2xl">{activeCourse?.flag_emoji || "🇮🇳"}</span>
        <span className="text-sm font-extrabold text-[var(--text-secondary)]">
          {activeCourse?.language_code.toUpperCase() || "HI"}
        </span>
      </button>

      {/* Streak */}
      <div
        className="flex items-center gap-1 font-extrabold text-[#FF9600]"
        title="Current Streak"
      >
        <span className="text-lg">🔥</span>
        <span className="text-sm">{stats.current_streak}</span>
      </div>

      {/* Gems */}
      <div
        className="flex items-center gap-1 font-extrabold text-[#1CB0F6]"
        title="Gems"
      >
        <span className="text-lg">💎</span>
        <span className="text-sm">{stats.gems}</span>
      </div>

      {/* Hearts */}
      <button
        type="button"
        onClick={onOpenHearts}
        className="flex items-center gap-1 rounded-xl px-2 py-1 font-extrabold text-[#FF4B4B] transition hover:bg-[#FF4B4B]/10"
        title="Manage hearts"
      >
        <span className="text-lg">❤️</span>
        <span className="text-sm">{stats.hearts}</span>
      </button>

      {/* Theme quick toggle */}
      <ThemeToggle variant="pill" />

      {courseMenuOpen && courses.length > 0 && (
        <div className="animate-pop-in absolute left-0 right-0 top-12 z-40 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-2 shadow-xl">
          <p className="px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
            Select Course
          </p>
          {courses.map((course) => {
            const isCurrent = course.id === activeCourse?.id;
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => {
                  setCourseMenuOpen(false);
                  onSelectCourse(course.id);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                  isCurrent
                    ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm font-extrabold">
                  <span className="text-xl">{course.flag_emoji}</span>
                  <span>{course.title}</span>
                </span>
                <span className="text-xs font-bold text-[var(--text-secondary)]">
                  {course.completed_lessons}/{course.total_lessons}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
