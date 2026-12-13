"use client";

import { UnitPath } from "@/lib/types";
import { LessonNode } from "./LessonNode";
import { OwlMascot } from "./OwlMascot";
import { UnitHeader } from "./UnitHeader";

// Gentle winding path offsets matching the reference screenshots
const PATH_OFFSETS = [0, -34, -52, -16, 28, 0];

function getDarkerShade(hex: string): string {
  switch (hex.toUpperCase()) {
    case "#58CC02":
      return "#46A302";
    case "#CE82FF":
      return "#A55EEA";
    case "#1CB0F6":
      return "#1899D6";
    case "#FF9600":
      return "#CC7A00";
    case "#00CD9C":
      return "#00A37B";
    case "#2B70C9":
      return "#1F559C";
    default:
      return "#46A302";
  }
}

interface LearningPathProps {
  units: UnitPath[];
  courseTitle: string;
  courseLangCode: string;
  activeSkillId: number | null;
  selectedSkillId: number | null;
  openGuidebookUnitId: number | null;
  claimedChestUnitIds: number[];
  animationsEnabled: boolean;
  spokenAudioEnabled?: boolean;
  speechSpeed?: "normal" | "slow";
  onSelectSkill: (skillId: number | null) => void;
  onToggleGuidebook: (unitId: number) => void;
  onStartLesson: (lessonId: number | null) => void;
  onClaimChest: (unitId: number) => void;
}

export function LearningPath({
  units,
  courseTitle,
  courseLangCode,
  activeSkillId,
  selectedSkillId,
  openGuidebookUnitId,
  claimedChestUnitIds,
  animationsEnabled,
  spokenAudioEnabled,
  speechSpeed,
  onSelectSkill,
  onToggleGuidebook,
  onStartLesson,
  onClaimChest,
}: LearningPathProps) {
  return (
    <div className="space-y-10">
      {units.map((unit, unitIdx) => {
        const darkerColor = getDarkerShade(unit.color);
        const guidebookOpen = openGuidebookUnitId === unit.id;
        const chestClaimed = claimedChestUnitIds.includes(unit.id);

        return (
          <section key={unit.id}>
            {/* Unit Separator before Units 2..6 matching reference screenshots */}
            {unitIdx > 0 && (
              <div className="mb-8 flex items-center gap-4">
                <div className="h-[2px] flex-1 bg-[var(--border-color)]" />
                <span className="text-center text-xs font-extrabold text-[var(--text-muted)]">
                  {unit.title}
                </span>
                <div className="h-[2px] flex-1 bg-[var(--border-color)]" />
              </div>
            )}

            <UnitHeader
              unit={unit}
              courseLangCode={courseLangCode}
              darkerColor={darkerColor}
              guidebookOpen={guidebookOpen}
              onToggleGuidebook={() => onToggleGuidebook(unit.id)}
              spokenAudioEnabled={spokenAudioEnabled}
              speechSpeed={speechSpeed}
            />

            {/* Winding Path + Mascot beside curve */}
            <div className="relative mt-8 flex flex-col items-center gap-6">
              {unit.skills.map((skill, idxInUnit) => {
                const offset =
                  PATH_OFFSETS[(unitIdx * 4 + idxInUnit) % PATH_OFFSETS.length];

                const showMascotHere = idxInUnit === 1;
                const showChestAfter = idxInUnit === 1;

                return (
                  <div key={skill.id} className="relative w-full">
                    <div className="relative mx-auto flex max-w-md items-center justify-center">
                      <LessonNode
                        skill={skill}
                        indexInUnit={idxInUnit}
                        offsetPx={offset}
                        unitColor={unit.color}
                        darkerColor={darkerColor}
                        courseTitle={courseTitle}
                        isCurrentActive={skill.id === activeSkillId}
                        isSelected={selectedSkillId === skill.id}
                        animationsEnabled={animationsEnabled}
                        spokenAudioEnabled={spokenAudioEnabled}
                        speechSpeed={speechSpeed}
                        onToggleSelect={() =>
                          onSelectSkill(
                            selectedSkillId === skill.id ? null : skill.id
                          )
                        }
                        onStartLesson={onStartLesson}
                      />

                      {/* Duo mascot sitting alongside the curved path like screenshot */}
                      {showMascotHere && (
                        <div className="pointer-events-none absolute right-2 top-2 hidden flex-col items-center sm:flex">
                          <OwlMascot
                            mood={unit.is_completed ? "cheering" : "happy"}
                            size={82}
                          />
                          <div className="h-2.5 w-16 rounded-full bg-black/15" />
                        </div>
                      )}
                    </div>

                    {/* Treasure Chest Reward Node in middle of unit like screenshot */}
                    {showChestAfter && (
                      <div className="mt-6 flex flex-col items-center">
                        <button
                          type="button"
                          onClick={() => onClaimChest(unit.id)}
                          title={
                            chestClaimed
                              ? "Chest already claimed (+15 Gems)"
                              : "Open treasure chest (+15 Gems)"
                          }
                          style={{ transform: "translateX(-22px)" }}
                          className={`group flex h-16 w-20 items-center justify-center rounded-2xl border-2 border-b-[5px] text-3xl transition hover:scale-105 active:translate-y-[2px] active:border-b-2 ${
                            chestClaimed
                              ? "border-[var(--node-locked-border)] bg-[var(--node-locked-bg)] opacity-75"
                              : "border-[#E5A400] bg-[#FFC800]/20"
                          }`}
                        >
                          <span>{chestClaimed ? "📭" : "🧰"}</span>
                        </button>
                        <span
                          style={{ transform: "translateX(-22px)" }}
                          className="mt-1 text-[11px] font-extrabold text-[var(--text-muted)]"
                        >
                          {chestClaimed ? "Claimed" : "+15 Gems"}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
