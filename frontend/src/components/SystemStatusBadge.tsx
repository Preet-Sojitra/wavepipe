"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

type Status = "loading" | "operational" | "degraded" | "outage";

export function SystemStatusBadge() {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.status === "operational" || data?.status === "degraded" || data?.status === "outage") {
          setStatus(data.status);
        } else {
          setStatus("outage");
        }
      })
      .catch(() => {
        if (active) setStatus("outage");
      });

    return () => {
      active = false;
    };
  }, []);

  const config =
    status === "operational"
      ? {
          dot: "bg-emerald-500",
          label: "All systems normal",
        }
      : status === "degraded"
        ? {
            dot: "bg-amber-500",
            label: "Partial degradation",
          }
        : status === "outage"
          ? {
              dot: "bg-rose-500",
              label: "Service disruption",
            }
          : {
              dot: "bg-muted-foreground/50 animate-pulse",
              label: "Checking status...",
            };

  return (
    <Link
      href="/status"
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-elevated border border-border hover:border-border-strong text-xs text-muted-foreground hover:text-foreground transition-colors"
    >
      <span className={`w-2 h-2 rounded-full ${config.dot}`} />
      <span>{config.label}</span>
    </Link>
  );
}
