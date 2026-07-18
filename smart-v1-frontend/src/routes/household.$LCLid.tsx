import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts";
import { Home, Sparkles, TrendingUp, AlertTriangle, Layers, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { HouseholdSearch } from "@/components/household-search";
import { Skeleton } from "@/components/skeleton";
import {
  getUserProfile,
  getUserHistory,
  getUserForecast,
  getUserSegment,
  getUserAnomalies,
} from "@/services/api";
import type {
  UserProfile,
  DailyInsight,
  ShiftForecast,
  SegmentStat,
  AnomalyEvent,
} from "@/types";

export const Route = createFileRoute("/household/$LCLid")({
  component: HouseholdPage,
});

function HouseholdPage() {
  const { LCLid } = Route.useParams();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [history, setHistory] = useState<DailyInsight[] | null>(null);
  const [forecast, setForecast] = useState<ShiftForecast[] | null>(null);
  const [segment, setSegment] = useState<SegmentStat | null>(null);
  const [userAnomalies, setUserAnomalies] = useState<AnomalyEvent[] | null>(null);

  useEffect(() => {
    setProfile(null);
    setHistory(null);
    setForecast(null);
    setSegment(null);
    setUserAnomalies(null);
    Promise.all([
      getUserProfile(LCLid),
      getUserHistory(LCLid),
      getUserForecast(LCLid),
      getUserSegment(LCLid),
      getUserAnomalies(LCLid, 50),
    ])
      .then(([p, h, f, s, a]) => {
        setProfile(p);
        setHistory(h);
        setForecast(f);
        setSegment(s);
        setUserAnomalies(a);
      })
      .catch((err) => {
        console.error("household fetch failed", err);
        setProfile(null);
        setHistory([]);
        setForecast([]);
        setSegment(null);
        setUserAnomalies([]);
      });
  }, [LCLid]);

  const maxIdx = forecast
    ? forecast.reduce((iMax, s, i, arr) => (s.predicted_kwh > arr[iMax].predicted_kwh ? i : iMax), 0)
    : -1;

  const anomalyDay = history?.find((d) => d.anomalies_detected > 0);
  const avgKwh = history && history.length > 0
    ? history.reduce((s, d) => s + d.total_actual_kwh, 0) / history.length
    : 0;
  const avgPred = history && history.length > 0
    ? history.reduce((s, d) => s + d.total_predicted_kwh, 0) / history.length
    : 0;
  const anomalyPct =
    anomalyDay && avgKwh ? ((anomalyDay.total_actual_kwh - avgKwh) / avgKwh) * 100 : 0;
  // Rough z-score approximation from data spread
  const zScore = history && history.length > 0 && anomalyDay
    ? +(
        (anomalyDay.total_actual_kwh - avgKwh) /
        Math.max(
          1,
          Math.sqrt(
            history.reduce((s, d) => s + (d.total_actual_kwh - avgKwh) ** 2, 0) / history.length,
          ),
        )
      ).toFixed(2)
    : 0;

  // Per-house segment stats are computed server-side already; the modal here
  // just feeds them to the gauges and the segment card.
  const segDeviation = segment && segment.avg_predicted_kwh > 0
    ? ((segment.avg_daily_kwh - segment.avg_predicted_kwh) / segment.avg_predicted_kwh) * 100
    : 0;

  return (
    <AppShell>
      {/* Search */}
      <div className="mb-5 max-w-md">
        <HouseholdSearch placeholder="Switch household (e.g. 42)" />
      </div>

      {/* Header */}
      <motion.header
        key={LCLid}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-6 mb-6 flex flex-wrap items-center gap-4"
      >
        <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-[color:var(--electric)] to-[color:var(--neon-purple)] flex items-center justify-center glow-blue">
          <Home className="h-6 w-6 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Household</div>
          <div className="text-2xl font-semibold tracking-tight">{profile?.LCLid ?? LCLid}</div>
        </div>
        {profile ? (
          <div className="flex gap-2 flex-wrap">
            <Badge label="ACORN" value={profile.acorn_group} color="var(--neon-purple)" />
            <Badge label="Tariff" value={profile.tariff} color="var(--electric)" />
          </div>
        ) : (
          <Skeleton className="h-8 w-40" />
        )}
      </motion.header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Forecast */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="glass-card p-6 xl:col-span-2"
        >
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-4 w-4 text-[color:var(--neon-purple)]" />
            <h2 className="text-lg font-semibold">Next 3 Shift Forecast</h2>
          </div>
          {forecast ? (
            <div className="h-[260px]">
              <ResponsiveContainer>
                <BarChart data={forecast} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="shift_name"
                    tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v} kWh`}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    contentStyle={{
                      background: "oklch(0.2 0.03 262)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 12,
                    }}
                  />
                  <Bar
                    dataKey="predicted_kwh"
                    radius={[8, 8, 0, 0]}
                    animationDuration={1200}
                  >
                    {forecast.map((_, i) => (
                      <Cell
                        key={i}
                        fill={
                          i === maxIdx
                            ? "oklch(0.82 0.17 75)"
                            : "oklch(0.68 0.24 305)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Skeleton className="h-[260px]" />
          )}
        </motion.section>

        {/* Z-Score gauge card */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card p-6"
        >
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            <h2 className="text-lg font-semibold">Anomaly Detection</h2>
          </div>
          <ZScoreGauge value={zScore} />
          <div className="mt-4 text-center">
            <div className="text-xs text-muted-foreground uppercase tracking-widest">
              Peak Z-Score
            </div>
            <div className="text-2xl font-semibold text-red-300">{zScore.toFixed(2)}</div>
            <div className="text-xs text-muted-foreground mt-1">
              {anomalyDay ? `Detected on ${anomalyDay.date}` : "No anomalies detected"}
            </div>
          </div>
        </motion.section>

        {/* History */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="glass-card p-6 xl:col-span-2"
        >
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-[color:var(--electric)]" />
            <h2 className="text-lg font-semibold">30-Day Actual vs Predicted</h2>
          </div>
          {history ? (
            <div className="h-[280px]">
              <ResponsiveContainer>
                <LineChart data={history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(d) => d.slice(5)}
                  />
                  <YAxis
                    tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "oklch(0.2 0.03 262)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 12,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="total_actual_kwh"
                    stroke="oklch(0.72 0.19 250)"
                    strokeWidth={2}
                    dot={false}
                    animationDuration={1400}
                  />
                  <Line
                    type="monotone"
                    dataKey="total_predicted_kwh"
                    stroke="oklch(0.68 0.24 305)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={false}
                    animationDuration={1400}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Skeleton className="h-[280px]" />
          )}
        </motion.section>

        {/* AI insight */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="glass-card p-6 relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.28 0.09 305 / 0.4), oklch(0.25 0.06 250 / 0.3))",
          }}
        >
          <div className="absolute -top-20 -right-20 h-48 w-48 rounded-full bg-[color:var(--neon-purple)] opacity-20 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="h-4 w-4 text-[color:var(--neon-purple)]" />
              <h2 className="text-sm uppercase tracking-widest text-muted-foreground">
                AI Insight
              </h2>
            </div>
            <p className="text-base leading-relaxed">
              <span className="text-[color:var(--neon-purple)] font-medium">AI Detected:</span>{" "}
              {anomalyDay ? (
                <>
                  Unusual spike of{" "}
                  <span className="text-white font-semibold">
                    {anomalyDay.total_actual_kwh.toFixed(2)} kWh
                  </span>{" "}
                  on {anomalyDay.date}. This is{" "}
                  <span className="text-amber-300 font-semibold">
                    {anomalyPct.toFixed(0)}% higher
                  </span>{" "}
                  than the 30-day average ({avgKwh.toFixed(2)} kWh).
                </>
              ) : (
                <>Consumption looks stable across the last 30 days. No anomalies flagged.</>
              )}
            </p>
            {anomalyDay && (
              <div className="mt-4 text-xs text-muted-foreground">
                Recorded on {anomalyDay.date}
              </div>
            )}
          </div>
        </motion.section>
      </div>

      {/* Per-household segment + anomalies */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mt-6">
        {/* Segment card */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="glass-card p-6 xl:col-span-1"
        >
          <div className="flex items-center gap-2 mb-3">
            <Layers className="h-4 w-4 text-teal" />
            <h2 className="text-lg font-semibold">Segment</h2>
          </div>
          {segment ? (
            <>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                ACORN group
              </div>
              <div className="text-base font-semibold mt-0.5 text-teal">
                {segment.acorn_group}
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs mt-4">
                <div className="rounded-md border border-panel-border bg-white/[0.02] px-3 py-2">
                  <div className="text-muted-foreground">Daily kWh</div>
                  <div className="text-base font-medium mt-1">
                    {segment.avg_daily_kwh.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border border-panel-border bg-white/[0.02] px-3 py-2">
                  <div className="text-muted-foreground">Predicted kWh</div>
                  <div className="text-base font-medium mt-1">
                    {segment.avg_predicted_kwh.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border border-panel-border bg-white/[0.02] px-3 py-2">
                  <div className="text-muted-foreground">Δ vs predicted</div>
                  <div
                    className={`text-base font-medium mt-1 ${segDeviation > 5 ? "text-[oklch(0.72_0.19_25)]" : segDeviation < -5 ? "text-teal" : ""}`}
                  >
                    {segDeviation >= 0 ? "+" : ""}
                    {segDeviation.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-md border border-panel-border bg-white/[0.02] px-3 py-2">
                  <div className="text-muted-foreground">Anomaly rate</div>
                  <div className="text-base font-medium mt-1">
                    {(segment.anomaly_rate * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
              <Link
                to="/segment"
                className="mt-4 inline-flex items-center gap-1 text-xs text-teal hover:underline"
              >
                View segment comparison <ArrowRight className="h-3 w-3" />
              </Link>
            </>
          ) : (
            <Skeleton className="h-40" />
          )}
        </motion.section>

        {/* Per-house anomalies log */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="glass-card p-6 xl:col-span-2"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <h2 className="text-lg font-semibold">Anomaly log for this household</h2>
            </div>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              {userAnomalies === null
                ? "—"
                : `${userAnomalies.length} event${userAnomalies.length === 1 ? "" : "s"}`}
            </span>
          </div>
          {userAnomalies === null ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : userAnomalies.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No anomalies detected for {LCLid} in the recorded window. Consumption looks
              stable.
            </p>
          ) : (
            <div className="overflow-hidden rounded-md border border-panel-border">
              <div className="grid grid-cols-12 px-4 py-2 text-[10px] uppercase tracking-widest text-muted-foreground bg-white/[0.02]">
                <div className="col-span-4">Date</div>
                <div className="col-span-5">Shift</div>
                <div className="col-span-3 text-right">|z|</div>
              </div>
              <ul>
                {userAnomalies.map((r, i) => {
                  const abs = Math.abs(r.max_z_score);
                  const tone =
                    abs >= 3
                      ? "text-[oklch(0.72_0.19_25)]"
                      : abs >= 2
                        ? "text-[oklch(0.82_0.17_75)]"
                        : "text-teal";
                  return (
                    <li
                      key={`${r.date}-${i}`}
                      className="grid grid-cols-12 items-center px-4 py-2 text-sm border-t border-panel-border hover:bg-white/[0.03] transition"
                    >
                      <div className="col-span-4 text-muted-foreground">{r.date}</div>
                      <div className="col-span-5 text-muted-foreground truncate">
                        {r.shift_name}
                      </div>
                      <div className={`col-span-3 text-right font-medium ${tone}`}>
                        Z {r.max_z_score.toFixed(2)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </motion.section>
      </div>
    </AppShell>
  );
}

function Badge({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div
      className="px-3 py-1.5 rounded-lg border text-xs flex items-center gap-2"
      style={{
        background: `color-mix(in oklab, ${color} 12%, transparent)`,
        borderColor: `color-mix(in oklab, ${color} 40%, transparent)`,
      }}
    >
      <span className="text-muted-foreground uppercase tracking-widest">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function ZScoreGauge({ value }: { value: number }) {
  // Map 0..4 z-score to angle -90..90
  const clamped = Math.max(0, Math.min(4, value));
  const angle = -90 + (clamped / 4) * 180;
  const R = 80;
  const cx = 100;
  const cy = 100;
  // Arc segments: green, amber, red
  const arc = (start: number, end: number, color: string) => {
    const s = ((start - 90) * Math.PI) / 180;
    const e = ((end - 90) * Math.PI) / 180;
    const x1 = cx + R * Math.cos(s);
    const y1 = cy + R * Math.sin(s);
    const x2 = cx + R * Math.cos(e);
    const y2 = cy + R * Math.sin(e);
    const large = end - start > 180 ? 1 : 0;
    return (
      <path
        d={`M ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2}`}
        stroke={color}
        strokeWidth={12}
        fill="none"
        strokeLinecap="round"
      />
    );
  };
  return (
    <div className="flex items-center justify-center">
      <svg viewBox="0 0 200 120" className="w-full max-w-[240px]">
        {arc(0, 60, "oklch(0.75 0.19 155)")}
        {arc(65, 120, "oklch(0.82 0.17 75)")}
        {arc(125, 180, "oklch(0.68 0.24 25)")}
        {/* Needle */}
        <motion.line
          x1={cx}
          y1={cy}
          x2={cx}
          y2={cy - R + 8}
          stroke="white"
          strokeWidth={3}
          strokeLinecap="round"
          initial={{ rotate: -90 }}
          animate={{ rotate: angle }}
          transition={{ type: "spring", stiffness: 60, damping: 12 }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        />
        <circle cx={cx} cy={cy} r={6} fill="white" />
      </svg>
    </div>
  );
}
