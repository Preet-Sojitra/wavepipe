"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { StatusBadge, JobStatusType } from "@/components/StatusBadge";
import { JobDetailDrawer, JobItem } from "@/components/JobDetailDrawer";
import { useAuth } from "@/context/AuthContext";
import {
  Upload,
  Search,
  RefreshCw,
  FileAudio,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  ChevronRight,
  Layers,
  Trash2,
} from "lucide-react";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchJobs = useCallback(async () => {
    try {
      setIsRefreshing(true);
      const res = await fetch("/api/jobs");
      if (res.ok) {
        const data = await res.json();
        if (data.jobs && data.jobs.length > 0) {
          const formatted: JobItem[] = data.jobs.map((dbJob: any) => {
            let parsedTranscript: { start: string; end: string; speaker: string; text: string }[] = [];
            if (dbJob.transcript) {
              try {
                parsedTranscript = JSON.parse(dbJob.transcript);
              } catch {
                parsedTranscript = [
                  {
                    start: "00:00.00",
                    end: "00:00.00",
                    speaker: "Speaker 1",
                    text: dbJob.transcript,
                  },
                ];
              }
            }

            const sizeInMb = dbJob.fileSize
              ? `${(dbJob.fileSize / (1024 * 1024)).toFixed(1)} MB`
              : "—";
            const dateStr = new Date(dbJob.createdAt).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });

            return {
              id: dbJob.id,
              fileName: dbJob.fileName,
              fileSize: sizeInMb,
              status: dbJob.status as JobStatusType,
              audioUrl:
                dbJob.audioUrl ||
                (dbJob.fileName === "harvard.wav" ? "/samples-audio/harvard.wav" : null),
              duration: dbJob.duration
                ? `${Math.floor(dbJob.duration / 60)}:${Math.floor(dbJob.duration % 60)
                    .toString()
                    .padStart(2, "0")}`
                : "--:--",
              processingTime: dbJob.processingMs
                ? `${dbJob.processingMs}ms`
                : dbJob.status === "QUEUED"
                  ? "Queued"
                  : dbJob.status === "FAILED"
                    ? "Failed"
                    : "In progress",
              model: dbJob.model || "whisper-base.en",
              submittedAt: dateStr,
              currentStage: dbJob.currentStage || "queued",
              summary:
                dbJob.summary ||
                (dbJob.status === "QUEUED" || dbJob.status === "PROCESSING"
                  ? "Summary will appear once processing finishes."
                  : "No summary available."),
              keywords: dbJob.keywords || [],
              sentiment: dbJob.sentiment || undefined,
              transcript: parsedTranscript,
            };
          });
          setJobs(formatted);
        } else {
          setJobs([]);
        }
      }
    } catch (err) {
      console.error("Failed to fetch jobs:", err);
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      fetchJobs();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, fetchJobs]);

  useEffect(() => {
    if (!user) return;
    const hasInFlight = jobs.some(
      (j) => j.status === "QUEUED" || j.status === "PROCESSING"
    );
    if (!hasInFlight) return;

    const interval = setInterval(() => {
      fetchJobs();
    }, 2500);

    return () => clearInterval(interval);
  }, [user, jobs, fetchJobs]);

  const handleDeleteJob = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm("Delete this transcription job?")) return;

    try {
      const res = await fetch(`/api/jobs/${id}`, { method: "DELETE" });
      if (res.ok) {
        setJobs((prev) => prev.filter((j) => j.id !== id));
        if (selectedJob?.id === id) {
          setSelectedJob(null);
        }
      }
    } catch (err) {
      console.error("Failed to delete job:", err);
    }
  };

  const handleCopyId = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredJobs = jobs.filter((job) => {
    const matchesStatus =
      filterStatus === "ALL" || job.status.toUpperCase() === filterStatus.toUpperCase();
    const matchesSearch =
      job.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      job.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const totalCount = jobs.length;
  const completedCount = jobs.filter((j) => j.status === "COMPLETED").length;
  const inFlightCount = jobs.filter(
    (j) => j.status === "PROCESSING" || j.status === "QUEUED"
  ).length;
  const failedCount = jobs.filter((j) => j.status === "FAILED").length;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1 py-8 sm:py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
            <div>
              <h1 className="text-2xl font-semibold text-foreground tracking-tight">
                Dashboard
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Track job status, inspect transcripts, and export results.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={fetchJobs}
                disabled={isRefreshing || !user}
                className="p-2 rounded-lg bg-surface-elevated hover:bg-muted border border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                title="Refresh jobs"
                aria-label="Refresh jobs"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-brand" : ""}`} />
              </button>

              <Link
                href="/submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground font-medium text-sm transition-colors shadow-sm"
              >
                <Upload className="w-4 h-4" />
                <span>Submit audio</span>
              </Link>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs">
                <span>Total jobs</span>
                <Layers className="w-3.5 h-3.5 text-brand" />
              </div>
              <div className="text-2xl font-semibold font-mono text-foreground mt-1.5">
                {totalCount}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs">
                <span>Completed</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="text-2xl font-semibold font-mono text-foreground mt-1.5">
                {completedCount}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs">
                <span>In progress</span>
                <Loader2
                  className={`w-3.5 h-3.5 text-blue-500 ${inFlightCount > 0 ? "animate-spin" : ""}`}
                />
              </div>
              <div className="text-2xl font-semibold font-mono text-foreground mt-1.5">
                {inFlightCount}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-elevated border border-border shadow-sm">
              <div className="flex items-center justify-between text-muted-foreground text-xs">
                <span>Failed</span>
                <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <div className="text-2xl font-semibold font-mono text-foreground mt-1.5">
                {failedCount}
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: "ALL", label: "All" },
                { id: "COMPLETED", label: "Completed" },
                { id: "PROCESSING", label: "Processing" },
                { id: "QUEUED", label: "Queued" },
                { id: "FAILED", label: "Failed" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    filterStatus === tab.id
                      ? "bg-brand-soft text-brand border border-brand-border"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search file or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-surface-elevated border border-border text-xs text-foreground placeholder-muted-foreground/70 focus:outline-none focus:border-brand transition-colors"
              />
            </div>
          </div>

          {/* Jobs Table */}
          <div className="rounded-xl bg-surface-elevated border border-border shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                    <th className="py-3 px-4">File</th>
                    <th className="py-3 px-4">Job ID</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Processing</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {authLoading || loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-brand" />
                        Loading jobs...
                      </td>
                    </tr>
                  ) : !user ? (
                    <tr>
                      <td colSpan={6} className="py-14 text-center">
                        <p className="text-sm font-medium text-foreground">
                          Sign in to view your jobs
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 mb-4">
                          Your audio uploads and transcripts are private to your account.
                        </p>
                        <Link
                          href="/login"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground text-xs font-medium transition-colors shadow-sm"
                        >
                          Sign in
                        </Link>
                      </td>
                    </tr>
                  ) : filteredJobs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-14 text-center">
                        <FileAudio className="w-7 h-7 text-muted-foreground/60 mx-auto mb-2.5" />
                        <p className="text-sm font-medium text-foreground">
                          {jobs.length === 0 ? "No jobs yet" : "No matching jobs"}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 mb-4">
                          {jobs.length === 0
                            ? "Upload an audio file to run your first transcription."
                            : "Try clearing your search or status filter."}
                        </p>
                        {jobs.length === 0 && (
                          <Link
                            href="/submit"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground text-xs font-medium transition-colors shadow-sm"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Submit audio</span>
                          </Link>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredJobs.map((job) => (
                      <tr
                        key={job.id}
                        onClick={() => setSelectedJob(job)}
                        className="hover:bg-surface/80 cursor-pointer transition-colors group"
                      >
                        {/* File Name */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-brand-soft border border-brand-border flex items-center justify-center text-brand shrink-0">
                              <FileAudio className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-foreground group-hover:text-brand transition-colors truncate max-w-[240px]">
                                {job.fileName}
                              </div>
                              <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                <span>{job.duration}</span>
                                <span>·</span>
                                <span>{job.fileSize}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Job ID */}
                        <td className="py-3.5 px-4 font-mono text-muted-foreground">
                          <button
                            onClick={(e) => handleCopyId(e, job.id)}
                            className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                            title="Copy Job ID"
                          >
                            <span className="truncate max-w-[110px]">{job.id}</span>
                            {copiedId === job.id ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                            )}
                          </button>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4">
                          <StatusBadge status={job.status} size="sm" />
                        </td>

                        {/* Processing */}
                        <td className="py-3.5 px-4 font-mono text-muted-foreground">
                          {job.processingTime}
                        </td>

                        {/* Submitted */}
                        <td className="py-3.5 px-4 font-mono text-muted-foreground whitespace-nowrap">
                          {job.submittedAt}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedJob(job);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface hover:bg-muted border border-border text-foreground text-xs font-medium transition-colors cursor-pointer"
                            >
                              <span>Inspect</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => handleDeleteJob(e, job.id)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-rose-500 hover:bg-muted transition-colors cursor-pointer"
                              title="Delete job"
                              aria-label="Delete job"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      <JobDetailDrawer job={selectedJob} onClose={() => setSelectedJob(null)} />

      <Footer />
    </div>
  );
}
