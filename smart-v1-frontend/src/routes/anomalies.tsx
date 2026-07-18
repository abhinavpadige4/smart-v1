import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Search, Filter } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Skeleton } from "@/components/skeleton";
import { getAllAnomalies } from "@/services/api";
import type { AnomalyEvent } from "@/types";

export const Route = createFileRoute("/anomalies")({
  component: AnomaliesPage,
});

type Severity = "all" | "high" | "medium" | "low";

function severityFor(z: number): Severity {
  const abs = Math.abs(z);
  if (abs >= 3) return "high";
  if (abs >= 2) return "medium";
  return "low";
}

function AnomaliesPage() {
  const [rows, setRows] = useState<AnomalyEvent[] | null>(null);
  const [q, setQ] = useState("");
  const [severity, setSeverity] = useState<Severity>("all");
  const [shift, setShift] = useState<string>("all");

  useEffect(() => {
    getAllAnomalies(200)
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

  const shifts = useMemo(() => {
    if (!rows) return [];
    return Array.from(new Set(rows.map((r) => r.shift_name))).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const lower = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (lower && !r.LCLid.toLowerCase().includes(lower) && !r.date.includes(lower))
        return false;
      if (severity !== "all" && severityFor(r.max_z_score) !== severity) return false;
      if (shift !== "all" && r.shift_name !== shift) return false;
      return true;
    });
  }, [rows, q, severity, shift]);

  const highCount = rows?.filter((r) => severityFor(r.max_z_score) === "high").length ?? 0;
  const medCount = rows?.filter((r) => severityFor(r.max_z_score) === "medium").length ?? 0;
  const lowCount = rows?.filter((r) => severityFor(r.max_z_score) === "low").length ?? 0;

  return (
    <AppShell>
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
          Anomalies
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Full anomaly log across all monitored households
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Each row is one day where a household's max z-score deviation was
          flagged as anomalous. Click any row to drill into the affected
          household's forecast and history.
        </p>
      </motion.header>

      {/* Severity KPIs */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            High (|z| ≥ 3)
          </div>
          <div className="text-2xl font-semibold text-[oklch(0.72_0.19_25)]">
            {rows === null ? <Skeleton className="h-7 w-16" /> : highCount}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {"Medium (2 ≤ |z| < 3)"}
          </div>
          <div className="text-2xl font-semibold text-[oklch(0.82_0.17_75)]">
            {rows === null ? <Skeleton className="h-7 w-16" /> : medCount}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {"Low (|z| < 2)"}
          </div>
          <div className="text-2xl font-semibold text-teal">
            {rows === null ? <Skeleton className="h-7 w-16" /> : lowCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="panel p-3 mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-panel-border bg-white/[0.02] flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by household or date"
            className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity)}
            className="bg-white/[0.02] border border-panel-border rounded-md text-xs px-2 py-1.5 outline-none"
          >
            <option value="all">All severities</option>
            <option value="high">High only</option>
            <option value="medium">Medium only</option>
            <option value="low">Low only</option>
          </select>
          <select
            value={shift}
            onChange={(e) => setShift(e.target.value)}
            className="bg-white/[0.02] border border-panel-border rounded-md text-xs px-2 py-1.5 outline-none"
          >
            <option value="all">All shifts</option>
            {shifts.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {rows === null ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          <AlertTriangle className="h-5 w-5 mx-auto mb-2 opacity-50" />
          No anomalies match your filters.
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="grid grid-cols-12 px-5 py-3 text-[10px] uppercase tracking-widest text-muted-foreground border-b border-panel-border bg-white/[0.02]">
            <div className="col-span-3">Household</div>
            <div className="col-span-3">Date</div>
            <div className="col-span-3">Shift</div>
            <div className="col-span-2 text-right">Z-score</div>
            <div className="col-span-1" />
          </div>
          <ul>
            {filtered.map((r, i) => {
              const sev = severityFor(r.max_z_score);
              const tone =
                sev === "high"
                  ? "text-[oklch(0.72_0.19_25)]"
                  : sev === "medium"
                    ? "text-[oklch(0.82_0.17_75)]"
                    : "text-teal";
              return (
                <li
                  key={`${r.LCLid}-${r.date}-${i}`}
                  className="grid grid-cols-12 items-center px-5 py-3 text-sm border-b border-panel-border last:border-b-0 hover:bg-white/[0.03] transition"
                >
                  <div className="col-span-3 font-medium truncate">{r.LCLid}</div>
                  <div className="col-span-3 text-muted-foreground">{r.date}</div>
                  <div className="col-span-3 text-muted-foreground">{r.shift_name}</div>
                  <div className={`col-span-2 text-right font-medium ${tone}`}>
                    Z {r.max_z_score.toFixed(2)}
                  </div>
                  <div className="col-span-1 text-right">
                    <Link
                      to="/household/$LCLid"
                      params={{ LCLid: r.LCLid }}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-panel-border hover:border-teal/40 hover:text-teal transition"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </AppShell>
  );
}
