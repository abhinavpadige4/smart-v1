export interface OverviewStats {
  total_kwh: number;
  active_users: number;
  anomalies_today: number;
  model_accuracy: number;
}

export interface AnomalyEvent {
  LCLid: string;
  date: string;
  max_z_score: number;
  shift_name: string;
}

export interface DailyInsight {
  date: string;
  total_actual_kwh: number;
  total_predicted_kwh: number;
  anomalies_detected: number;
}

export interface ShiftForecast {
  shift_name: string;
  predicted_kwh: number;
}

export interface ChatResponse {
  reply: string;
  sources?: string[];
}

export interface UserProfile {
  LCLid: string;
  acorn_group: string;
  tariff: string;
}

export interface FleetForecast {
  target_date: string;
  horizon: string;
  total_predicted_kwh: number;
  shifts: ShiftForecast[];
}

export interface SegmentStat {
  acorn_group: string;
  household_count: number;
  avg_daily_kwh: number;
  avg_predicted_kwh: number;
  anomaly_rate: number;
}

export interface RecommendationItem {
  id: string;
  title: string;
  description: string;
  category: string;
  impact_kwh_per_month: number;
  impact_gbp_per_month: number;
  difficulty: "easy" | "medium" | "hard";
  affected_households: number;
}
