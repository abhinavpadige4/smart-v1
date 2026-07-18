import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { ArrowRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { HouseholdSearch } from "@/components/household-search";
import { Skeleton } from "@/components/skeleton";
import { useCountUp } from "@/hooks/use-count-up";
import {
  getOverviewStats,
  getRecentAnomalies,
  getGlobalHistory,
} from "@/services/api";
import type { OverviewStats, AnomalyEvent, DailyInsight } from "@/types";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: DashboardPage,
});

function DashboardPage() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyEvent[] | null>(null);
  const [history, setHistory] = useState<DailyInsight[] | null>(null);

  useEffect(() => {
    Promise.all([getOverviewStats(), getRecentAnomalies(), getGlobalHistory()])
      .then(([s, a, h]) => {
        setStats(s);
        setAnomalies(a);
        setHistory(h);
      })
      .catch((err) => {
        console.error("dashboard fetch failed", err);
        setStats(null);
        setAnomalies([]);
        setHistory([]);
      });
  }, []);

  // Derive live KPIs from the real data we fetched.
  const totalKwh = stats?.total_kwh ?? 0;
  const totalHouseholds = stats?.active_users ?? 0;
  const anomaliesToday = stats?.anomalies_today ?? 0;
  const modelAccuracy = stats?.model_accuracy ?? 0;

  // Most recent actual kWh per *household* (= grid total / households on most recent day).
  const recentDate = history && history.length > 0 ? history[history.length - 1].date : null;
  const recentActualPerHousehold =
    recentDate && totalHouseholds > 0
      ? (history!.find((d) => d.date === recentDate)?.total_actual_kwh ?? 0) / totalHouseholds
      : 0;
  const recentPredictedPerHousehold =
    recentDate && totalHouseholds > 0
      ? (history!.find((d) => d.date === recentDate)?.total_predicted_kwh ?? 0) / totalHouseholds
      : 0;

  // 30-day average per household
  const days = history && history.length > 0 ? history.length : 0;
  const avgPerHousehold =
    days > 0 && totalHouseholds > 0
      ? history!.reduce((s, d) => s + d.total_actual_kwh, 0) / days / totalHouseholds
      : 0;

  // Cluster label: derived from real KPIs.
  // "Evening-heavy" / "Anomaly-heavy" only used when there is no
  // household-level info; this is a grid-level cluster signal.
  const anomalyRate =
    totalHouseholds > 0 ? anomaliesToday / totalHouseholds : 0;
  const clusterLabel =
    totalHouseholds === 0
      ? "—"
      : anomalyRate > 0.05
        ? "Anomaly-heavy"
        : anomalyRate > 0.01
          ? "Mixed"
          : "Normal";

  // Estimated monthly £ saving per household: (avg - predicted) kWh * 30 days * £0.34/kWh * model accuracy.
  const TARIFF_GBP_PER_KWH = 0.34;
  const residual = Math.max(avgPerHousehold - recentPredictedPerHousehold, 0);
  const monthlySaving = residual * 30 * TARIFF_GBP_PER_KWH * (modelAccuracy || 0);

  return (
    <AppShell>
      {/* Household lookup */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 max-w-md"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
          Look up a household
        </div>
        <HouseholdSearch />
      </motion.div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <KpiCard
          label="Yesterday"
          value={
            recentDate && recentActualPerHousehold > 0
              ? recentActualPerHousehold
              : null
          }
          suffix=" kWh"
          decimals={1}
          tone="danger"
          delay={0}
        />
        <KpiCard
          label="30-day avg"
          value={avgPerHousehold > 0 ? avgPerHousehold : null}
          suffix=" kWh"
          decimals={1}
          tone="neutral"
          delay={0.05}
        />
        <KpiCard
          label="Cluster"
          textValue={stats ? clusterLabel : null}
          tone="neutral"
          delay={0.1}
        />
        <KpiCard
          label="Est. monthly saving"
          value={monthlySaving > 0 ? monthlySaving : null}
          prefix="£"
          decimals={2}
          tone="teal"
          delay={0.15}
        />
      </div>

      {/* Chart */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="panel p-6 mb-8"
      >
        <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-sm font-semibold">Daily consumption</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Last 14 days · kWh
            </p>
          </div>
          <div className="text-xs text-muted-foreground">Rolling window</div>
        </div>
        {history ? <GlobalChart data={history} /> : <Skeleton className="h-[280px]" />}
      </motion.section>

      {/* Anomalies + insights */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="panel p-5 xl:col-span-2"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent anomalies</h2>
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
              Live
            </span>
          </div>
          <div className="space-y-2">
            {anomalies
              ? anomalies.map((a, i) => <AnomalyItem key={a.LCLid + i} anomaly={a} index={i} />)
              : Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="panel p-5"
        >
          <h2 className="text-sm font-semibold mb-3">Grid snapshot</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="text-foreground font-medium">{totalKwh.toLocaleString()}</span>{" "}
            kWh consumed across{" "}
            <span className="text-foreground font-medium">{totalHouseholds.toLocaleString()}</span>{" "}
            households.{" "}
            <span className="text-[oklch(0.72_0.19_25)] font-medium">
              {anomaliesToday}
            </span>{" "}
            anomalies flagged on the latest day · model accuracy{" "}
            <span className="text-teal font-medium">
              {(modelAccuracy * 100).toFixed(1)}%
            </span>
            .
          </p>
        </motion.section>
      </div>
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  textValue,
  prefix = "",
  suffix = "",
  decimals = 0,
  tone,
  delay,
}: {
  label: string;
  value?: number | null;
  textValue?: string | null;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  tone: "danger" | "teal" | "neutral";
  delay: number;
}) {
  const toneClass =
    tone === "danger"
      ? "text-[oklch(0.72_0.19_25)]"
      : tone === "teal"
        ? "text-teal"
        : "text-foreground";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      whileHover={{ y: -2 }}
      className="panel p-4"
    >
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
        {label}
      </div>
      <div className={`text-2xl font-semibold tracking-tight ${toneClass}`}>
        {textValue !== undefined ? (
          textValue === null ? (
            <Skeleton className="h-7 w-28" />
          ) : (
            textValue
          )
        ) : value === null || value === undefined ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <AnimatedNumber value={value} decimals={decimals} prefix={prefix} suffix={suffix} />
        )}
      </div>
    </motion.div>
  );
}

function AnimatedNumber({
  value,
  decimals,
  prefix,
  suffix,
}: {
  value: number;
  decimals: number;
  prefix: string;
  suffix: string;
}) {
  const v = useCountUp(value, 1200, decimals);
  const formatted =
    decimals === 0
      ? Math.round(v).toLocaleString()
      : v.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });
  return (
    <span>
      {prefix}
      {formatted}
      <span className="text-sm text-muted-foreground font-normal">{suffix}</span>
    </span>
  );
}

function GlobalChart({ data }: { data: DailyInsight[] }) {
  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 20, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gTeal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="oklch(0.84 0.13 180)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="oklch(0.84 0.13 180)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: "oklch(0.62 0.02 235)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(d) => d.slice(5)}
          />
          <YAxis
            tick={{ fill: "oklch(0.62 0.02 235)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${Math.round(v / 1000)}k`}
          />
          <Tooltip
            contentStyle={{
              background: "oklch(0.21 0.02 240)",
              border: "1px solid oklch(1 0 0 / 0.08)",
              borderRadius: 8,
              fontSize: 12,
            }}
            labelStyle={{ color: "oklch(0.7 0.02 235)" }}
          />
          <Area
            type="monotone"
            dataKey="total_actual_kwh"
            name="Actual"
            stroke="oklch(0.85 0.16 90)"
            strokeWidth={2}
            fill="url(#gTeal)"
            isAnimationActive
            animationDuration={1200}
            dot={{ r: 3, fill: "oklch(0.85 0.16 90)", strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function AnomalyItem({ anomaly, index }: { anomaly: AnomalyEvent; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.3 + index * 0.05 }}
      className="flex items-center justify-between gap-3 px-4 py-3 rounded-md border border-panel-border bg-white/[0.02] hover:bg-white/[0.04] transition"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium truncate">{anomaly.LCLid}</span>
          <span className="text-[10px] text-muted-foreground">{anomaly.date}</span>
        </div>
        <div className="text-xs text-muted-foreground mt-0.5 truncate">
          {anomaly.shift_name}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs font-medium text-[oklch(0.72_0.19_25)]">
          Z {anomaly.max_z_score.toFixed(2)}
        </span>
        <Link
          to="/household/$LCLid"
          params={{ LCLid: anomaly.LCLid }}
          className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded border border-panel-border hover:border-teal/40 hover:text-teal transition"
        >
          Inspect <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </motion.div>
  );
}
