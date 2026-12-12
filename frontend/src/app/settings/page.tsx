"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { SoundSettings } from "@/components/SoundSettings";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getUserProfile, updateUserSettings } from "@/lib/api";
import { saveSoundSettingsLocally, SpeechSpeed } from "@/lib/audioManager";
import { UserProfile } from "@/lib/types";

const XP_GOAL_OPTIONS = [
  { xp: 20, label: "Casual", sub: "5 mins / day" },
  { xp: 30, label: "Regular", sub: "10 mins / day" },
  { xp: 50, label: "Serious", sub: "15 mins / day" },
  { xp: 100, label: "Intense", sub: "25 mins / day" },
];

export default function SettingsPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [activeCourseId, setActiveCourseId] = useState<number | null>(null);
  const [dailyGoal, setDailyGoal] = useState(50);

  const [soundEffects, setSoundEffects] = useState(true);
  const [spokenAudio, setSpokenAudio] = useState(true);
  const [autoPronounce, setAutoPronounce] = useState(true);
  const [speechSpeed, setSpeechSpeed] = useState<SpeechSpeed>("normal");

  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [dailyReminder, setDailyReminder] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUserProfile()
      .then((prof) => {
        setProfile(prof);
        setDisplayName(prof.display_name);
        setActiveCourseId(prof.stats.active_course_id);
        setDailyGoal(prof.stats.daily_xp_goal);
        setSoundEffects(prof.stats.sound_effects);
        setSpokenAudio(prof.stats.spoken_audio);
        setAutoPronounce(prof.stats.auto_pronounce);
        setSpeechSpeed(prof.stats.speech_speed === "slow" ? "slow" : "normal");
        setAnimationsEnabled(prof.stats.animations_enabled);
        setDailyReminder(prof.stats.daily_reminder);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load settings")
      )
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedBanner(null);

    try {
      const updated = await updateUserSettings({
        display_name: displayName.trim() || undefined,
        daily_xp_goal: dailyGoal,
        active_course_id: activeCourseId ?? undefined,
        sound_effects: soundEffects,
        spoken_audio: spokenAudio,
        auto_pronounce: autoPronounce,
        speech_speed: speechSpeed,
        animations_enabled: animationsEnabled,
        daily_reminder: dailyReminder,
      });
      setProfile(updated);
      saveSoundSettingsLocally({
        soundEffects,
        spokenAudio,
        autoPronounce,
        speechSpeed,
      });
      setSavedBanner("Settings saved to your profile!");
      setTimeout(() => setSavedBanner(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-black text-[var(--text-primary)]">
          Settings
        </h1>
        <p className="mt-1 text-sm font-bold text-[var(--text-secondary)]">
          Customize appearance, voice pronunciation, sound effects, and your learning goals.
        </p>

        {loading ? (
          <div className="mt-6 space-y-4">
            <div className="h-24 animate-pulse rounded-3xl bg-[var(--bg-subtle)]" />
            <div className="h-40 animate-pulse rounded-3xl bg-[var(--bg-subtle)]" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="mt-6 space-y-6">
            {savedBanner && (
              <div className="animate-pop-in rounded-2xl border-2 border-[#58CC02] bg-[#58CC02]/15 px-4 py-3 text-sm font-extrabold text-[#58CC02]">
                ✓ {savedBanner}
              </div>
            )}

            {error && (
              <div className="rounded-2xl border-2 border-[#FF4B4B] bg-[#FFDFE0] px-4 py-3 text-sm font-extrabold text-[#EA2B2B]">
                {error}
              </div>
            )}

            {/* Theme Selection Section */}
            <div className="rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                Appearance (Theme)
              </h2>
              <p className="mt-0.5 mb-4 text-xs font-bold text-[var(--text-secondary)]">
                Choose Light Mode, Dark Mode, or match your system preference.
              </p>
              <ThemeToggle variant="segmented" />
            </div>

            {/* Sound & Voice Settings Section */}
            <div className="rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <h2 className="mb-4 text-base font-black text-[var(--text-primary)]">
                Sound & Voice Audio
              </h2>
              <SoundSettings
                soundEffects={soundEffects}
                spokenAudio={spokenAudio}
                autoPronounce={autoPronounce}
                speechSpeed={speechSpeed}
                onChangeSoundEffects={setSoundEffects}
                onChangeSpokenAudio={setSpokenAudio}
                onChangeAutoPronounce={setAutoPronounce}
                onChangeSpeechSpeed={setSpeechSpeed}
              />
            </div>

            {/* Profile & Language Course Section */}
            <div className="rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                Profile & Language
              </h2>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={40}
                    className="mt-1.5 w-full rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] px-4 py-3 text-base font-bold text-[var(--text-primary)] outline-none focus:border-[#1CB0F6] focus:bg-[var(--bg-card)]"
                  />
                </div>

                {profile && profile.courses_progress.length > 0 && (
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Active Language Course
                    </label>
                    <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {profile.courses_progress.map((course) => {
                        const selected = activeCourseId === course.id;
                        return (
                          <button
                            key={course.id}
                            type="button"
                            onClick={() => setActiveCourseId(course.id)}
                            className={`flex items-center gap-2.5 rounded-2xl border-2 border-b-4 px-3.5 py-3 text-left transition ${
                              selected
                                ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                                : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                            }`}
                          >
                            <span className="text-2xl">{course.flag_emoji}</span>
                            <div>
                              <p className="text-sm font-black">{course.title}</p>
                              <p className="text-[11px] font-bold opacity-75">
                                From {course.from_language}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Daily XP Goal Section */}
            <div className="rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                Daily XP Goal
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {XP_GOAL_OPTIONS.map((opt) => {
                  const selected = dailyGoal === opt.xp;
                  return (
                    <button
                      key={opt.xp}
                      type="button"
                      onClick={() => setDailyGoal(opt.xp)}
                      className={`rounded-2xl border-2 border-b-4 p-3.5 text-left transition ${
                        selected
                          ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                          : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <p className="text-sm font-black">{opt.label}</p>
                      <p className="text-xs font-extrabold">{opt.xp} XP</p>
                      <p className="mt-1 text-[11px] font-bold opacity-75">
                        {opt.sub}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual & Reminder Preferences */}
            <div className="rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5">
              <h2 className="text-base font-black text-[var(--text-primary)]">
                Display & Reminders
              </h2>
              <div className="mt-4 space-y-4">
                <label className="flex cursor-pointer items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-extrabold text-[var(--text-primary)]">
                      Animations
                    </p>
                    <p className="text-xs font-bold text-[var(--text-secondary)]">
                      Enable floating START bubbles, shakes, and slide-up banners
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={animationsEnabled}
                    onChange={(e) => setAnimationsEnabled(e.target.checked)}
                    className="h-5 w-5 accent-[#58CC02]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-extrabold text-[var(--text-primary)]">
                      Daily Practice Reminders
                    </p>
                    <p className="text-xs font-bold text-[var(--text-secondary)]">
                      Reminder preference placeholder for streak notifications
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={dailyReminder}
                    onChange={(e) => setDailyReminder(e.target.checked)}
                    className="h-5 w-5 accent-[#58CC02]"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] py-3.5 text-sm font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 disabled:opacity-60 sm:w-auto sm:px-10"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>
        )}
      </div>
    </AppShell>
  );
}
