import type {
  OverviewStats,
  AnomalyEvent,
  DailyInsight,
  ShiftForecast,
  ChatResponse,
  UserProfile,
  FleetForecast,
  SegmentStat,
  RecommendationItem,
} from "@/types";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`API ${path} failed: ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export const getOverviewStats = (): Promise<OverviewStats> =>
  apiFetch<OverviewStats>("/api/overview");

export const getRecentAnomalies = (): Promise<AnomalyEvent[]> =>
  apiFetch<AnomalyEvent[]>("/api/anomalies/recent?limit=5");

export const getGlobalHistory = (): Promise<DailyInsight[]> =>
  apiFetch<DailyInsight[]>("/api/history/global?days=14");

export const getUserProfile = (LCLid: string): Promise<UserProfile> =>
  apiFetch<UserProfile>(`/api/households/${encodeURIComponent(LCLid)}/profile`);

export const getUserHistory = (LCLid: string): Promise<DailyInsight[]> =>
  apiFetch<DailyInsight[]>(`/api/households/${encodeURIComponent(LCLid)}/history?days=30`);

export const getUserForecast = (LCLid: string): Promise<ShiftForecast[]> =>
  apiFetch<ShiftForecast[]>(`/api/households/${encodeURIComponent(LCLid)}/forecast`);

export const postChat = (message: string): Promise<ChatResponse> =>
  apiFetch<ChatResponse>("/api/assistant/chat", {
    method: "POST",
    body: JSON.stringify({ message }),
  });

export const getFleetForecast = (days = 1): Promise<FleetForecast[]> =>
  apiFetch<FleetForecast[]>(`/api/forecast/fleet?days=${days}`);

export const getSegments = (): Promise<SegmentStat[]> =>
  apiFetch<SegmentStat[]>("/api/segments");

export const getAllAnomalies = (limit = 100): Promise<AnomalyEvent[]> =>
  apiFetch<AnomalyEvent[]>(`/api/anomalies?limit=${limit}`);

export const getRecommendations = (): Promise<RecommendationItem[]> =>
  apiFetch<RecommendationItem[]>("/api/recommendations");

export const getUserSegment = (LCLid: string): Promise<SegmentStat> =>
  apiFetch<SegmentStat>(`/api/households/${encodeURIComponent(LCLid)}/segment`);

export const getUserAnomalies = (
  LCLid: string,
  limit = 50,
): Promise<AnomalyEvent[]> =>
  apiFetch<AnomalyEvent[]>(
    `/api/households/${encodeURIComponent(LCLid)}/anomalies?limit=${limit}`,
  );