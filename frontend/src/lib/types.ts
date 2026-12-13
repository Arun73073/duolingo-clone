export interface UserStats {
  xp: number;
  hearts: number;
  max_hearts: number;
  gems: number;
  current_streak: number;
  longest_streak: number;
  daily_xp_goal: number;
  today_xp: number;
  last_activity_date: string | null;
  next_heart_in_seconds: number | null;
  active_course_id: number | null;
  sound_effects: boolean;
  spoken_audio: boolean;
  auto_pronounce: boolean;
  speech_speed: "normal" | "slow";
  animations_enabled: boolean;
  daily_reminder: boolean;
  claimed_chest_unit_ids: number[];
}

export interface Achievement {
  id: number;
  code: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlocked_at: string | null;
}

export interface DailyActivity {
  activity_date: string;
  xp_earned: number;
  lessons_completed: number;
}

export interface DailyQuest {
  id: string;
  title: string;
  description: string;
  icon: string;
  current: number;
  target: number;
  reward_label: string;
  is_completed: boolean;
}

export interface Course {
  id: number;
  title: string;
  language_code: string;
  from_language: string;
  source_locale?: string;
  target_locale?: string;
  flag_emoji: string;
  description: string | null;
  completed_skills: number;
  total_skills: number;
  completed_lessons: number;
  total_lessons: number;
}

export interface UserProfile {
  id: number;
  username: string;
  display_name: string;
  email: string;
  avatar_color: string;
  completed_lessons_count: number;
  completed_skills_count: number;
  stats: UserStats;
  achievements: Achievement[];
  recent_activity: DailyActivity[];
  courses_progress: Course[];
  daily_quests: DailyQuest[];
}

export interface LessonSummary {
  id: number;
  title: string;
  order_index: number;
  xp_reward: number;
  is_completed: boolean;
}

export interface SkillPath {
  id: number;
  title: string;
  description: string | null;
  icon: string;
  color: string;
  order_index: number;
  guidebook_tips: string | null;
  completed_lessons: number;
  total_lessons: number;
  is_unlocked: boolean;
  is_completed: boolean;
  next_lesson_id: number | null;
  lessons: LessonSummary[];
}

export interface UnitPath {
  id: number;
  title: string;
  description: string;
  color: string;
  order_index: number;
  completed_skills: number;
  total_skills: number;
  is_completed: boolean;
  skills: SkillPath[];
}

export interface LearningPathResponse {
  course: Course;
  units: UnitPath[];
}

export interface ExercisePublic {
  id: number;
  exercise_type:
    | "multiple_choice"
    | "word_bank"
    | "match_pairs"
    | "fill_blank"
    | "type_answer";
  prompt: string;
  question_text: string | null;
  options: string[] | { left: string[]; right: string[] } | null;
  hint: string | null;
  order_index: number;
  prompt_lang?: string;
  question_lang?: string;
  options_lang?: string[] | { left: string[]; right: string[] } | null;
  correct_answer_lang?: string;
  hint_lang?: string;
}

export interface LessonStartResponse {
  attempt_id: number;
  lesson_id: number;
  lesson_title: string;
  skill_title: string;
  course_language_code?: string;
  target_locale?: string;
  xp_reward: number;
  hearts: number;
  max_hearts: number;
  exercises: ExercisePublic[];
}

export interface CheckPairResponse {
  is_match: boolean;
  hearts_remaining: number;
  out_of_hearts: boolean;
}

export interface SubmitAnswerResponse {
  is_correct: boolean;
  correct_answer: string | Record<string, string>;
  correct_answer_lang?: string;
  explanation: string | null;
  explanation_lang?: string;
  hearts_remaining: number;
  out_of_hearts: boolean;
  already_answered: boolean;
}

export interface CompleteLessonResponse {
  attempt_id: number;
  lesson_id: number;
  xp_earned: number;
  base_xp: number;
  accuracy_bonus_xp: number;
  total_xp: number;
  gems_earned: number;
  total_gems: number;
  accuracy: number;
  mistakes_count: number;
  current_streak: number;
  longest_streak: number;
  today_xp: number;
  daily_xp_goal: number;
  skill_completed: boolean;
  unit_completed: boolean;
  unlocked_next_skill_title: string | null;
  newly_unlocked_achievements: Achievement[];
}

export interface LeaderboardEntry {
  rank: number;
  user_id: number;
  username: string;
  display_name: string;
  avatar_color: string;
  xp: number;
  current_streak: number;
  is_current_user: boolean;
}

export interface ClaimChestResponse {
  gems_awarded: number;
  total_gems: number;
  claimed_chest_unit_ids: number[];
  message: string;
}

export interface RefillHeartsResponse {
  hearts: number;
  max_hearts: number;
  gems: number;
  message: string;
}
