"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Clock,
  Activity,
  Database,
  Server,
  HardDrive,
  Layers,
  Loader2,
} from "lucide-react";

type ServiceState = "operational" | "degraded" | "outage";

interface ServiceCheck {
  id: string;
  name: string;
  description: string;
  status: ServiceState;
  latencyMs: number | null;
  detail: string;
}

interface DailyHealth {
  date: string;
  label: string;
  completed: number;
  failed: number;
  total: number;
  status: "operational" | "degraded" | "outage" | "no_data";
}

interface HealthResponse {
  status: ServiceState;
  checkedAt: string;
  uptimeSeconds: number;
  queueDepth: number;
  services: ServiceCheck[];
  pipeline: {
    queuedJobs: number;
    processingJobs: number;
    completedLast24h: number;
    avgProcessingMs: number | null;
    lastCompletedAt: string | null;
  };
  dailyHistory: DailyHealth[];
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${seconds % 60}s`;
  return `${seconds}s`;
}

function ServiceIcon({ id }: { id: string }) {
  switch (id) {
    case "database":
      return <Database className="w-4 h-4" />;
    case "queue":
      return <Layers className="w-4 h-4" />;
    case "storage":
      return <HardDrive className="w-4 h-4" />;
    default:
      return <Server className="w-4 h-4" />;
  }
}

function ServiceStatusPill({ status }: { status: ServiceState }) {
  if (status === "operational") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Operational
      </span>
    );
  }
  if (status === "degraded") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Degraded
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
      Outage
    </span>
  );
}

export default function StatusPage() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(false);

  const fetchHealth = useCallback(async () => {
    try {
      setRefreshing(true);
      setFetchError(false);
      const res = await fetch("/api/health", { cache: "no-store" });
      const json: HealthResponse = await res.json();
      setData(json);
    } catch {
      setFetchError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000);
    return () => clearInterval(interval);
  }, [fetchHealth]);

  const bannerConfig =
    fetchError || data?.status === "outage"
      ? {
          title: "Service Disruption",
          subtitle: "One or more core services are currently unreachable.",
          icon: XCircle,
          wrapper: "bg-rose-500/10 border-rose-500/25",
          iconColor: "text-rose-500",
        }
      : data?.status === "degraded"
        ? {
            title: "Partial Degradation",
            subtitle: "All core services are up, though some components show elevated latency.",
            icon: AlertTriangle,
            wrapper: "bg-amber-500/10 border-amber-500/25",
            iconColor: "text-amber-500",
          }
        : {
            title: "All Systems Operational",
            subtitle: "Web app, database, job queue, and storage are responding normally.",
            icon: CheckCircle2,
            wrapper: "bg-emerald-500/10 border-emerald-500/25",
            iconColor: "text-emerald-500",
          };

  const BannerIcon = bannerConfig.icon;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1 py-10 sm:py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                System Status
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Live health checks and pipeline telemetry for WavePipe services.
              </p>
            </div>

            <button
              type="button"
              onClick={fetchHealth}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-surface-elevated hover:bg-muted border border-border text-xs font-medium text-foreground transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-brand" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          {loading ? (
            <div className="py-20 text-center text-sm text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-3 text-brand" />
              Running live health checks...
            </div>
          ) : (
            <>
              {/* Overall Banner */}
              <div
                className={`p-5 sm:p-6 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${bannerConfig.wrapper}`}
              >
                <div className="flex items-start sm:items-center gap-3.5">
                  <BannerIcon className={`w-6 h-6 shrink-0 mt-0.5 sm:mt-0 ${bannerConfig.iconColor}`} />
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-foreground">
                      {bannerConfig.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                      {bannerConfig.subtitle}
                    </p>
                  </div>
                </div>

                {data?.checkedAt && (
                  <div className="text-xs font-mono text-muted-foreground shrink-0">
                    Checked {new Date(data.checkedAt).toLocaleTimeString()}
                  </div>
                )}
              </div>

              {/* Core Services List */}
              {data && (
                <section aria-label="Core services" className="space-y-3">
                  <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    Core Components
                  </h2>

                  <div className="rounded-xl bg-surface-elevated border border-border divide-y divide-border shadow-sm overflow-hidden">
                    {data.services.map((service) => (
                      <div
                        key={service.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center text-muted-foreground shrink-0 mt-0.5">
                            <ServiceIcon id={service.id} />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-foreground">
                              {service.name}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {service.description}
                            </p>
                            <p className="text-[11px] font-mono text-muted-foreground mt-1">
                              {service.detail}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 sm:shrink-0 pl-12 sm:pl-0">
                          {service.latencyMs !== null && (
                            <span className="text-xs font-mono text-muted-foreground">
                              {service.latencyMs}ms
                            </span>
                          )}
                          <ServiceStatusPill status={service.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Live Pipeline Telemetry */}
              {data && (
                <section aria-label="Pipeline telemetry" className="space-y-3">
                  <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    Live Pipeline Snapshot
                  </h2>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Server uptime</span>
                        <Clock className="w-3.5 h-3.5 text-brand" />
                      </div>
                      <div className="text-lg font-semibold font-mono text-foreground mt-1.5">
                        {formatUptime(data.uptimeSeconds)}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Queue depth</span>
                        <Layers className="w-3.5 h-3.5 text-brand" />
                      </div>
                      <div className="text-lg font-semibold font-mono text-foreground mt-1.5">
                        {data.queueDepth}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Completed (24h)</span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      </div>
                      <div className="text-lg font-semibold font-mono text-foreground mt-1.5">
                        {data.pipeline.completedLast24h}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Avg processing</span>
                        <Activity className="w-3.5 h-3.5 text-violet-500" />
                      </div>
                      <div className="text-lg font-semibold font-mono text-foreground mt-1.5">
                        {data.pipeline.avgProcessingMs !== null
                          ? `${(data.pipeline.avgProcessingMs / 1000).toFixed(2)}s`
                          : "—"}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* 7-Day Job Completion History */}
              {data && data.dailyHistory.length > 0 && (
                <section aria-label="7-day pipeline history" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      7-Day Pipeline Activity
                    </h2>
                    <span className="text-[11px] text-muted-foreground">
                      Based on completed vs. failed jobs
                    </span>
                  </div>

                  <div className="p-5 rounded-xl bg-surface-elevated border border-border shadow-sm space-y-4">
                    <div className="grid grid-cols-7 gap-2">
                      {data.dailyHistory.map((day) => {
                        const barColor =
                          day.status === "operational"
                            ? "bg-emerald-500"
                            : day.status === "degraded"
                              ? "bg-amber-500"
                              : day.status === "outage"
                                ? "bg-rose-500"
                                : "bg-muted";

                        const tooltip =
                          day.total === 0
                            ? `${day.label}: No jobs recorded`
                            : `${day.label}: ${day.completed} completed, ${day.failed} failed`;

                        return (
                          <div key={day.date} className="space-y-2" title={tooltip}>
                            <div
                              className={`h-9 rounded-md ${barColor} transition-opacity hover:opacity-85`}
                            />
                            <div className="text-[11px] font-mono text-center text-muted-foreground truncate">
                              {day.label}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                          Healthy (≥95%)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                          Degraded
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-muted border border-border" />
                          No traffic
                        </span>
                      </div>
                      <span>Auto-refreshes every 30s</span>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
