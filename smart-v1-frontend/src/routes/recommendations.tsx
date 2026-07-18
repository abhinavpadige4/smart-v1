import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  Coins,
  Zap,
  Clock,
  HardDrive,
  Wand2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Skeleton } from "@/components/skeleton";
import { getRecommendations } from "@/services/api";
import type { RecommendationItem } from "@/types";

export const Route = createFileRoute("/recommendations")({
  component: RecommendationsPage,
});

function categoryIcon(category: string) {
  switch (category) {
    case "tariff":
      return Coins;
    case "appliance":
      return HardDrive;
    case "shift-load":
      return Clock;
    default:
      return Zap;
  }
}

function difficultyTone(d: RecommendationItem["difficulty"]) {
  if (d === "easy") return "text-teal border-teal/40 bg-teal/10";
  if (d === "medium") return "text-[oklch(0.82_0.17_75)] border-[oklch(0.82_0.17_75)/0.4] bg-[oklch(0.82_0.17_75)/0.1]";
  return "text-[oklch(0.72_0.19_25)] border-[oklch(0.72_0.19_25)/0.4] bg-[oklch(0.72_0.19_25)/0.1]";
}

function RecommendationsPage() {
  const [items, setItems] = useState<RecommendationItem[] | null>(null);
  const [filter, setFilter] = useState<"all" | "easy" | "medium" | "hard">("all");

  useEffect(() => {
    getRecommendations()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  const visible = useMemo(
    () => (items ?? []).filter((r) => filter === "all" || r.difficulty === filter),
    [items, filter],
  );

  const totals = useMemo(() => {
    if (!items) return { kwh: 0, gbp: 0, hh: 0 };
    return items.reduce(
      (acc, r) => ({
        kwh: acc.kwh + r.impact_kwh_per_month,
        gbp: acc.gbp + r.impact_gbp_per_month,
        hh: acc.hh + r.affected_households,
      }),
      { kwh: 0, gbp: 0, hh: 0 },
    );
  }, [items]);

  const maxGbp = useMemo(
    () => Math.max(1, ...(items ?? []).map((r) => r.impact_gbp_per_month)),
    [items],
  );

  return (
    <AppShell>
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
          Recommendations
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          AI-generated savings actions ranked by monthly impact
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Each card is one optimisation lever the model has identified across the
          fleet. The £ / kWh figures are conservative blended-tariff estimates and
          recalculated whenever the underlying segment data changes.
        </p>
      </motion.header>

      {/* Totals card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Est. monthly saving (fleet)
          </div>
          <div className="text-2xl font-semibold tracking-tight text-teal">
            {items === null ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <>
                £{totals.gbp.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </>
            )}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Est. kWh saved / month
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {items === null ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <>
                {totals.kwh.toLocaleString(undefined, { maximumFractionDigits: 0 })}{" "}
                <span className="text-sm text-muted-foreground font-normal">
                  kWh
                </span>
              </>
            )}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Households impacted
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {items === null ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              totals.hh.toLocaleString()
            )}
          </div>
        </div>
      </div>

      {/* Difficulty filter */}
      <div className="flex items-center gap-2 mb-4">
        <Wand2 className="h-4 w-4 text-muted-foreground" />
        <div className="flex gap-2">
          {(["all", "easy", "medium", "hard"] as const).map((d) => (
            <button
              key={d}
              onClick={() => setFilter(d)}
              className={`text-xs px-3 py-1.5 rounded-md border transition ${
                filter === d
                  ? "bg-teal/10 border-teal/40 text-teal"
                  : "border-panel-border hover:border-teal/30 text-muted-foreground hover:text-foreground"
              }`}
            >
              {d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Cards */}
      {items === null ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visible.map((r, i) => (
            <RecCard key={r.id} item={r} index={i} maxGbp={maxGbp} />
          ))}
        </div>
      )}
    </AppShell>
  );
}

function RecCard({
  item,
  index,
  maxGbp,
}: {
  item: RecommendationItem;
  index: number;
  maxGbp: number;
}) {
  const Icon = categoryIcon(item.category);
  const pct = Math.min(100, (item.impact_gbp_per_month / maxGbp) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="panel p-5 hover:bg-white/[0.03] transition"
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-teal/20 to-[color:var(--neon-purple)]/20 border border-panel-border flex items-center justify-center">
            <Icon className="h-4 w-4 text-teal" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
              {item.category.replace("-", " ")}
            </div>
            <div className="text-base font-semibold tracking-tight mt-0.5">
              {item.title}
            </div>
          </div>
        </div>
        <span
          className={`shrink-0 text-[10px] uppercase tracking-widest px-2 py-1 rounded-md border ${difficultyTone(
            item.difficulty,
          )}`}
        >
          {item.difficulty}
        </span>
      </div>

      <p className="text-sm text-muted-foreground leading-relaxed mb-4">
        {item.description}
      </p>

      {/* Impact bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Monthly £ saving</span>
          <span className="text-teal font-semibold">
            £{item.impact_gbp_per_month.toLocaleString(undefined, {
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
        <div className="h-2 rounded-full bg-white/[0.04] overflow-hidden border border-panel-border">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.9, ease: "easeOut" }}
            className="h-full bg-gradient-to-r from-teal to-[color:var(--neon-purple)]"
          />
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground flex items-center gap-1.5">
            <Sparkles className="h-3 w-3" />
            kWh / month
          </span>
          <span className="font-medium">
            {item.impact_kwh_per_month.toLocaleString(undefined, {
              maximumFractionDigits: 1,
            })}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Households affected</span>
          <span>{item.affected_households.toLocaleString()}</span>
        </div>
      </div>
    </motion.div>
  );
}
