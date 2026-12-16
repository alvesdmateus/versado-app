import { apiClient } from "./api-client";

export interface DashboardStats {
  mastered: number;
  dueToday: number;
  accuracy: number;
  streakDays: number;
  streakActive: boolean;
  decks: Array<{
    id: string;
    name: string;
    cardCount: number;
    coverImageUrl: string | null;
    tags: string[];
    progress: number;
    /** The counts are missing in stats cached before these fields existed. */
    dueCount?: number;
    masteredCount?: number;
    newCount?: number;
  }>;
}

export interface DailyActivity {
  date: string;
  sessions: number;
  cardsStudied: number;
  correctCount: number;
}

export interface DashboardHistory {
  days: DailyActivity[];
}

export const dashboardApi = {
  getStats() {
    return apiClient<DashboardStats>("/api/dashboard");
  },
  /** The last 90 days, oldest first and ending today, where the learner is. */
  getHistory() {
    const timeZone = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    return apiClient<DashboardHistory>(`/api/dashboard/history?timeZone=${timeZone}`);
  },
};
