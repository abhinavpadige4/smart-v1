import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Layers, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Skeleton } from "@/components/skeleton";
import { getSegments } from "@/services/api";
import type { SegmentStat } from "@/types";

export const Route = createFileRoute("/segment")({
  component: SegmentPage,
});

function SegmentPage() {
  const [segments, setSegments] = useState<SegmentStat[] | null>(null);

  useEffect(() => {
    getSegments()
      .then(setSegments)
      .catch(() => setSegments([]));
  }, []);

  const totalHouseholds = segments
    ? segments.reduce((s, x) => s + x.household_count, 0)
    : 0;

  return (
    <AppShell>
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
          Segments
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Cluster-level insights across ACORN groups
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Households are bucketed into the five ACORN segments. Average consumption,
          forecast baseline and anomaly rates are rolled up per group so you can
          spot which clusters consume most and which behave most erratically.
        </p>
      </motion.header>

      {/* Overview KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Active segments
          </div>
          <div className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            {segments ? (
              <>
                <Layers className="h-5 w-5 text-teal" />
                {segments.filter((s) => s.household_count > 0).length} / {segments.length}
              </>
            ) : (
              <Skeleton className="h-7 w-24" />
            )}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Households bucketed
          </div>
          <div className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            {segments ? (
              <>
                <Users className="h-5 w-5 text-teal" />
                {totalHouseholds.toLocaleString()}
              </>
            ) : (
              <Skeleton className="h-7 w-24" />
            )}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Highest-consuming segment
          </div>
          <div className="text-lg font-semibold tracking-tight">
            {segments ? topConsumer(segments) : <Skeleton className="h-6 w-40" />}
          </div>
        </div>
      </div>

      {/* Per-segment comparison chart */}
      {segments === null ? (
        <Skeleton className="h-[300px] mb-6" />
      ) : (
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="panel p-6 mb-6"
        >
          <h2 className="text-sm font-semibold mb-4">
            Avg daily kWh vs predicted (per household)
          </h2>
          <div className="h-[280px]">
            <ResponsiveContainer>
              <BarChart data={segments} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                <XAxis
                  dataKey="acorn_group"
                  tick={{ fill: "oklch(0.62 0.02 235)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "oklch(0.62 0.02 235)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "oklch(0.21 0.02 240)",
                    border: "1px solid oklch(1 0 0 / 0.08)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="avg_daily_kwh"
                  name="Actual kWh"
                  fill="oklch(0.84 0.13 180)"
                  radius={[6, 6, 0, 0]}
                  animationDuration={1000}
                />
                <Bar
                  dataKey="avg_predicted_kwh"
                  name="Predicted kWh"
                  fill="oklch(0.68 0.24 305)"
                  radius={[6, 6, 0, 0]}
                  animationDuration={1000}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.section>
      )}

      {/* Segment cards */}
      {segments === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {segments.map((s, i) => (
            <SegmentCard key={s.acorn_group} segment={s} index={i} />
          ))}
        </div>
      )}
    </AppShell>
  );
}

function topConsumer(segments: SegmentStat[]) {
  const winner = segments
    .filter((s) => s.household_count > 0)
    .reduce<SegmentStat | null>(
      (best, cur) => (best === null || cur.avg_daily_kwh > best.avg_daily_kwh ? cur : best),
      null,
    );
  if (!winner) return "—";
  return (
    <span className="text-teal">{winner.acorn_group}</span>
  );
}

function SegmentCard({ segment, index }: { segment: SegmentStat; index: number }) {
  const deviation =
    segment.avg_predicted_kwh > 0
      ? ((segment.avg_daily_kwh - segment.avg_predicted_kwh) /
          segment.avg_predicted_kwh) *
        100
      : 0;
  const anomalyPct = (segment.anomaly_rate * 100).toFixed(1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="panel p-5 hover:bg-white/[0.03] transition"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Segment
          </div>
          <div className="text-sm font-semibold truncate mt-0.5">
            {segment.acorn_group}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Households
          </div>
          <div className="text-sm font-semibold text-teal">
            {segment.household_count.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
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
            className={`text-base font-medium mt-1 ${
              deviation > 5
                ? "text-[oklch(0.72_0.19_25)]"
                : deviation < -5
                  ? "text-teal"
                  : ""
            }`}
          >
            {deviation >= 0 ? "+" : ""}
            {deviation.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-md border border-panel-border bg-white/[0.02] px-3 py-2">
          <div className="text-muted-foreground">Anomaly rate</div>
          <div className="text-base font-medium mt-1">{anomalyPct}%</div>
        </div>
      </div>
    </motion.div>
  );
}
