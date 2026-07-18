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
  Cell,
} from "recharts";
import { TrendingUp, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Skeleton } from "@/components/skeleton";
import { getFleetForecast } from "@/services/api";
import type { FleetForecast } from "@/types";

export const Route = createFileRoute("/forecast")({
  component: ForecastPage,
});

function ForecastPage() {
  const [days, setDays] = useState(1);
  const [data, setData] = useState<FleetForecast[] | null>(null);

  useEffect(() => {
    setData(null);
    getFleetForecast(days).then(setData).catch(() => setData([]));
  }, [days]);

  const total = data
    ? data.reduce((s, d) => s + d.total_predicted_kwh, 0)
    : 0;

  return (
    <AppShell>
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6"
      >
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
          Forecast
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Shift-level demand forecasts across the fleet
        </h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Per-shift predicted kWh split into Night (00-08), Morning (08-16) and
          Evening (16-24) buckets. Choose a horizon to see how the next day or
          week shapes up across the entire grid.
        </p>
      </motion.header>

      {/* Horizon selector + KPI */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Horizon
          </div>
          <div className="flex gap-2">
            {[1, 3, 7].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`text-xs px-3 py-1.5 rounded-md border transition flex items-center gap-1.5 ${
                  days === d
                    ? "bg-teal/10 border-teal/40 text-teal"
                    : "border-panel-border hover:border-teal/30 text-muted-foreground hover:text-foreground"
                }`}
              >
                {d} day{d > 1 ? "s" : ""}
                <ChevronRight className="h-3 w-3 opacity-60" />
              </button>
            ))}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Total predicted
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {data ? (
              <>
                {total.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                <span className="text-sm text-muted-foreground font-normal ml-1">
                  kWh
                </span>
              </>
            ) : (
              <Skeleton className="h-7 w-32" />
            )}
          </div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
            Buckets
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {data ? (
              <span className="flex items-center gap-2 text-teal">
                <TrendingUp className="h-5 w-5" />3 shifts / day
              </span>
            ) : (
              <Skeleton className="h-7 w-24" />
            )}
          </div>
        </div>
      </div>

      {/* Per-day forecast cards */}
      {data === null ? (
        <Skeleton className="h-[320px]" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data.map((d, i) => (
            <DayCard key={d.target_date + i} forecast={d} />
          ))}
        </div>
      )}
    </AppShell>
  );
}

function DayCard({ forecast }: { forecast: FleetForecast }) {
  const max = forecast.shifts.reduce(
    (m, s) => (s.predicted_kwh > m ? s.predicted_kwh : m),
    0,
  );
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="panel p-5"
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {forecast.horizon}
          </div>
          <div className="text-lg font-semibold mt-0.5">
            {forecast.target_date || "—"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Total
          </div>
          <div className="text-base font-medium text-teal">
            {forecast.total_predicted_kwh.toLocaleString(undefined, {
              maximumFractionDigits: 1,
            })}{" "}
            <span className="text-xs text-muted-foreground">kWh</span>
          </div>
        </div>
      </div>
      <div className="h-[220px]">
        <ResponsiveContainer>
          <BarChart data={forecast.shifts} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="oklch(1 0 0 / 0.05)" vertical={false} />
            <XAxis
              dataKey="shift_name"
              tick={{ fill: "oklch(0.62 0.02 235)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: string) => v.split(" ")[0]}
            />
            <YAxis
              tick={{ fill: "oklch(0.62 0.02 235)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => v.toFixed(1)}
            />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.04)" }}
              contentStyle={{
                background: "oklch(0.21 0.02 240)",
                border: "1px solid oklch(1 0 0 / 0.08)",
                borderRadius: 8,
                fontSize: 12,
              }}
            />
            <Bar dataKey="predicted_kwh" radius={[6, 6, 0, 0]} animationDuration={1000}>
              {forecast.shifts.map((s, idx) => (
                <Cell
                  key={idx}
                  fill={
                    s.predicted_kwh === max
                      ? "oklch(0.84 0.13 180)"
                      : "oklch(0.72 0.19 250)"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </motion.div>
  );
}
