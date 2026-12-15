import React from "react";
import { Loader2, CheckCircle2, Clock, AlertCircle } from "lucide-react";

export type JobStatusType = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED" | "submitted";

interface StatusBadgeProps {
  status: JobStatusType | string;
  size?: "sm" | "md";
  showIcon?: boolean;
}

export function StatusBadge({ status, size = "md", showIcon = true }: StatusBadgeProps) {
  const normStatus = status.toUpperCase();
  const sizeClasses = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs";

  switch (normStatus) {
    case "QUEUED":
    case "SUBMITTED":
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-medium ${sizeClasses}`}
        >
          {showIcon && <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
          <span>Queued</span>
        </span>
      );
    case "PROCESSING":
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300 font-medium ${sizeClasses}`}
        >
          {showIcon && <Loader2 className="w-3 h-3 animate-spin text-blue-600 dark:text-blue-400" />}
          <span>Processing</span>
        </span>
      );
    case "COMPLETED":
    case "DONE":
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium ${sizeClasses}`}
        >
          {showIcon && <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
          <span>Completed</span>
        </span>
      );
    case "FAILED":
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium ${sizeClasses}`}
        >
          {showIcon && <AlertCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" />}
          <span>Failed</span>
        </span>
      );
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-border bg-muted text-foreground font-medium ${sizeClasses}`}
        >
          <span>{normStatus}</span>
        </span>
      );
  }
}
