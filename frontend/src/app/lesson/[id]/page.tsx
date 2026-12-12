"use client";

import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { HeartsModal } from "@/components/HeartsModal";
import { OwlMascot } from "@/components/OwlMascot";
import {
  ApiError,
  checkSinglePair,
  completeLesson,
  getUserProfile,
  startLesson,
  submitExerciseAnswer,
} from "@/lib/api";
import {
  CompleteLessonResponse,
  ExercisePublic,
  LessonStartResponse,
  SubmitAnswerResponse,
} from "@/lib/types";

function playFeedbackTone(kind: "success" | "error" | "complete", enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === "success") {
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === "error") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(175, now + 0.1);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    }
  } catch {
    // Ignore browser audio autoplay restrictions
  }
}

function speakPlaceholder(text: string | null, langCode = "hi-IN") {
  if (!text || typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode;
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }
}

function LessonPlayerContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const lessonId = Number(params.id);

  const [lessonData, setLessonData] = useState<LessonStartResponse | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [speechLang, setSpeechLang] = useState("hi-IN");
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
  const [speaking, setSpeaking] = useState(false);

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

  // Completion summary
  const [completionSummary, setCompletionSummary] =
    useState<CompleteLessonResponse | null>(null);

  async function initLesson() {
    setLoading(true);
    setLoadError(null);
    try {
      const profile = await getUserProfile();
      setSoundEnabled(profile.stats.sound_effects);
      setAnimationsEnabled(profile.stats.animations_enabled);
      const activeCourse = profile.courses_progress.find(
        (c) => c.id === profile.stats.active_course_id
      );
      if (activeCourse?.language_code === "es") setSpeechLang("es-ES");
      else if (activeCourse?.language_code === "fr") setSpeechLang("fr-FR");
      else setSpeechLang("hi-IN");
      setUserGems(profile.stats.gems);
      setHearts(profile.stats.hearts);
      setMaxHearts(profile.stats.max_hearts);

      const started = await startLesson(lessonId);
      setLessonData(started);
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
    getUserProfile()
      .then((profile) => {
        if (!active) return null;
        setSoundEnabled(profile.stats.sound_effects);
        setAnimationsEnabled(profile.stats.animations_enabled);
        const activeCourse = profile.courses_progress.find(
          (c) => c.id === profile.stats.active_course_id
        );
        if (activeCourse?.language_code === "es") setSpeechLang("es-ES");
        else if (activeCourse?.language_code === "fr") setSpeechLang("fr-FR");
        else setSpeechLang("hi-IN");
        setUserGems(profile.stats.gems);
        setHearts(profile.stats.hearts);
        setMaxHearts(profile.stats.max_hearts);
        return startLesson(lessonId);
      })
      .then((started) => {
        if (!active || !started) return;
        setLessonData(started);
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
    };
  }, [lessonId]);

  const exercises: ExercisePublic[] = lessonData?.exercises ?? [];
  const currentExercise = exercises[currentIndex] ?? null;

  function resetExerciseInputs() {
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
        playFeedbackTone("success", soundEnabled);
      } else {
        playFeedbackTone("error", soundEnabled);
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
        playFeedbackTone("success", soundEnabled);
        const nextMatched = { ...matchedPairs, [left]: right };
        setMatchedPairs(nextMatched);
        setSelectedLeft(null);
        setSelectedRight(null);

        const pairData = currentExercise.options as {
          left: string[];
          right: string[];
        };
        if (Object.keys(nextMatched).length === pairData.left.length) {
          // Finalize the match_pairs exercise on the backend
          const finalRes = await submitExerciseAnswer(
            lessonData.attempt_id,
            currentExercise.id,
            nextMatched
          );
          setFeedback(finalRes);
        }
      } else {
        playFeedbackTone("error", soundEnabled);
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

  function onTapLeftPair(item: string) {
    if (matchedPairs[item] || wrongPairFlash) return;
    setSelectedLeft(item);
    if (selectedRight) {
      handlePairAttempt(item, selectedRight);
    }
  }

  function onTapRightPair(item: string) {
    const alreadyUsed = Object.values(matchedPairs).includes(item);
    if (alreadyUsed || wrongPairFlash) return;
    setSelectedRight(item);
    if (selectedLeft) {
      handlePairAttempt(selectedLeft, item);
    }
  }

  async function handleContinue() {
    if (!lessonData) return;
    if (hearts <= 0) {
      setOutOfHeartsModal(true);
      return;
    }

    if (currentIndex + 1 < exercises.length) {
      setCurrentIndex((prev) => prev + 1);
      resetExerciseInputs();
      return;
    }

    // Complete the lesson securely on the backend
    setSubmitting(true);
    try {
      const summary = await completeLesson(lessonData.attempt_id);
      playFeedbackTone("complete", soundEnabled);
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
      if (!currentExercise || completionSummary || outOfHeartsModal || showExitConfirm) {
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

  // Loading state
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white p-6">
        <OwlMascot mood="thinking" size={88} className="animate-bounce" />
        <p className="mt-4 text-lg font-extrabold text-[#777777]">
          Preparing your Hindi lesson...
        </p>
      </div>
    );
  }

  // Error or Locked state (when not simply out-of-hearts)
  if (loadError && !lessonData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white p-6 text-center">
        <OwlMascot mood="sad" size={88} />
        <h1 className="mt-4 text-2xl font-black text-[#3C3C3C]">
          Cannot open lesson
        </h1>
        <p className="mt-2 max-w-md text-sm font-bold text-[#777777]">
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

  // Completion Celebration Screen
  if (completionSummary) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-10">
        <div className="animate-pop-in w-full max-w-lg text-center">
          <div className="mb-2 text-4xl">🎉 ✨ 🦉</div>
          <OwlMascot mood="cheering" size={110} className="mx-auto" />
          <h1 className="mt-4 text-3xl font-black text-[#FFC800]">
            Lesson complete!
          </h1>
          <p className="mt-1 text-base font-bold text-[#777777]">
            {lessonData?.skill_title} — {lessonData?.lesson_title}
          </p>

          {/* Summary Stat Cards */}
          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-2xl border-2 border-[#FFC800] bg-[#FFF8DC] p-4">
              <p className="text-xs font-extrabold uppercase text-[#CC8B00]">
                Total XP
              </p>
              <p className="mt-1 text-2xl font-black text-[#CC8B00]">
                +{completionSummary.xp_earned}
              </p>
              {completionSummary.accuracy_bonus_xp > 0 && (
                <p className="mt-0.5 text-[11px] font-extrabold text-[#58CC02]">
                  Includes +{completionSummary.accuracy_bonus_xp} Perfect!
                </p>
              )}
            </div>

            <div className="rounded-2xl border-2 border-[#58CC02] bg-[#D7FFB8] p-4">
              <p className="text-xs font-extrabold uppercase text-[#46A302]">
                Accuracy
              </p>
              <p className="mt-1 text-2xl font-black text-[#46A302]">
                {completionSummary.accuracy}%
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-[#46A302]">
                {completionSummary.mistakes_count === 0
                  ? "Flawless!"
                  : `${completionSummary.mistakes_count} mistake(s)`}
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#FF9600] bg-[#FFF0DB] p-4">
              <p className="text-xs font-extrabold uppercase text-[#CC7A00]">
                Streak
              </p>
              <p className="mt-1 text-2xl font-black text-[#FF9600]">
                🔥 {completionSummary.current_streak}
              </p>
              <p className="mt-0.5 text-[11px] font-bold text-[#CC7A00]">
                +{completionSummary.gems_earned} Gems 💎
              </p>
            </div>
          </div>

          {completionSummary.unit_completed && (
            <div className="mt-4 rounded-2xl border-2 border-[#FFC800] bg-[#FFF8DC] p-4 text-sm font-black text-[#CC8B00]">
              🏆 Unit Completed! Every skill in this unit is now mastered!
            </div>
          )}

          {completionSummary.unlocked_next_skill_title && (
            <div className="mt-4 rounded-2xl border-2 border-[#84D8FF] bg-[#DDF4FF] p-4 text-sm font-extrabold text-[#1899D6]">
              🔓 New Skill Unlocked: {completionSummary.unlocked_next_skill_title}!
            </div>
          )}

          {completionSummary.newly_unlocked_achievements.length > 0 && (
            <div className="mt-4 space-y-2">
              {completionSummary.newly_unlocked_achievements.map((ach) => (
                <div
                  key={ach.id}
                  className="flex items-center gap-3 rounded-2xl border-2 border-[#CE82FF] bg-[#F7EBFF] px-4 py-3 text-left"
                >
                  <span className="text-2xl">{ach.icon}</span>
                  <div>
                    <p className="text-xs font-black uppercase text-[#9344CC]">
                      Achievement Unlocked!
                    </p>
                    <p className="text-sm font-extrabold text-[#3C3C3C]">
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

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Top Progress & Hearts Bar */}
      <header className="mx-auto flex w-full max-w-4xl items-center gap-4 px-4 pb-2 pt-6 sm:px-6">
        <button
          type="button"
          onClick={() => setShowExitConfirm(true)}
          aria-label="Exit lesson"
          className="rounded-xl p-2 text-2xl font-extrabold text-[#AFAFAF] transition hover:bg-[#F7F7F7] hover:text-[#777777]"
        >
          ✕
        </button>

        {/* Duolingo Progress Bar */}
        <div className="relative h-4 flex-1 overflow-hidden rounded-full bg-[#E5E5E5]">
          <div
            className="h-full rounded-full bg-[#58CC02] transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          >
            <div className="mx-2 mt-1 h-1 rounded-full bg-white/30" />
          </div>
        </div>

        {/* Hearts Counter */}
        <div
          className={`flex items-center gap-1.5 rounded-xl px-2 py-1 text-base font-black text-[#FF4B4B] ${
            heartShake && animationsEnabled ? "animate-shake bg-[#FFDFE0]" : ""
          }`}
        >
          <span className="text-xl">❤️</span>
          <span>{hearts}</span>
        </div>
      </header>

      {/* Main Exercise Area */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        {currentExercise && (
          <div
            key={currentExercise.id}
            className={animationsEnabled ? "animate-pop-in" : ""}
          >
            <p className="text-xs font-black uppercase tracking-widest text-[#AFAFAF]">
              Question {currentIndex + 1} of {exercises.length} •{" "}
              {currentExercise.exercise_type.replace("_", " ")}
            </p>
            <h1 className="mt-1 text-2xl font-black text-[#3C3C3C] sm:text-3xl">
              {currentExercise.prompt}
            </h1>

            {/* Question Prompt Card with Owl & Audio Placeholder */}
            {currentExercise.question_text &&
              currentExercise.exercise_type !== "fill_blank" && (
                <div className="mt-5 flex items-center gap-4">
                  <OwlMascot
                    mood={
                      feedback
                        ? feedback.is_correct
                          ? "cheering"
                          : "sad"
                        : "happy"
                    }
                    size={72}
                    className="shrink-0"
                  />
                  <div className="flex flex-1 items-center gap-3 rounded-2xl border-2 border-[#E5E5E5] bg-white px-4 py-3.5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setSpeaking(true);
                        speakPlaceholder(
                          currentExercise.question_text,
                          speechLang
                        );
                        setTimeout(() => setSpeaking(false), 900);
                      }}
                      title="Play pronunciation (browser audio)"
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#84D8FF] bg-[#DDF4FF] text-lg text-[#1CB0F6] transition ${
                        speaking ? "scale-110" : "hover:scale-105"
                      }`}
                    >
                      🔊
                    </button>
                    <p className="text-lg font-extrabold text-[#3C3C3C]">
                      {currentExercise.question_text}
                    </p>
                  </div>
                </div>
              )}

            {/* 1. MULTIPLE CHOICE */}
            {currentExercise.exercise_type === "multiple_choice" && (
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {((currentExercise.options as string[]) || []).map((option, idx) => {
                  const active = selectedChoice === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={!!feedback}
                      onClick={() => setSelectedChoice(option)}
                      className={`flex items-center gap-3 rounded-2xl border-2 border-b-4 px-4 py-4 text-left text-base font-extrabold transition active:translate-y-[2px] active:border-b-2 ${
                        active
                          ? "border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]"
                          : "border-[#E5E5E5] bg-white text-[#3C3C3C] hover:bg-[#F7F7F7]"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-xs font-black ${
                          active
                            ? "border-[#1CB0F6] bg-white text-[#1CB0F6]"
                            : "border-[#E5E5E5] text-[#AFAFAF]"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 2. TRANSLATE USING WORD BANK */}
            {currentExercise.exercise_type === "word_bank" && (() => {
              const bank = (currentExercise.options as string[]) || [];
              return (
                <div className="mt-6">
                  {/* Answer Sentence Tray */}
                  <div className="min-h-[84px] rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] p-4">
                    {selectedWordIndices.length === 0 ? (
                      <p className="pt-2 text-sm font-bold text-[#AFAFAF]">
                        Tap words below to build your translation...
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
                            className="rounded-xl border-2 border-[#1CB0F6] border-b-4 bg-white px-4 py-2 text-base font-extrabold text-[#1899D6] transition active:translate-y-[1px]"
                          >
                            {bank[bankIdx]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Available Word Tiles */}
                  <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                    {bank.map((word, idx) => {
                      const isUsed = selectedWordIndices.includes(idx);
                      return (
                        <button
                          key={`bank-${idx}-${word}`}
                          type="button"
                          disabled={isUsed || !!feedback}
                          onClick={() =>
                            setSelectedWordIndices((prev) => [...prev, idx])
                          }
                          className={`rounded-xl border-2 border-b-4 px-4 py-2.5 text-base font-extrabold transition ${
                            isUsed
                              ? "border-[#E5E5E5] bg-[#E5E5E5] text-transparent select-none"
                              : "border-[#E5E5E5] bg-white text-[#3C3C3C] hover:bg-[#F7F7F7] active:translate-y-[2px] active:border-b-2"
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
            {currentExercise.exercise_type === "match_pairs" && (() => {
              const pairData = currentExercise.options as {
                left: string[];
                right: string[];
              };
              const usedRights = new Set(Object.values(matchedPairs));

              return (
                <div className="mt-6 grid grid-cols-2 gap-4">
                  {/* Left Column (Hindi) */}
                  <div className="space-y-3">
                    {pairData.left.map((item) => {
                      const isMatched = !!matchedPairs[item];
                      const isSelected = selectedLeft === item;
                      const isWrong = wrongPairFlash?.left === item;

                      return (
                        <button
                          key={item}
                          type="button"
                          disabled={isMatched || submitting || !!feedback}
                          onClick={() => onTapLeftPair(item)}
                          className={`w-full rounded-2xl border-2 border-b-4 px-4 py-3.5 text-center text-base font-extrabold transition ${
                            isWrong
                              ? "animate-shake border-[#FF4B4B] bg-[#FFDFE0] text-[#EA2B2B]"
                              : isMatched
                              ? "border-[#A5ED6E] bg-[#D7FFB8] text-[#46A302] opacity-75"
                              : isSelected
                              ? "border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]"
                              : "border-[#E5E5E5] bg-white text-[#3C3C3C] hover:bg-[#F7F7F7]"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Column (English) */}
                  <div className="space-y-3">
                    {pairData.right.map((item) => {
                      const isMatched = usedRights.has(item);
                      const isSelected = selectedRight === item;
                      const isWrong = wrongPairFlash?.right === item;

                      return (
                        <button
                          key={item}
                          type="button"
                          disabled={isMatched || submitting || !!feedback}
                          onClick={() => onTapRightPair(item)}
                          className={`w-full rounded-2xl border-2 border-b-4 px-4 py-3.5 text-center text-base font-extrabold transition ${
                            isWrong
                              ? "animate-shake border-[#FF4B4B] bg-[#FFDFE0] text-[#EA2B2B]"
                              : isMatched
                              ? "border-[#A5ED6E] bg-[#D7FFB8] text-[#46A302] opacity-75"
                              : isSelected
                              ? "border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]"
                              : "border-[#E5E5E5] bg-white text-[#3C3C3C] hover:bg-[#F7F7F7]"
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* 4. FILL IN THE BLANK */}
            {currentExercise.exercise_type === "fill_blank" && (() => {
              const parts = (currentExercise.question_text || "___").split("___");
              return (
                <div className="mt-6">
                  <div className="rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] p-6 text-center text-xl font-extrabold text-[#3C3C3C]">
                    <span>{parts[0]}</span>
                    <span
                      className={`mx-1.5 inline-block min-w-[96px] rounded-xl border-2 px-3 py-1 ${
                        selectedChoice
                          ? "border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]"
                          : "border-dashed border-[#AFAFAF] bg-white text-[#AFAFAF]"
                      }`}
                    >
                      {selectedChoice || "______"}
                    </span>
                    <span>{parts[1] || ""}</span>
                  </div>

                  <div className="mt-6 grid grid-cols-2 gap-3">
                    {((currentExercise.options as string[]) || []).map((opt) => {
                      const active = selectedChoice === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={!!feedback}
                          onClick={() => setSelectedChoice(opt)}
                          className={`rounded-2xl border-2 border-b-4 px-4 py-3.5 text-center text-base font-extrabold transition active:translate-y-[2px] active:border-b-2 ${
                            active
                              ? "border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]"
                              : "border-[#E5E5E5] bg-white text-[#3C3C3C] hover:bg-[#F7F7F7]"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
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
                    if (e.key === "Enter" && !e.shiftKey && !feedback && hasReadyAnswer()) {
                      e.preventDefault();
                      handleCheckAnswer();
                    }
                  }}
                  placeholder="Type your answer here..."
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] p-4 text-lg font-bold text-[#3C3C3C] outline-none transition focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>
            )}

            {/* Optional Hint Pill */}
            {currentExercise.hint && !feedback && (
              <div className="mt-4">
                {showHint ? (
                  <p className="inline-block rounded-xl bg-[#FFF8DC] px-3.5 py-2 text-xs font-extrabold text-[#CC8B00]">
                    💡 Hint: {currentExercise.hint}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="text-xs font-extrabold uppercase tracking-wider text-[#1CB0F6] hover:underline"
                  >
                    💡 Need a hint?
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Action Bar / Feedback Banner */}
      <footer
        className={`border-t-2 px-4 py-5 transition-colors sm:px-6 ${
          feedback
            ? `${animationsEnabled ? "animate-slide-up " : ""}${
                feedback.is_correct
                  ? "border-[#A5ED6E] bg-[#D7FFB8]"
                  : "border-[#FFB3B5] bg-[#FFDFE0]"
              }`
            : "border-[#E5E5E5] bg-white"
        }`}
      >
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 sm:flex-row">
          {!feedback ? (
            <>
              <div className="text-sm font-bold text-[#AFAFAF]">
                {currentExercise?.exercise_type === "match_pairs"
                  ? "Tap matching pairs above to continue"
                  : "Check your answer when ready"}
              </div>
              {currentExercise?.exercise_type !== "match_pairs" && (
                <button
                  type="button"
                  disabled={!hasReadyAnswer() || submitting}
                  onClick={handleCheckAnswer}
                  className="w-full rounded-2xl border-2 border-[#46A302] border-b-4 bg-[#58CC02] px-10 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed disabled:border-[#CECECE] disabled:bg-[#E5E5E5] disabled:text-[#AFAFAF] sm:w-auto"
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
                  <p
                    className={`text-lg font-black ${
                      feedback.is_correct ? "text-[#46A302]" : "text-[#EA2B2B]"
                    }`}
                  >
                    {feedback.is_correct
                      ? "Nicely done!"
                      : `Correct answer: ${
                          typeof feedback.correct_answer === "string"
                            ? feedback.correct_answer
                            : "Matched pairs"
                        }`}
                  </p>
                  {feedback.explanation && (
                    <p
                      className={`text-sm font-bold ${
                        feedback.is_correct ? "text-[#46A302]" : "text-[#EA2B2B]"
                      }`}
                    >
                      {feedback.explanation}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleContinue}
                className={`w-full rounded-2xl border-2 border-b-4 px-10 py-3.5 text-sm font-extrabold uppercase tracking-wider text-white transition active:translate-y-[2px] active:border-b-2 sm:w-auto ${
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="animate-pop-in w-full max-w-sm rounded-3xl border-2 border-[#E5E5E5] bg-white p-6 text-center shadow-xl">
            <OwlMascot mood="sad" size={76} className="mx-auto" />
            <h2 className="mt-3 text-xl font-black text-[#3C3C3C]">
              Wait, don&apos;t go!
            </h2>
            <p className="mt-1 text-sm font-bold text-[#777777]">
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
                onClick={() => router.push("/")}
                className="w-full rounded-2xl py-2.5 text-sm font-extrabold uppercase text-[#EA2B2B] hover:bg-[#FFDFE0]"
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
        <div className="flex min-h-screen flex-col items-center justify-center bg-white p-6">
          <OwlMascot mood="thinking" size={88} className="animate-bounce" />
          <p className="mt-4 text-lg font-extrabold text-[#777777]">
            Loading lesson...
          </p>
        </div>
      }
    >
      <LessonPlayerContent />
    </Suspense>
  );
}
