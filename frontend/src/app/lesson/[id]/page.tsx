"use client";

import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { HeartsModal } from "@/components/HeartsModal";
import { OwlMascot } from "@/components/OwlMascot";
import { SoundSettings } from "@/components/SoundSettings";
import { SpeakerButton } from "@/components/SpeakerButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  ApiError,
  checkSinglePair,
  completeLesson,
  getUserProfile,
  startLesson,
  submitExerciseAnswer,
  updateUserSettings,
} from "@/lib/api";
import {
  detectExerciseSpeechLang,
  detectOptionSpeechLang,
  formatBlankForSpeech,
  mapCourseCodeToSpeechLang,
  playSfx,
  refreshCloudTtsStatus,
  resolveSpeechLang,
  saveSoundSettingsLocally,
  SpeechSpeed,
  speakText,
  stopSpeech,
} from "@/lib/audioManager";
import {
  CompleteLessonResponse,
  ExercisePublic,
  LessonStartResponse,
  SubmitAnswerResponse,
} from "@/lib/types";

const EXERCISE_LABELS: Record<ExercisePublic["exercise_type"], string> = {
  multiple_choice: "Multiple Choice",
  word_bank: "Translate Using Word Bank",
  match_pairs: "Match Pairs",
  fill_blank: "Fill in the Blank",
  type_answer: "Type Your Answer",
};

function getLangDisplayBadge(lang: string): string {
  switch (lang) {
    case "hi-IN":
      return "🇮🇳 Hindi";
    case "es-ES":
      return "🇪🇸 Spanish";
    case "fr-FR":
      return "🇫🇷 French";
    default:
      return "🇬🇧 English (UK)";
  }
}

function LessonPlayerContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const lessonId = Number(params.id);

  const [lessonData, setLessonData] = useState<LessonStartResponse | null>(
    null
  );
  const [soundEffects, setSoundEffects] = useState(true);
  const [spokenAudio, setSpokenAudio] = useState(true);
  const [autoPronounce, setAutoPronounce] = useState(true);
  const [speechSpeed, setSpeechSpeed] = useState<SpeechSpeed>("normal");
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [courseLangCode, setCourseLangCode] = useState("hi");

  const [ttsEngineLabel, setTtsEngineLabel] = useState<string>(
    "Checking voice engine..."
  );
  const [cloudTtsConfigured, setCloudTtsConfigured] = useState<boolean>(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [soundPopoverOpen, setSoundPopoverOpen] = useState(false);

  const [userGems, setUserGems] = useState(100);
  const [hearts, setHearts] = useState(5);
  const [maxHearts, setMaxHearts] = useState(5);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [outOfHeartsModal, setOutOfHeartsModal] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<SubmitAnswerResponse | null>(null);
  const [heartShake, setHeartShake] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Prevent unnecessary auto-pronunciation repeats on component re-renders
  const lastAutoSpokenExerciseIdRef = useRef<number | null>(null);

  // Per-exercise input state
  const [selectedChoice, setSelectedChoice] = useState<string>("");
  const [selectedWordIndices, setSelectedWordIndices] = useState<number[]>([]);
  const [typedAnswer, setTypedAnswer] = useState<string>("");

  // Match pairs state
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [wrongPairFlash, setWrongPairFlash] = useState<{
    left: string;
    right: string;
  } | null>(null);

  const [completionSummary, setCompletionSummary] =
    useState<CompleteLessonResponse | null>(null);

  function applyProfileAudioPrefs(
    profile: Awaited<ReturnType<typeof getUserProfile>>
  ) {
    setSoundEffects(profile.stats.sound_effects);
    setSpokenAudio(profile.stats.spoken_audio);
    setAutoPronounce(profile.stats.auto_pronounce);
    setSpeechSpeed(profile.stats.speech_speed === "slow" ? "slow" : "normal");
    setAnimationsEnabled(profile.stats.animations_enabled);
    setUserGems(profile.stats.gems);
    setHearts(profile.stats.hearts);
    setMaxHearts(profile.stats.max_hearts);

    saveSoundSettingsLocally({
      soundEffects: profile.stats.sound_effects,
      spokenAudio: profile.stats.spoken_audio,
      autoPronounce: profile.stats.auto_pronounce,
      speechSpeed: profile.stats.speech_speed === "slow" ? "slow" : "normal",
    });

    const activeCourse = profile.courses_progress.find(
      (c) => c.id === profile.stats.active_course_id
    );
    if (activeCourse?.language_code) {
      setCourseLangCode(activeCourse.language_code);
    }
  }

  async function initLesson() {
    setLoading(true);
    setLoadError(null);
    lastAutoSpokenExerciseIdRef.current = null;
    try {
      const [profile, ttsInfo] = await Promise.all([
        getUserProfile(),
        refreshCloudTtsStatus(),
      ]);
      applyProfileAudioPrefs(profile);
      setCloudTtsConfigured(ttsInfo.configured);
      setTtsEngineLabel(
        ttsInfo.hindiAvailable
          ? `Free Voice (${ttsInfo.englishVoice} • ${ttsInfo.hindiVoice || "hi-IN"})`
          : `Browser Only (${ttsInfo.englishVoice} • No hi-IN installed)`
      );

      const started = await startLesson(lessonId);
      setLessonData(started);
      if (started.course_language_code) {
        setCourseLangCode(started.course_language_code);
      }
      setHearts(started.hearts);
      setMaxHearts(started.max_hearts);
      setCurrentIndex(0);
    } catch (err) {
      if (err instanceof ApiError && err.code === "OUT_OF_HEARTS") {
        setOutOfHeartsModal(true);
      } else {
        setLoadError(
          err instanceof Error ? err.message : "Could not load this lesson."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (Number.isNaN(lessonId)) return;
    let active = true;
    lastAutoSpokenExerciseIdRef.current = null;

    Promise.all([getUserProfile(), refreshCloudTtsStatus()])
      .then(([profile, ttsInfo]) => {
        if (!active) return null;
        applyProfileAudioPrefs(profile);
        setCloudTtsConfigured(ttsInfo.configured);
        setTtsEngineLabel(
          ttsInfo.hindiAvailable
            ? `Free Voice (${ttsInfo.englishVoice} • ${ttsInfo.hindiVoice || "hi-IN"})`
            : `Browser Only (${ttsInfo.englishVoice} • No hi-IN installed)`
        );
        return startLesson(lessonId);
      })
      .then((started) => {
        if (!active || !started) return;
        setLessonData(started);
        if (started.course_language_code) {
          setCourseLangCode(started.course_language_code);
        }
        setHearts(started.hearts);
        setMaxHearts(started.max_hearts);
        setCurrentIndex(0);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.code === "OUT_OF_HEARTS") {
          setOutOfHeartsModal(true);
        } else {
          setLoadError(
            err instanceof Error ? err.message : "Could not load this lesson."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopSpeech();
    };
  }, [lessonId]);

  const exercises: ExercisePublic[] = lessonData?.exercises ?? [];
  const currentExercise = exercises[currentIndex] ?? null;

  // Automatic question pronunciation once per newly displayed exercise
  useEffect(() => {
    if (!currentExercise || completionSummary) return;
    if (lastAutoSpokenExerciseIdRef.current === currentExercise.id) return;

    stopSpeech();
    lastAutoSpokenExerciseIdRef.current = currentExercise.id;

    if (!spokenAudio || !autoPronounce) return;
    if (currentExercise.exercise_type === "match_pairs") return;

    const targetLocale =
      lessonData?.target_locale || mapCourseCodeToSpeechLang(courseLangCode);
    const rawText = currentExercise.question_text || currentExercise.prompt;
    const textToSpeak = formatBlankForSpeech(rawText, targetLocale);

    if (!textToSpeak.trim()) return;

    const explicitQuestionLang = currentExercise.question_text
      ? currentExercise.question_lang
      : currentExercise.prompt_lang;
    const lang = resolveSpeechLang(
      textToSpeak,
      explicitQuestionLang,
      detectExerciseSpeechLang(
        textToSpeak,
        courseLangCode,
        currentExercise.prompt
      )
    );

    const timer = setTimeout(() => {
      speakText(textToSpeak, {
        lang,
        speed: speechSpeed,
        spokenAudioEnabled: spokenAudio,
        isAuto: true,
        mixedTargetLang: targetLocale,
        onAutoplayBlocked: () => setAutoplayBlocked(true),
      });
    }, 200);

    return () => {
      clearTimeout(timer);
    };
  }, [
    currentExercise,
    completionSummary,
    spokenAudio,
    autoPronounce,
    speechSpeed,
    courseLangCode,
    lessonData?.target_locale,
  ]);

  function persistAudioPrefs(next: {
    soundEffects: boolean;
    spokenAudio: boolean;
    autoPronounce: boolean;
    speechSpeed: SpeechSpeed;
  }) {
    saveSoundSettingsLocally(next);
    updateUserSettings({
      sound_effects: next.soundEffects,
      spoken_audio: next.spokenAudio,
      auto_pronounce: next.autoPronounce,
      speech_speed: next.speechSpeed,
    }).catch(() => {});
  }

  function resetExerciseInputs() {
    stopSpeech();
    setSelectedChoice("");
    setSelectedWordIndices([]);
    setTypedAnswer("");
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedPairs({});
    setWrongPairFlash(null);
    setFeedback(null);
    setShowHint(false);
  }

  function hasReadyAnswer(): boolean {
    if (!currentExercise) return false;
    switch (currentExercise.exercise_type) {
      case "multiple_choice":
      case "fill_blank":
        return selectedChoice.trim().length > 0;
      case "word_bank":
        return selectedWordIndices.length > 0;
      case "type_answer":
        return typedAnswer.trim().length > 0;
      case "match_pairs": {
        const pairData = currentExercise.options as {
          left: string[];
          right: string[];
        } | null;
        return (
          !!pairData &&
          Object.keys(matchedPairs).length === pairData.left.length
        );
      }
      default:
        return false;
    }
  }

  async function handleCheckAnswer() {
    if (!lessonData || !currentExercise || submitting || feedback) return;

    let userAnswer: string | Record<string, string> = "";
    if (
      currentExercise.exercise_type === "multiple_choice" ||
      currentExercise.exercise_type === "fill_blank"
    ) {
      userAnswer = selectedChoice;
    } else if (currentExercise.exercise_type === "word_bank") {
      const bank = (currentExercise.options as string[]) || [];
      userAnswer = selectedWordIndices.map((idx) => bank[idx]).join(" ");
    } else if (currentExercise.exercise_type === "type_answer") {
      userAnswer = typedAnswer;
    } else if (currentExercise.exercise_type === "match_pairs") {
      userAnswer = matchedPairs;
    }

    setSubmitting(true);
    try {
      const res = await submitExerciseAnswer(
        lessonData.attempt_id,
        currentExercise.id,
        userAnswer
      );
      setFeedback(res);

      if (res.hearts_remaining < hearts) {
        setHeartShake(true);
        setTimeout(() => setHeartShake(false), 450);
      }
      setHearts(res.hearts_remaining);

      if (res.is_correct) {
        playSfx("correct", soundEffects);
      } else {
        playSfx("incorrect", soundEffects);
      }

      if (res.out_of_hearts) {
        setOutOfHeartsModal(true);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "OUT_OF_HEARTS") {
        setOutOfHeartsModal(true);
      } else {
        setLoadError(
          err instanceof Error ? err.message : "Could not check your answer."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePairAttempt(left: string, right: string) {
    if (!lessonData || !currentExercise || submitting || feedback) return;
    setSubmitting(true);
    try {
      const res = await checkSinglePair(
        lessonData.attempt_id,
        currentExercise.id,
        left,
        right
      );

      if (res.is_match) {
        playSfx("correct", soundEffects);
        const nextMatched = { ...matchedPairs, [left]: right };
        setMatchedPairs(nextMatched);
        setSelectedLeft(null);
        setSelectedRight(null);

        const pairData = currentExercise.options as {
          left: string[];
          right: string[];
        };
        if (Object.keys(nextMatched).length === pairData.left.length) {
          const finalRes = await submitExerciseAnswer(
            lessonData.attempt_id,
            currentExercise.id,
            nextMatched
          );
          setFeedback(finalRes);
        }
      } else {
        playSfx("incorrect", soundEffects);
        setWrongPairFlash({ left, right });
        setHeartShake(true);
        setHearts(res.hearts_remaining);
        setTimeout(() => {
          setWrongPairFlash(null);
          setSelectedLeft(null);
          setSelectedRight(null);
          setHeartShake(false);
        }, 500);

        if (res.out_of_hearts) {
          setOutOfHeartsModal(true);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "OUT_OF_HEARTS") {
        setOutOfHeartsModal(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function onTapLeftPair(item: string, idx: number) {
    if (matchedPairs[item] || wrongPairFlash) return;
    if (spokenAudio) {
      setAutoplayBlocked(false);
      const pairLangs =
        currentExercise?.options_lang &&
        !Array.isArray(currentExercise.options_lang)
          ? currentExercise.options_lang.left
          : undefined;
      const lang = resolveSpeechLang(
        item,
        pairLangs?.[idx],
        mapCourseCodeToSpeechLang(courseLangCode)
      );
      speakText(item, {
        lang,
        speed: speechSpeed,
        spokenAudioEnabled: spokenAudio,
      });
    }
    setSelectedLeft(item);
    if (selectedRight) {
      handlePairAttempt(item, selectedRight);
    }
  }

  function onTapRightPair(item: string, idx: number) {
    const alreadyUsed = Object.values(matchedPairs).includes(item);
    if (alreadyUsed || wrongPairFlash) return;
    if (spokenAudio) {
      setAutoplayBlocked(false);
      const pairLangs =
        currentExercise?.options_lang &&
        !Array.isArray(currentExercise.options_lang)
          ? currentExercise.options_lang.right
          : undefined;
      const lang = resolveSpeechLang(item, pairLangs?.[idx], "en-GB");
      speakText(item, {
        lang,
        speed: speechSpeed,
        spokenAudioEnabled: spokenAudio,
      });
    }
    setSelectedRight(item);
    if (selectedLeft) {
      handlePairAttempt(selectedLeft, item);
    }
  }

  async function handleContinue() {
    if (!lessonData) return;
    stopSpeech();
    if (hearts <= 0) {
      setOutOfHeartsModal(true);
      return;
    }

    if (currentIndex + 1 < exercises.length) {
      setCurrentIndex((prev) => prev + 1);
      resetExerciseInputs();
      return;
    }

    setSubmitting(true);
    try {
      const summary = await completeLesson(lessonData.attempt_id);
      if (summary.newly_unlocked_achievements.length > 0) {
        playSfx("achievement", soundEffects);
      } else {
        playSfx("complete", soundEffects);
      }
      setCompletionSummary(summary);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not complete lesson."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Keyboard shortcuts: 1-4 for multiple choice, Enter to check or continue
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        !currentExercise ||
        completionSummary ||
        outOfHeartsModal ||
        showExitConfirm
      ) {
        return;
      }
      if (
        currentExercise.exercise_type === "multiple_choice" &&
        !feedback &&
        ["1", "2", "3", "4"].includes(e.key)
      ) {
        const opts = (currentExercise.options as string[]) || [];
        const picked = opts[Number(e.key) - 1];
        if (picked) setSelectedChoice(picked);
      } else if (e.key === "Enter" && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "TEXTAREA" && !feedback) return;
        if (feedback && !submitting) {
          e.preventDefault();
          handleContinue();
        } else if (!feedback && hasReadyAnswer() && !submitting) {
          e.preventDefault();
          handleCheckAnswer();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] p-6">
        <OwlMascot mood="thinking" size={88} className="animate-bounce" />
        <p className="mt-4 text-lg font-extrabold text-[var(--text-secondary)]">
          Preparing your lesson...
        </p>
      </div>
    );
  }

  if (loadError && !lessonData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] p-6 text-center">
        <OwlMascot mood="sad" size={88} />
        <h1 className="mt-4 text-2xl font-black text-[var(--text-primary)]">
          Cannot open lesson
        </h1>
        <p className="mt-2 max-w-md text-sm font-bold text-[var(--text-secondary)]">
          {loadError}
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-6 rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-8 py-3 text-sm font-extrabold uppercase text-white"
        >
          Back to Learning Path
        </button>
      </div>
    );
  }

  if (completionSummary) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] px-4 py-10">
        <div className="animate-pop-in w-full max-w-lg text-center">
          <div className="mb-2 text-4xl">🎉 ✨ 🦉</div>
          <OwlMascot mood="cheering" size={110} className="mx-auto" />
          <h1 className="mt-4 text-3xl font-black text-[#FFC800]">
            Lesson complete!
          </h1>
          <p className="mt-1 text-base font-bold text-[var(--text-secondary)]">
            {lessonData?.skill_title} — {lessonData?.lesson_title}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border-2 border-[#FFC800] bg-[#FFC800]/15 p-4">
              <p className="text-xs font-extrabold uppercase text-[#CC8B00]">
                Total XP
              </p>
              <p className="mt-1 text-2xl font-black text-[#FFC800]">
                +{completionSummary.xp_earned}
              </p>
              {completionSummary.accuracy_bonus_xp > 0 && (
                <p className="mt-0.5 text-[11px] font-extrabold text-[#58CC02]">
                  +{completionSummary.accuracy_bonus_xp} Perfect!
                </p>
              )}
            </div>

            <div className="rounded-2xl border-2 border-[#58CC02] bg-[#58CC02]/15 p-4">
              <p className="text-xs font-extrabold uppercase text-[#58CC02]">
                Accuracy
              </p>
              <p className="mt-1 text-2xl font-black text-[#58CC02]">
                {completionSummary.accuracy}%
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-[#58CC02]">
                {completionSummary.mistakes_count === 0
                  ? "Flawless!"
                  : `${completionSummary.mistakes_count} mistake(s)`}
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#FF9600] bg-[#FF9600]/15 p-4">
              <p className="text-xs font-extrabold uppercase text-[#FF9600]">
                Streak
              </p>
              <p className="mt-1 text-2xl font-black text-[#FF9600]">
                🔥 {completionSummary.current_streak}
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-[#FF9600]">
                +{completionSummary.gems_earned} Gems 💎
              </p>
            </div>
          </div>

          {completionSummary.unit_completed && (
            <div className="mt-4 rounded-2xl border-2 border-[#FFC800] bg-[#FFC800]/15 p-4 text-sm font-black text-[#FFC800]">
              🏆 Unit Completed! Every skill in this unit is now mastered!
            </div>
          )}

          {completionSummary.unlocked_next_skill_title && (
            <div className="mt-4 rounded-2xl border-2 border-[#1CB0F6] bg-[var(--nav-active-bg)] p-4 text-sm font-extrabold text-[var(--nav-active-text)]">
              🔓 New Skill Unlocked: {completionSummary.unlocked_next_skill_title}!
            </div>
          )}

          {completionSummary.newly_unlocked_achievements.length > 0 && (
            <div className="mt-4 space-y-2">
              {completionSummary.newly_unlocked_achievements.map((ach) => (
                <div
                  key={ach.id}
                  className="flex items-center gap-3 rounded-2xl border-2 border-[#CE82FF] bg-[#CE82FF]/15 px-4 py-3 text-left"
                >
                  <span className="text-2xl">{ach.icon}</span>
                  <div>
                    <p className="text-xs font-black uppercase text-[#CE82FF]">
                      Achievement Unlocked!
                    </p>
                    <p className="text-sm font-extrabold text-[var(--text-primary)]">
                      {ach.title} — {ach.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-8 w-full rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] py-4 text-base font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2"
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  const progressPercent =
    exercises.length > 0
      ? Math.round(
          ((currentIndex + (feedback ? 1 : 0)) / exercises.length) * 100
        )
      : 0;

  const targetCourseSpeechLang =
    lessonData?.target_locale || mapCourseCodeToSpeechLang(courseLangCode);
  const questionSpeechText = currentExercise?.question_text
    ? formatBlankForSpeech(
        currentExercise.question_text,
        targetCourseSpeechLang
      )
    : "";
  const questionSpeechLang = currentExercise
    ? resolveSpeechLang(
        questionSpeechText || currentExercise.prompt,
        currentExercise.question_text
          ? currentExercise.question_lang
          : currentExercise.prompt_lang,
        detectExerciseSpeechLang(
          questionSpeechText || currentExercise.prompt,
          courseLangCode,
          currentExercise.prompt
        )
      )
    : "en-GB";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* A. Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[var(--border-color)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            aria-label="Exit lesson"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl font-black text-[var(--text-muted)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            ✕
          </button>

          {/* Smooth Progress Bar */}
          <div className="flex flex-1 items-center gap-3">
            <div className="relative h-4 flex-1 overflow-hidden rounded-full bg-[var(--border-color)]">
              <div
                className="h-full rounded-full bg-[#58CC02] transition-all duration-500"
                style={{ width: `${Math.max(4, progressPercent)}%` }}
              >
                <div className="mx-2 mt-1 h-1 rounded-full bg-white/30" />
              </div>
            </div>
            <span className="hidden text-xs font-black text-[var(--text-secondary)] sm:inline">
              {currentIndex + 1}/{exercises.length}
            </span>
          </div>

          {/* Sound Settings Button + Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSoundPopoverOpen((v) => !v)}
              title="Audio & Pronunciation Settings"
              className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold transition ${
                soundPopoverOpen
                  ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                  : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <span>{spokenAudio ? "🔊" : "🔇"}</span>
              <span className="hidden sm:inline">Audio</span>
            </button>

            {soundPopoverOpen && (
              <div className="animate-pop-in absolute right-0 top-12 z-40 w-80 rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-4 shadow-2xl sm:w-96">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-black text-[var(--text-primary)]">
                    Lesson Sound Settings
                  </p>
                  <button
                    type="button"
                    onClick={() => setSoundPopoverOpen(false)}
                    className="rounded-lg px-2 py-0.5 text-xs font-black text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  >
                    ✕
                  </button>
                </div>
                <SoundSettings
                  soundEffects={soundEffects}
                  spokenAudio={spokenAudio}
                  autoPronounce={autoPronounce}
                  speechSpeed={speechSpeed}
                  onChangeSoundEffects={(val) => {
                    setSoundEffects(val);
                    persistAudioPrefs({
                      soundEffects: val,
                      spokenAudio,
                      autoPronounce,
                      speechSpeed,
                    });
                  }}
                  onChangeSpokenAudio={(val) => {
                    setSpokenAudio(val);
                    if (!val) stopSpeech();
                    persistAudioPrefs({
                      soundEffects,
                      spokenAudio: val,
                      autoPronounce,
                      speechSpeed,
                    });
                  }}
                  onChangeAutoPronounce={(val) => {
                    setAutoPronounce(val);
                    persistAudioPrefs({
                      soundEffects,
                      spokenAudio,
                      autoPronounce: val,
                      speechSpeed,
                    });
                  }}
                  onChangeSpeechSpeed={(val) => {
                    setSpeechSpeed(val);
                    persistAudioPrefs({
                      soundEffects,
                      spokenAudio,
                      autoPronounce,
                      speechSpeed: val,
                    });
                  }}
                />
              </div>
            )}
          </div>

          <ThemeToggle variant="pill" />

          {/* Hearts Counter */}
          <div
            className={`flex items-center gap-1.5 rounded-xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-1 text-base font-black text-[#FF4B4B] ${
              heartShake && animationsEnabled
                ? "animate-shake border-[#FF4B4B] bg-[#FF4B4B]/15"
                : ""
            }`}
          >
            <span className="text-lg">❤️</span>
            <span>{hearts}</span>
          </div>
        </div>
      </header>

      {/* Main Exercise Area — compact, balanced spacing without huge empty voids */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        {/* Autoplay blocked unlock prompt (honest browser policy handling) */}
        {autoplayBlocked && spokenAudio && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#1CB0F6] bg-[var(--nav-active-bg)] px-4 py-2.5">
            <p className="text-xs font-extrabold text-[var(--nav-active-text)]">
              🔇 Browser blocked automatic voice playback on page load. Tap to enable &amp; hear this question:
            </p>
            <button
              type="button"
              onClick={() => {
                setAutoplayBlocked(false);
                if (currentExercise) {
                  const text = formatBlankForSpeech(
                    currentExercise.question_text || currentExercise.prompt,
                    targetCourseSpeechLang
                  );
                  speakText(text, {
                    lang: questionSpeechLang,
                    speed: speechSpeed,
                    spokenAudioEnabled: spokenAudio,
                  });
                }
              }}
              className="rounded-xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] px-3.5 py-1.5 text-xs font-black uppercase text-white active:translate-y-[1px]"
            >
              🔊 Enable Voice
            </button>
          </div>
        )}

        {/* Voice Engine Notice */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--text-secondary)]">
          <div className="flex items-center gap-2">
            <span>
              {lessonData?.skill_title} • {lessonData?.lesson_title}
            </span>
            {lessonData && (
              <SpeakerButton
                text={`${lessonData.skill_title}. ${lessonData.lesson_title}`}
                lang="en-GB"
                spokenAudioEnabled={spokenAudio}
                speechSpeed={speechSpeed}
                size="sm"
              />
            )}
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
              cloudTtsConfigured
                ? "bg-[#58CC02]/15 text-[#58CC02]"
                : "border border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
            title={
              cloudTtsConfigured
                ? "100% Free browser SpeechSynthesis + local macOS voice (no paid APIs)"
                : "Free browser Web Speech API active"
            }
          >
            🎙️ {ttsEngineLabel}
          </span>
        </div>

        {currentExercise && (
          <div
            key={currentExercise.id}
            className={`rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-5 shadow-sm sm:p-7 ${
              animationsEnabled ? "animate-pop-in" : ""
            }`}
          >
            {/* B. Question Section */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-xl bg-[#58CC02]/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-[#58CC02]">
                {EXERCISE_LABELS[currentExercise.exercise_type]}
              </span>
              <span className="text-xs font-extrabold text-[var(--text-muted)]">
                Question {currentIndex + 1} of {exercises.length}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <h1 className="text-2xl font-black leading-snug text-[var(--text-primary)] sm:text-3xl">
                {currentExercise.prompt}
              </h1>
              <SpeakerButton
                text={currentExercise.prompt}
                lang={resolveSpeechLang(
                  currentExercise.prompt,
                  currentExercise.prompt_lang,
                  "en-GB"
                )}
                mixedTargetLang={targetCourseSpeechLang}
                spokenAudioEnabled={spokenAudio}
                speechSpeed={speechSpeed}
              />
            </div>

            {/* C. Target Word / Sentence Card */}
            {currentExercise.question_text &&
              currentExercise.exercise_type !== "fill_blank" && (
                <div className="mt-5 flex flex-col items-center gap-4 rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 transition hover:border-[var(--border-strong)] sm:flex-row sm:p-5">
                  <OwlMascot
                    mood={
                      feedback
                        ? feedback.is_correct
                          ? "cheering"
                          : "sad"
                        : "happy"
                    }
                    size={76}
                    className="shrink-0"
                  />

                  <div className="flex w-full flex-1 items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-3.5 shadow-xs">
                    <div className="flex items-center gap-3.5">
                      <SpeakerButton
                        text={questionSpeechText}
                        lang={questionSpeechLang}
                        spokenAudioEnabled={spokenAudio}
                        speechSpeed={speechSpeed}
                      />
                      <div>
                        <span className="inline-block rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[var(--text-secondary)]">
                          {getLangDisplayBadge(questionSpeechLang)}
                        </span>
                        <p className="mt-1 text-xl font-black text-[var(--text-primary)] sm:text-2xl">
                          {currentExercise.question_text}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            {/* D. Answer Options */}
            {/* 1. MULTIPLE CHOICE */}
            {currentExercise.exercise_type === "multiple_choice" && (
              <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {((currentExercise.options as string[]) || []).map(
                  (option, idx) => {
                    const isSelected = selectedChoice === option;
                    const correctStr =
                      typeof feedback?.correct_answer === "string"
                        ? feedback.correct_answer
                        : null;
                    const isCorrectCard =
                      !!feedback && correctStr === option;
                    const isWrongSelected =
                      !!feedback && !feedback.is_correct && isSelected;

                    const explicitList = Array.isArray(
                      currentExercise.options_lang
                    )
                      ? currentExercise.options_lang
                      : undefined;
                    const optionLang = detectOptionSpeechLang(
                      option,
                      questionSpeechLang,
                      targetCourseSpeechLang,
                      explicitList?.[idx]
                    );

                    const cardClasses = isCorrectCard
                      ? "border-[#58CC02] bg-[#58CC02]/15 text-[#58CC02]"
                      : isWrongSelected
                      ? "border-[#FF4B4B] bg-[#FF4B4B]/15 text-[#FF4B4B]"
                      : isSelected
                      ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                      : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]";

                    return (
                      <div
                        key={option}
                        className={`flex min-h-[70px] items-center justify-between gap-2 rounded-2xl border-2 border-b-4 px-4 py-3 transition ${cardClasses}`}
                      >
                        <button
                          type="button"
                          disabled={!!feedback}
                          onClick={() => setSelectedChoice(option)}
                          className="flex h-full flex-1 items-center gap-3 text-left text-base font-extrabold sm:text-lg"
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 text-xs font-black ${
                              isCorrectCard
                                ? "border-[#58CC02] bg-[#58CC02] text-white"
                                : isWrongSelected
                                ? "border-[#FF4B4B] bg-[#FF4B4B] text-white"
                                : isSelected
                                ? "border-[#1CB0F6] bg-[var(--bg-card)] text-[#1CB0F6]"
                                : "border-[var(--border-color)] text-[var(--text-muted)]"
                            }`}
                          >
                            {isCorrectCard
                              ? "✓"
                              : isWrongSelected
                              ? "✕"
                              : idx + 1}
                          </span>
                          <span>{option}</span>
                        </button>

                        <SpeakerButton
                          text={option}
                          lang={optionLang}
                          spokenAudioEnabled={spokenAudio}
                          speechSpeed={speechSpeed}
                          size="sm"
                        />
                      </div>
                    );
                  }
                )}
              </div>
            )}

            {/* 2. TRANSLATE USING WORD BANK */}
            {currentExercise.exercise_type === "word_bank" &&
              (() => {
                const bank = (currentExercise.options as string[]) || [];
                const builtSentence = selectedWordIndices
                  .map((i) => bank[i])
                  .join(" ");
                return (
                  <div className="mt-6">
                    <div className="flex min-h-[88px] items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] p-4">
                      {selectedWordIndices.length === 0 ? (
                        <p className="text-sm font-bold text-[var(--text-muted)]">
                          Tap word tiles below to construct your translation...
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {selectedWordIndices.map((bankIdx) => (
                            <button
                              key={`chosen-${bankIdx}`}
                              type="button"
                              disabled={!!feedback}
                              onClick={() =>
                                setSelectedWordIndices((prev) =>
                                  prev.filter((i) => i !== bankIdx)
                                )
                              }
                              className="rounded-xl border-2 border-[#1CB0F6] border-b-4 bg-[var(--bg-card)] px-4 py-2 text-base font-extrabold text-[var(--nav-active-text)] transition active:translate-y-[1px]"
                            >
                              {bank[bankIdx]}
                            </button>
                          ))}
                        </div>
                      )}

                      {builtSentence && (
                        <SpeakerButton
                          text={builtSentence}
                          lang={resolveSpeechLang(
                            builtSentence,
                            currentExercise.correct_answer_lang,
                            detectOptionSpeechLang(
                              builtSentence,
                              questionSpeechLang,
                              targetCourseSpeechLang
                            )
                          )}
                          spokenAudioEnabled={spokenAudio}
                          speechSpeed={speechSpeed}
                          size="sm"
                        />
                      )}
                    </div>

                    <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                      {bank.map((word, idx) => {
                        const isUsed = selectedWordIndices.includes(idx);
                        const explicitBankLangs = Array.isArray(
                          currentExercise.options_lang
                        )
                          ? currentExercise.options_lang
                          : undefined;
                        return (
                          <button
                            key={`bank-${idx}-${word}`}
                            type="button"
                            disabled={isUsed || !!feedback}
                            onClick={() => {
                              setSelectedWordIndices((prev) => [...prev, idx]);
                              if (spokenAudio) {
                                speakText(word, {
                                  lang: detectOptionSpeechLang(
                                    word,
                                    questionSpeechLang,
                                    targetCourseSpeechLang,
                                    explicitBankLangs?.[idx]
                                  ),
                                  speed: speechSpeed,
                                  spokenAudioEnabled: spokenAudio,
                                });
                              }
                            }}
                            className={`rounded-xl border-2 border-b-4 px-4 py-2.5 text-base font-extrabold transition ${
                              isUsed
                                ? "border-[var(--border-color)] bg-[var(--border-color)] text-transparent select-none"
                                : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] active:translate-y-[2px] active:border-b-2"
                            }`}
                          >
                            {word}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            {/* 3. MATCH PAIRS */}
            {currentExercise.exercise_type === "match_pairs" &&
              (() => {
                const pairData = currentExercise.options as {
                  left: string[];
                  right: string[];
                };
                const usedRights = new Set(Object.values(matchedPairs));

                return (
                  <div className="mt-6 grid grid-cols-2 gap-4">
                    <div className="space-y-3">
                      {pairData.left.map((item, idx) => {
                        const isMatched = !!matchedPairs[item];
                        const isSelected = selectedLeft === item;
                        const isWrong = wrongPairFlash?.left === item;

                        return (
                          <button
                            key={item}
                            type="button"
                            disabled={isMatched || submitting || !!feedback}
                            onClick={() => onTapLeftPair(item, idx)}
                            className={`flex min-h-[60px] w-full items-center justify-between gap-2 rounded-2xl border-2 border-b-4 px-4 py-3 text-left text-base font-extrabold transition ${
                              isWrong
                                ? "animate-shake border-[#FF4B4B] bg-[#FFDFE0] text-[#EA2B2B]"
                                : isMatched
                                ? "border-[#58CC02] bg-[#58CC02]/20 text-[#58CC02] opacity-75"
                                : isSelected
                                ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                                : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                            }`}
                          >
                            <span>{item}</span>
                            <span className="text-xs opacity-60" aria-hidden>
                              🔊
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3">
                      {pairData.right.map((item, idx) => {
                        const isMatched = usedRights.has(item);
                        const isSelected = selectedRight === item;
                        const isWrong = wrongPairFlash?.right === item;

                        return (
                          <button
                            key={item}
                            type="button"
                            disabled={isMatched || submitting || !!feedback}
                            onClick={() => onTapRightPair(item, idx)}
                            className={`flex min-h-[60px] w-full items-center justify-between gap-2 rounded-2xl border-2 border-b-4 px-4 py-3 text-left text-base font-extrabold transition ${
                              isWrong
                                ? "animate-shake border-[#FF4B4B] bg-[#FFDFE0] text-[#EA2B2B]"
                                : isMatched
                                ? "border-[#58CC02] bg-[#58CC02]/20 text-[#58CC02] opacity-75"
                                : isSelected
                                ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                                : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                            }`}
                          >
                            <span>{item}</span>
                            <span className="text-xs opacity-60" aria-hidden>
                              🔊
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            {/* 4. FILL IN THE BLANK */}
            {currentExercise.exercise_type === "fill_blank" &&
              (() => {
                const parts = (currentExercise.question_text || "___").split(
                  "___"
                );
                const gapFill =
                  selectedChoice ||
                  (targetCourseSpeechLang !== "en-GB" ? " , " : "blank");
                const fullSentence = `${parts[0]}${gapFill}${parts[1] || ""}`;
                const fullSentenceLang = resolveSpeechLang(
                  fullSentence,
                  currentExercise.question_lang,
                  targetCourseSpeechLang
                );
                const explicitBlankOpts = Array.isArray(
                  currentExercise.options_lang
                )
                  ? currentExercise.options_lang
                  : undefined;
                return (
                  <div className="mt-6">
                    <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] p-5">
                      <SpeakerButton
                        text={fullSentence}
                        lang={fullSentenceLang}
                        spokenAudioEnabled={spokenAudio}
                        speechSpeed={speechSpeed}
                      />
                      <div className="flex-1 text-center text-xl font-black text-[var(--text-primary)]">
                        <span>{parts[0]}</span>
                        <span
                          className={`mx-1.5 inline-block min-w-[96px] rounded-xl border-2 px-3 py-1 ${
                            selectedChoice
                              ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                              : "border-dashed border-[var(--text-muted)] bg-[var(--bg-card)] text-[var(--text-muted)]"
                          }`}
                        >
                          {selectedChoice || "______"}
                        </span>
                        <span>{parts[1] || ""}</span>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-3.5">
                      {((currentExercise.options as string[]) || []).map(
                        (opt, idx) => {
                          const active = selectedChoice === opt;
                          const correctStr =
                            typeof feedback?.correct_answer === "string"
                              ? feedback.correct_answer
                              : null;
                          const isCorrectCard =
                            !!feedback && correctStr === opt;
                          const isWrongSelected =
                            !!feedback && !feedback.is_correct && active;

                          return (
                            <div
                              key={opt}
                              className={`flex min-h-[64px] items-center justify-between gap-2 rounded-2xl border-2 border-b-4 px-4 py-3 transition ${
                                isCorrectCard
                                  ? "border-[#58CC02] bg-[#58CC02]/15 text-[#58CC02]"
                                  : isWrongSelected
                                  ? "border-[#FF4B4B] bg-[#FF4B4B]/15 text-[#FF4B4B]"
                                  : active
                                  ? "border-[#1CB0F6] bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]"
                                  : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!!feedback}
                                onClick={() => setSelectedChoice(opt)}
                                className="flex flex-1 items-center gap-2.5 text-left text-base font-extrabold"
                              >
                                <span className="text-xs font-black text-[var(--text-muted)]">
                                  {idx + 1}.
                                </span>
                                <span>{opt}</span>
                              </button>
                              <SpeakerButton
                                text={opt}
                                lang={resolveSpeechLang(
                                  opt,
                                  explicitBlankOpts?.[idx],
                                  targetCourseSpeechLang
                                )}
                                spokenAudioEnabled={spokenAudio}
                                speechSpeed={speechSpeed}
                                size="sm"
                              />
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                );
              })()}

            {/* 5. TYPE THE ANSWER */}
            {currentExercise.exercise_type === "type_answer" && (
              <div className="mt-6">
                <textarea
                  rows={3}
                  disabled={!!feedback}
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !feedback &&
                      hasReadyAnswer()
                    ) {
                      e.preventDefault();
                      handleCheckAnswer();
                    }
                  }}
                  placeholder="Type your answer here..."
                  className="w-full rounded-2xl border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] p-4 text-lg font-bold text-[var(--text-primary)] outline-none transition focus:border-[#1CB0F6] focus:bg-[var(--bg-card)]"
                />
              </div>
            )}

            {/* Revealed Hint Box */}
            {currentExercise.hint && showHint && !feedback && (
              <div className="mt-4 flex animate-pop-in items-center justify-between gap-3 rounded-2xl border-2 border-[#FFC800] bg-[#FFC800]/15 px-4 py-2.5 text-xs font-extrabold text-[#CC8B00]">
                <span>💡 Hint: {currentExercise.hint}</span>
                <SpeakerButton
                  text={currentExercise.hint}
                  lang={resolveSpeechLang(
                    currentExercise.hint,
                    currentExercise.hint_lang,
                    "en-GB"
                  )}
                  mixedTargetLang={targetCourseSpeechLang}
                  spokenAudioEnabled={spokenAudio}
                  speechSpeed={speechSpeed}
                  size="sm"
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* E. Bottom Action Bar / Slide-Up Feedback Banner */}
      <footer
        className={`border-t-2 px-4 py-5 transition-colors sm:px-6 ${
          feedback
            ? `${animationsEnabled ? "animate-slide-up " : ""}${
                feedback.is_correct
                  ? "border-[#58CC02] bg-[#58CC02]/15"
                  : "border-[#FF4B4B] bg-[#FF4B4B]/15"
              }`
            : "border-[var(--border-color)] bg-[var(--bg-surface)]"
        }`}
      >
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 sm:flex-row">
          {!feedback ? (
            <>
              <div className="flex items-center gap-3">
                {currentExercise?.hint && (
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="rounded-2xl border-2 border-[var(--border-color)] border-b-4 bg-[var(--bg-card)] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#1CB0F6] transition hover:bg-[var(--bg-subtle)] active:translate-y-[1px]"
                  >
                    💡 {showHint ? "Hide Hint" : "Hint"}
                  </button>
                )}
                <span className="text-xs font-bold text-[var(--text-muted)]">
                  {currentExercise?.exercise_type === "match_pairs"
                    ? "Match all pairs above to continue"
                    : "Select or enter your answer"}
                </span>
              </div>
              {currentExercise?.exercise_type !== "match_pairs" && (
                <button
                  type="button"
                  disabled={!hasReadyAnswer() || submitting}
                  onClick={handleCheckAnswer}
                  className="w-full rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-10 py-3.5 text-sm font-black uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed disabled:border-[var(--border-color)] disabled:bg-[var(--node-locked-bg)] disabled:text-[var(--text-muted)] sm:w-auto"
                >
                  {submitting ? "Checking..." : "Check"}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl font-black text-white ${
                    feedback.is_correct ? "bg-[#58CC02]" : "bg-[#FF4B4B]"
                  }`}
                >
                  {feedback.is_correct ? "✓" : "✕"}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-lg font-black ${
                        feedback.is_correct
                          ? "text-[#58CC02]"
                          : "text-[#FF4B4B]"
                      }`}
                    >
                      {feedback.is_correct
                        ? "Nicely done!"
                        : `Correct solution: ${
                            typeof feedback.correct_answer === "string"
                              ? feedback.correct_answer
                              : "Matched pairs"
                          }`}
                    </p>
                    {typeof feedback.correct_answer === "string" && (
                      <SpeakerButton
                        text={feedback.correct_answer}
                        lang={resolveSpeechLang(
                          feedback.correct_answer,
                          feedback.correct_answer_lang,
                          questionSpeechLang === "en-GB"
                            ? targetCourseSpeechLang
                            : "en-GB"
                        )}
                        spokenAudioEnabled={spokenAudio}
                        speechSpeed={speechSpeed}
                        size="sm"
                      />
                    )}
                  </div>
                  {feedback.explanation && (
                    <div className="mt-1 flex items-center gap-2">
                      <p
                        className={`text-sm font-bold ${
                          feedback.is_correct
                            ? "text-[#46A302] dark:text-[#89E219]"
                            : "text-[#EA2B2B] dark:text-[#FF8C8C]"
                        }`}
                      >
                        {feedback.explanation}
                      </p>
                      <SpeakerButton
                        text={feedback.explanation}
                        lang={resolveSpeechLang(
                          feedback.explanation,
                          feedback.explanation_lang,
                          "en-GB"
                        )}
                        mixedTargetLang={targetCourseSpeechLang}
                        spokenAudioEnabled={spokenAudio}
                        speechSpeed={speechSpeed}
                        size="sm"
                      />
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleContinue}
                className={`w-full rounded-2xl border-2 border-b-4 px-10 py-3.5 text-sm font-black uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 sm:w-auto ${
                  feedback.is_correct
                    ? "border-[#46A302] bg-[#58CC02]"
                    : "border-[#EA2B2B] bg-[#FF4B4B]"
                }`}
              >
                {submitting
                  ? "Finishing..."
                  : currentIndex + 1 < exercises.length
                  ? "Continue"
                  : "Finish Lesson"}
              </button>
            </>
          )}
        </div>
      </footer>

      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="animate-pop-in w-full max-w-sm rounded-3xl border-2 border-[var(--border-color)] bg-[var(--bg-card)] p-6 text-center shadow-xl">
            <OwlMascot mood="sad" size={76} className="mx-auto" />
            <h2 className="mt-3 text-xl font-black text-[var(--text-primary)]">
              Wait, don&apos;t go!
            </h2>
            <p className="mt-1 text-sm font-bold text-[var(--text-secondary)]">
              You&apos;ll lose your progress in this lesson if you quit now.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full rounded-2xl border-2 border-[#1899D6] border-b-4 bg-[#1CB0F6] py-3 text-sm font-extrabold uppercase text-white"
              >
                Keep Learning
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  router.push("/");
                }}
                className="w-full rounded-2xl py-2.5 text-sm font-extrabold uppercase text-[#FF4B4B] hover:bg-[#FF4B4B]/10"
              >
                Quit Lesson
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Out of Hearts Modal */}
      <HeartsModal
        isOpen={outOfHeartsModal}
        hearts={hearts}
        maxHearts={maxHearts}
        gems={userGems}
        onClose={() => {
          setOutOfHeartsModal(false);
          if (hearts <= 0) {
            stopSpeech();
            router.push("/");
          }
        }}
        onRefilled={(newHearts, newGems) => {
          setHearts(newHearts);
          setUserGems(newGems);
          setOutOfHeartsModal(false);
          if (!lessonData) {
            initLesson();
          }
        }}
      />
    </div>
  );
}

export default function LessonPlayerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] p-6">
          <OwlMascot mood="thinking" size={88} className="animate-bounce" />
          <p className="mt-4 text-lg font-extrabold text-[var(--text-secondary)]">
            Loading lesson...
          </p>
        </div>
      }
    >
      <LessonPlayerContent />
    </Suspense>
  );
}
