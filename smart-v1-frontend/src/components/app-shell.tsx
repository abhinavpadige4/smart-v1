import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Home,
  TrendingUp,
  Layers,
  AlertTriangle,
  Sparkles,
  MessageSquare,
  Zap,
  Menu,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getRecentAnomalies } from "@/services/api";

const DEFAULT_HOUSEHOLD = "MAC000246";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [recentLclid, setRecentLclid] = useState<string>(DEFAULT_HOUSEHOLD);

  useEffect(() => {
    let cancelled = false;
    getRecentAnomalies()
      .then((rows) => {
        if (cancelled) return;
        const first = rows.find((r) => r.LCLid);
        if (first) setRecentLclid(first.LCLid);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const householdTo = `/household/${recentLclid}`;
  const householdDigits = String(parseInt(recentLclid.replace(/\D/g, ""), 10) || 0);
  const nav = [
    { to: "/", label: "Overview", icon: LayoutDashboard, exact: true },
    { to: householdTo, label: `Household ${householdDigits}`, icon: Home, dynamicHref: true, lclid: recentLclid },
    { to: "/forecast", label: "Forecast", icon: TrendingUp },
    { to: "/segment", label: "Segment", icon: Layers },
    { to: "/anomalies", label: "Anomalies", icon: AlertTriangle },
    { to: "/recommendations", label: "Recommendations", icon: Sparkles },
    { to: "/assistant", label: "Ask the assistant", icon: MessageSquare },
  ] as const;

  return (
    <div className="min-h-screen flex w-full text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col p-4 gap-1 border-r border-panel-border sticky top-0 h-screen">
        <Brand />
        <nav className="flex flex-col gap-0.5 mt-4">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(pathname, item.to, "exact" in item ? item.exact : false);
            return (
              <Link
                key={item.to}
                to={"lclid" in item && item.lclid ? "/household/$LCLid" : (item.to as string)}
                params={"lclid" in item && item.lclid ? { LCLid: item.lclid } : undefined}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors ${
                  active
                    ? "text-teal bg-teal/5 border border-teal/40"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/[0.03] border border-transparent"
                }`}
                style={
                  active
                    ? { borderColor: "color-mix(in oklab, var(--teal) 45%, transparent)" }
                    : undefined
                }
              >
                <Icon className="h-4 w-4 opacity-80" />
                <span className="font-medium">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-40 bg-background/85 backdrop-blur border-b border-panel-border flex items-center justify-between px-4 h-14">
        <Brand compact />
        <button
          onClick={() => setOpen(true)}
          className="p-2 rounded-md hover:bg-white/10"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="lg:hidden fixed inset-0 z-50 bg-background/95 backdrop-blur-xl p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex items-center justify-between mb-6">
              <Brand />
              <button onClick={() => setOpen(false)} className="p-2 rounded-md hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {nav.map((item) => {
                const Icon = item.icon;
                const isHousehold = "lclid" in item && item.lclid;
                return (
                  <Link
                    key={item.to}
                    to={isHousehold ? "/household/$LCLid" : (item.to as string)}
                    params={isHousehold ? { LCLid: item.lclid } : undefined}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-md bg-white/[0.03] hover:bg-white/10 text-sm"
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 min-w-0 pt-14 lg:pt-0">
        <div className="max-w-[1400px] mx-auto p-4 lg:p-8">{children}</div>
      </main>
    </div>
  );
}

function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 px-2 py-2">
      <div className="h-8 w-8 rounded-md bg-teal/15 border border-teal/40 flex items-center justify-center">
        <Zap className="h-4 w-4 text-teal" />
      </div>
      {!compact ? (
        <div>
          <div className="text-sm font-semibold tracking-tight">SmartGrid AI</div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            Energy Analytics
          </div>
        </div>
      ) : (
        <div className="text-sm font-semibold">SmartGrid AI</div>
      )}
    </Link>
  );
}

export function isNavActive(pathname: string, to: string, exact: boolean): boolean {
  if (!pathname) return false;
  if (to === "/") return pathname === "/";
  if (exact) return pathname === to;
  // First-seg prefix match: "/household/MAC000246" matches "/household/.*"
  const first = "/" + to.split("/").filter(Boolean)[0];
  return pathname === first || pathname.startsWith(first + "/");
}
