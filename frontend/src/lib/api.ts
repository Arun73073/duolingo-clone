import {
  CheckPairResponse,
  ClaimChestResponse,
  CompleteLessonResponse,
  Course,
  LeaderboardEntry,
  LearningPathResponse,
  LessonStartResponse,
  RefillHeartsResponse,
  SubmitAnswerResponse,
  UserProfile,
} from "./types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    let code: string | undefined;

    try {
      const data = await response.json();
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (data.detail && typeof data.detail === "object") {
        message = data.detail.message || message;
        code = data.detail.code;
      }
    } catch {
      // Ignore JSON parsing error if response body is empty
    }

    throw new ApiError(message, response.status, code);
  }

  return response.json() as Promise<T>;
}

export function getCourses(): Promise<Course[]> {
  return apiRequest<Course[]>("/api/courses");
}

export function getLearningPath(courseId?: number): Promise<LearningPathResponse> {
  const query = courseId ? `?course_id=${courseId}` : "";
  return apiRequest<LearningPathResponse>(`/api/learning-path${query}`);
}

export function getUserProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>("/api/users/me");
}

export function switchActiveCourse(courseId: number): Promise<UserProfile> {
  return apiRequest<UserProfile>("/api/users/me/course", {
    method: "PATCH",
    body: JSON.stringify({ course_id: courseId }),
  });
}

export function updateUserSettings(payload: {
  display_name?: string;
  daily_xp_goal?: number;
  active_course_id?: number;
  sound_effects?: boolean;
  spoken_audio?: boolean;
  auto_pronounce?: boolean;
  speech_speed?: "normal" | "slow";
  animations_enabled?: boolean;
  daily_reminder?: boolean;
}): Promise<UserProfile> {
  return apiRequest<UserProfile>("/api/users/me/settings", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function claimUnitChest(unitId: number): Promise<ClaimChestResponse> {
  return apiRequest<ClaimChestResponse>("/api/users/me/claim-chest", {
    method: "POST",
    body: JSON.stringify({ unit_id: unitId }),
  });
}

export interface TtsStatusResponse {
  provider: string;
  provider_label: string;
  english_voice: string;
  hindi_voice: string | null;
  hindi_available?: boolean;
  voices: Record<string, string>;
  configured: boolean;
  is_free?: boolean;
  install_instructions?: string | null;
}

export function getTtsStatus(): Promise<TtsStatusResponse> {
  return apiRequest<TtsStatusResponse>("/api/tts/status");
}

export function refillHearts(
  method: "gems" | "practice"
): Promise<RefillHeartsResponse> {
  return apiRequest<RefillHeartsResponse>("/api/users/me/refill-hearts", {
    method: "POST",
    body: JSON.stringify({ method }),
  });
}

export function getLeaderboard(): Promise<LeaderboardEntry[]> {
  return apiRequest<LeaderboardEntry[]>("/api/leaderboard");
}

export function startLesson(lessonId: number): Promise<LessonStartResponse> {
  return apiRequest<LessonStartResponse>(`/api/lessons/${lessonId}/start`, {
    method: "POST",
  });
}

export function checkSinglePair(
  attemptId: number,
  exerciseId: number,
  leftItem: string,
  rightItem: string
): Promise<CheckPairResponse> {
  return apiRequest<CheckPairResponse>(
    `/api/lessons/attempts/${attemptId}/check-pair`,
    {
      method: "POST",
      body: JSON.stringify({
        exercise_id: exerciseId,
        left_item: leftItem,
        right_item: rightItem,
      }),
    }
  );
}

export function submitExerciseAnswer(
  attemptId: number,
  exerciseId: number,
  userAnswer: string | Record<string, string>
): Promise<SubmitAnswerResponse> {
  return apiRequest<SubmitAnswerResponse>(
    `/api/lessons/attempts/${attemptId}/answer`,
    {
      method: "POST",
      body: JSON.stringify({
        exercise_id: exerciseId,
        user_answer: userAnswer,
      }),
    }
  );
}

export function completeLesson(
  attemptId: number
): Promise<CompleteLessonResponse> {
  return apiRequest<CompleteLessonResponse>(
    `/api/lessons/attempts/${attemptId}/complete`,
    {
      method: "POST",
    }
  );
}
