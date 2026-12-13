"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { SpeakerButton } from "@/components/SpeakerButton";
import { getUserProfile } from "@/lib/api";
import { mapCourseCodeToSpeechLang, speakText } from "@/lib/audioManager";
import { UserProfile } from "@/lib/types";

interface LetterCard {
  char: string;
  roman: string;
  example: string;
}

const HINDI_VOWELS: LetterCard[] = [
  { char: "अ", roman: "a", example: "अमर (amar)" },
  { char: "आ", roman: "aa", example: "आम (aam)" },
  { char: "इ", roman: "i", example: "इमली (imli)" },
  { char: "ई", roman: "ee", example: "ईख (eekh)" },
  { char: "उ", roman: "u", example: "उल्लू (ullu)" },
  { char: "ऊ", roman: "oo", example: "ऊन (oon)" },
  { char: "ए", roman: "e", example: "एक (ek)" },
  { char: "ऐ", roman: "ai", example: "ऐनक (ainak)" },
  { char: "ओ", roman: "o", example: "ओस (os)" },
  { char: "औ", roman: "au", example: "औरत (aurat)" },
];

const HINDI_CONSONANTS: LetterCard[] = [
  { char: "क", roman: "ka", example: "कमल (kamal)" },
  { char: "ख", roman: "kha", example: "खाना (khaana)" },
  { char: "ग", roman: "ga", example: "गाय (gaay)" },
  { char: "घ", roman: "gha", example: "घर (ghar)" },
  { char: "च", roman: "cha", example: "चाय (chaay)" },
  { char: "ज", roman: "ja", example: "जल (jal)" },
  { char: "त", roman: "ta", example: "तारा (taara)" },
  { char: "द", roman: "da", example: "दाल (daal)" },
  { char: "न", roman: "na", example: "नाम (naam)" },
  { char: "प", roman: "pa", example: "पानी (paani)" },
  { char: "ब", roman: "ba", example: "बिल्ली (billi)" },
  { char: "म", roman: "ma", example: "माँ (maa)" },
  { char: "र", roman: "ra", example: "रोटी (roti)" },
  { char: "ल", roman: "la", example: "लाल (laal)" },
  { char: "स", roman: "sa", example: "सेब (seb)" },
  { char: "ह", roman: "ha", example: "हाथी (haathi)" },
];

const SPANISH_SPECIAL: LetterCard[] = [
  { char: "ñ", roman: "nye", example: "niño (boy)" },
  { char: "á", roman: "stressed a", example: "árbol (tree)" },
  { char: "é", roman: "stressed e", example: "café (coffee)" },
  { char: "í", roman: "stressed i", example: "día (day)" },
  { char: "ó", roman: "stressed o", example: "adiós (bye)" },
  { char: "ú", roman: "stressed u", example: "menú (menu)" },
  { char: "ll", roman: "y / j", example: "llave (key)" },
  { char: "rr", roman: "rolled r", example: "perro (dog)" },
];

const FRENCH_SPECIAL: LetterCard[] = [
  { char: "é", roman: "ay", example: "café (coffee)" },
  { char: "è", roman: "eh", example: "frère (brother)" },
  { char: "ê", roman: "eh", example: "fenêtre (window)" },
  { char: "à", roman: "ah", example: "à bientôt (see you)" },
  { char: "ç", roman: "s", example: "français (French)" },
  { char: "œ", roman: "eu", example: "sœur (sister)" },
  { char: "ou", roman: "oo", example: "bonjour (hello)" },
  { char: "on", roman: "nasal on", example: "bon (good)" },
];

export default function LettersPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeChar, setActiveChar] = useState<string | null>(null);

  useEffect(() => {
    getUserProfile()
      .then(setProfile)
      .catch(() => {});
  }, []);

  const courses = profile?.courses_progress ?? [];
  const activeCourse =
    courses.find((c) => c.id === profile?.stats.active_course_id) ||
    courses[0];
  const langCode = activeCourse?.language_code || "hi";
  const speechLang = mapCourseCodeToSpeechLang(langCode);

  function handleTapLetter(item: LetterCard) {
    setActiveChar(item.char);
    const devanagariWord = item.example.split("(")[0].trim();
    const spokenSample =
      langCode === "hi" && devanagariWord
        ? `${item.char}। ${devanagariWord}`
        : item.char;
    speakText(spokenSample, {
      lang: speechLang,
      speed: profile?.stats.speech_speed,
      spokenAudioEnabled: profile?.stats.spoken_audio,
    });
    setTimeout(() => setActiveChar(null), 700);
  }

  return (
    <AppShell profile={profile} onProfileUpdate={setProfile}>
      <div className="mx-auto max-w-2xl">
        <div className="rounded-3xl border-2 border-[#1899D6] border-b-[5px] bg-[#1CB0F6] p-6 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-widest opacity-90">
                Script & Pronunciation
              </p>
              <h1 className="mt-1 text-2xl font-black sm:text-3xl">
                {langCode === "hi"
                  ? "Learn Devanagari Letters"
                  : langCode === "es"
                  ? "Spanish Sounds & Accents"
                  : "French Sounds & Accents"}
              </h1>
              <p className="mt-1 text-sm font-bold opacity-95">
                Tap any character tile to hear its sound aloud.
              </p>
            </div>
            <SpeakerButton
              text={
                langCode === "hi"
                  ? "नमस्ते"
                  : langCode === "es"
                  ? "Hola"
                  : "Bonjour"
              }
              lang={speechLang}
              spokenAudioEnabled={profile?.stats.spoken_audio}
              speechSpeed={profile?.stats.speech_speed}
            />
          </div>
        </div>

        {langCode === "hi" ? (
          <div className="mt-6 space-y-8">
            <section>
              <h2 className="mb-3 text-lg font-black text-[var(--text-primary)]">
                Vowels (स्वर)
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {HINDI_VOWELS.map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => handleTapLetter(item)}
                    className={`flex flex-col items-center rounded-2xl border-2 border-b-4 p-4 transition active:translate-y-[2px] active:border-b-2 ${
                      activeChar === item.char
                        ? "border-[#1CB0F6] bg-[var(--nav-active-bg)]"
                        : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="text-3xl font-black text-[#58CC02]">
                      {item.char}
                    </span>
                    <span className="mt-1 text-sm font-extrabold text-[var(--text-primary)]">
                      {item.roman}
                    </span>
                    <span className="mt-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                      {item.example}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-lg font-black text-[var(--text-primary)]">
                Common Consonants (व्यंजन)
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {HINDI_CONSONANTS.map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => handleTapLetter(item)}
                    className={`flex flex-col items-center rounded-2xl border-2 border-b-4 p-4 transition active:translate-y-[2px] active:border-b-2 ${
                      activeChar === item.char
                        ? "border-[#1CB0F6] bg-[var(--nav-active-bg)]"
                        : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="text-3xl font-black text-[#1CB0F6]">
                      {item.char}
                    </span>
                    <span className="mt-1 text-sm font-extrabold text-[var(--text-primary)]">
                      {item.roman}
                    </span>
                    <span className="mt-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                      {item.example}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="mt-6">
            <h2 className="mb-3 text-lg font-black text-[var(--text-primary)]">
              Key Characters & Sounds
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(langCode === "es" ? SPANISH_SPECIAL : FRENCH_SPECIAL).map(
                (item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => handleTapLetter(item)}
                    className={`flex flex-col items-center rounded-2xl border-2 border-b-4 p-4 transition active:translate-y-[2px] active:border-b-2 ${
                      activeChar === item.char
                        ? "border-[#1CB0F6] bg-[var(--nav-active-bg)]"
                        : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="text-3xl font-black text-[#1CB0F6]">
                      {item.char}
                    </span>
                    <span className="mt-1 text-sm font-extrabold text-[var(--text-primary)]">
                      {item.roman}
                    </span>
                    <span className="mt-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                      {item.example}
                    </span>
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
