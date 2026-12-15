"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { StatusBadge } from "@/components/StatusBadge";
import { AudioRecorder } from "@/components/AudioRecorder";
import {
  Upload,
  Mic,
  FileAudio,
  CheckCircle2,
  ArrowRight,
  Clock,
  Trash2,
  Check,
  AlertCircle,
  Lock,
  Loader2,
} from "lucide-react";

interface RecentJobItem {
  id: string;
  fileName: string;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  time: string;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

const SAMPLE_FILE = {
  name: "harvard.wav",
  size: "3.1 MB",
};

export default function SubmitJobPage() {
  const { user, loading: authLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [inputMode, setInputMode] = useState<"upload" | "record">("upload");
  const [realFile, setRealFile] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: string;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [stages, setStages] = useState<{ [key: string]: boolean }>({
    transcribe: true,
    summary: true,
    keywords: true,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submittedJob, setSubmittedJob] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recentSubmissions, setRecentSubmissions] = useState<RecentJobItem[]>([]);

  const fetchRecentJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/jobs?limit=5");
      if (res.ok) {
        const data = await res.json();
        if (data.jobs && data.jobs.length > 0) {
          const formatted: RecentJobItem[] = data.jobs.map((j: any) => ({
            id: j.id,
            fileName: j.fileName,
            status: j.status,
            time: new Date(j.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          }));
          setRecentSubmissions(formatted);
        } else {
          setRecentSubmissions([]);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      fetchRecentJobs();
    }
  }, [authLoading, user, fetchRecentJobs]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const selectRealFile = (file: File) => {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage("File is too large. Maximum allowed size is 50 MB.");
      setRealFile(null);
      setSelectedFile(null);
      return;
    }
    setRealFile(file);
    setSelectedFile({
      name: file.name,
      size: formatFileSize(file.size),
    });
    setSubmittedJob(null);
    setErrorMessage(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      selectRealFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      selectRealFile(e.target.files[0]);
    }
  };

  const handleSelectSample = () => {
    setRealFile(null);
    setSelectedFile(SAMPLE_FILE);
    setSubmittedJob(null);
    setErrorMessage(null);
  };

  const handleSubmit = async () => {
    if (!user) {
      setErrorMessage("Please sign in to submit audio jobs.");
      return;
    }

    if (!selectedFile) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    setUploadProgress(15);

    const model = "whisper-base.en";

    try {
      const selectedStages = Object.entries(stages)
        .filter(([, active]) => active)
        .map(([key]) => key);

      let response: Response;

      if (realFile) {
        setUploadProgress(20);
        const presignedRes = await fetch("/api/uploads/presigned-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: realFile.name,
            fileType: realFile.type || "audio/wav",
            fileSize: realFile.size,
          }),
        });

        const presignedData = await presignedRes.json();
        if (!presignedRes.ok) {
          throw new Error(presignedData.error || "Failed to obtain upload strategy");
        }

        if (presignedData.storageDriver === "local") {
          setUploadProgress(50);
          const formData = new FormData();
          formData.append("file", realFile);
          formData.append("model", model);
          formData.append("stages", JSON.stringify(selectedStages));

          response = await fetch("/api/jobs", {
            method: "POST",
            body: formData,
          });
        } else {
          if (!presignedData.uploadUrl) {
            throw new Error("Missing S3 presigned upload URL from backend");
          }

          setUploadProgress(45);
          const s3UploadRes = await fetch(presignedData.uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Type": realFile.type || "audio/wav",
            },
            body: realFile,
          });

          if (!s3UploadRes.ok) {
            throw new Error(`Direct S3 upload failed (HTTP ${s3UploadRes.status})`);
          }

          setUploadProgress(80);

          response = await fetch("/api/jobs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fileName: realFile.name,
              fileSize: realFile.size,
              s3Key: presignedData.s3Key,
              model,
              stages: selectedStages,
            }),
          });
        }
      } else {
        setUploadProgress(60);
        const approxBytes = Math.round(parseFloat(selectedFile.size) * 1024 * 1024);
        response = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: selectedFile.name,
            fileSize: approxBytes,
            model,
            stages: selectedStages,
          }),
        });
      }

      setUploadProgress(90);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to submit job");
      }

      setUploadProgress(100);
      setSubmittedJob(data.job);
      fetchRecentJobs();

      if (data.job?.id) {
        let attempts = 0;
        const intervalId = setInterval(async () => {
          attempts++;
          try {
            const res = await fetch(`/api/jobs/${data.job.id}`);
            if (res.ok) {
              const resData = await res.json();
              if (resData.job) {
                setSubmittedJob(resData.job);
                if (
                  resData.job.status === "COMPLETED" ||
                  resData.job.status === "FAILED" ||
                  attempts >= 40
                ) {
                  clearInterval(intervalId);
                  fetchRecentJobs();
                }
              }
            }
          } catch {
            clearInterval(intervalId);
          }
        }, 1500);
      }
    } catch (err: any) {
      console.error("Submission failed:", err);
      setErrorMessage(err.message || "An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleStage = (key: keyof typeof stages) => {
    setStages((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderTranscriptPreview = (transcript: unknown) => {
    if (typeof transcript !== "string") return "";
    if (transcript.startsWith("[")) {
      try {
        return JSON.parse(transcript)
          .map((s: any) => s.text)
          .join(" ");
      } catch {
        return transcript;
      }
    }
    return transcript;
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1 py-8 sm:py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-border">
            <div>
              <h1 className="text-2xl font-semibold text-foreground tracking-tight">
                Submit audio
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Upload an audio file or record directly from your microphone to transcribe and extract insights.
              </p>
            </div>

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-elevated hover:bg-muted border border-border text-xs font-medium text-foreground transition-colors self-start sm:self-auto"
            >
              <span>View dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Auth Notice */}
          {!authLoading && !user && (
            <div className="mb-6 p-4 rounded-xl bg-brand-soft border border-brand-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-surface-elevated border border-brand-border flex items-center justify-center text-brand shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Sign in required</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Sign in or create an account to upload and process audio files.
                  </p>
                </div>
              </div>
              <Link
                href="/login"
                className="px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground font-medium text-xs transition-colors shrink-0 shadow-sm"
              >
                Sign in
              </Link>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Main Upload Column */}
            <div className="lg:col-span-8 space-y-5">
              {/* Error Banner */}
              {errorMessage && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Live Job Status Banner */}
              {submittedJob && (
                <div className="p-5 rounded-xl bg-surface-elevated border border-brand-border shadow-sm space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center shrink-0 mt-0.5">
                        {submittedJob.status === "COMPLETED" ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : submittedJob.status === "FAILED" ? (
                          <AlertCircle className="w-4 h-4 text-rose-500" />
                        ) : (
                          <Loader2 className="w-4 h-4 text-brand animate-spin" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h2 className="text-sm font-semibold text-foreground">
                            {submittedJob.status === "COMPLETED"
                              ? "Transcription complete"
                              : submittedJob.status === "FAILED"
                                ? "Processing failed"
                                : submittedJob.status === "PROCESSING"
                                  ? "Processing audio..."
                                  : "Job queued"}
                          </h2>
                          <StatusBadge status={submittedJob.status} size="sm" />
                        </div>
                        <p className="text-xs text-muted-foreground font-mono mt-1">
                          ID: {submittedJob.id}
                          {submittedJob.processingMs > 0 && ` · ${submittedJob.processingMs}ms`}
                          {submittedJob.duration > 0 && ` · ${Math.round(submittedJob.duration)}s`}
                        </p>
                      </div>
                    </div>

                    <Link
                      href="/dashboard"
                      className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground text-xs font-medium transition-colors shrink-0"
                    >
                      Open dashboard
                    </Link>
                  </div>

                  {submittedJob.transcript && (
                    <div className="p-3 rounded-lg bg-surface border border-border text-xs text-foreground leading-relaxed">
                      <p className="line-clamp-3">
                        {renderTranscriptPreview(submittedJob.transcript)}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Audio Input Card (Upload or Record) */}
              <div className="p-6 rounded-xl bg-surface-elevated border border-border shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex p-1 rounded-lg bg-surface border border-border">
                    <button
                      type="button"
                      onClick={() => setInputMode("upload")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        inputMode === "upload"
                          ? "bg-surface-elevated text-foreground shadow-sm border border-border/60"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload file</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputMode("record")}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        inputMode === "record"
                          ? "bg-surface-elevated text-foreground shadow-sm border border-border/60"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Record voice</span>
                    </button>
                  </div>

                  {inputMode === "upload" && (
                    <button
                      type="button"
                      onClick={handleSelectSample}
                      className="text-xs font-medium text-brand hover:underline underline-offset-4 transition-colors cursor-pointer"
                    >
                      Try sample (harvard.wav)
                    </button>
                  )}
                </div>

                {inputMode === "upload" ? (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? "border-brand bg-brand-soft"
                        : "border-border bg-surface/60 hover:border-brand/60 hover:bg-brand-soft/40"
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.webm"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    <div className="w-10 h-10 rounded-lg bg-brand-soft border border-brand-border flex items-center justify-center text-brand mx-auto mb-3">
                      <Upload className="w-4 h-4" />
                    </div>

                    <p className="text-sm text-foreground font-medium">
                      Drop an audio file here, or{" "}
                      <span className="text-brand underline underline-offset-4">
                        browse
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground font-mono mt-1.5">
                      WAV, MP3, M4A, FLAC, OGG, WEBM · Max 50 MB
                    </p>
                  </div>
                ) : (
                  <AudioRecorder
                    onRecordingComplete={(file) => selectRealFile(file)}
                    onClear={() => {
                      setRealFile(null);
                      setSelectedFile(null);
                      setSubmittedJob(null);
                      setErrorMessage(null);
                    }}
                    disabled={isSubmitting}
                  />
                )}

                {/* Selected File */}
                {selectedFile && (
                  <div className="p-3 rounded-lg bg-surface border border-border flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-md bg-brand-soft border border-brand-border flex items-center justify-center text-brand shrink-0">
                        <FileAudio className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {selectedFile.name}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                          {selectedFile.size} · {realFile ? "Ready to upload" : "Included sample"}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRealFile(null);
                        setSelectedFile(null);
                        setSubmittedJob(null);
                        setErrorMessage(null);
                      }}
                      className="p-1.5 rounded-md text-muted-foreground hover:text-rose-500 hover:bg-muted transition-colors cursor-pointer"
                      title="Remove file"
                      aria-label="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Pipeline Stages Card */}
              <div className="p-6 rounded-xl bg-surface-elevated border border-border shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">Pipeline stages</h2>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Engine: whisper-base.en
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      key: "transcribe" as const,
                      label: "Transcription",
                      desc: "Timestamped speech-to-text via Whisper.",
                      required: true,
                    },
                    {
                      key: "summary" as const,
                      label: "Summary",
                      desc: "Concise overview of key points.",
                      required: false,
                    },
                    {
                      key: "keywords" as const,
                      label: "Keywords",
                      desc: "Important terms and topic tags.",
                      required: false,
                    },
                  ].map((stage) => (
                    <div
                      key={stage.key}
                      onClick={() => !stage.required && toggleStage(stage.key)}
                      className={`p-3.5 rounded-lg border flex items-start gap-2.5 transition-colors ${
                        stage.required
                          ? "bg-surface border-border cursor-default"
                          : stages[stage.key]
                            ? "bg-brand-soft border-brand-border cursor-pointer"
                            : "bg-surface/50 border-border hover:border-border-strong cursor-pointer"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded mt-0.5 flex items-center justify-center border shrink-0 transition-colors ${
                          stages[stage.key]
                            ? "bg-brand border-brand text-brand-foreground"
                            : "border-border-strong bg-surface-elevated"
                        }`}
                      >
                        {stages[stage.key] && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <div>
                        <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
                          <span>{stage.label}</span>
                          {stage.required && (
                            <span className="text-[10px] font-mono text-muted-foreground">
                              Required
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                          {stage.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Submit Button */}
                <div className="pt-4 border-t border-border flex items-center justify-between gap-4">
                  <p className="text-xs text-muted-foreground">
                    Jobs run asynchronously in the background.
                  </p>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!selectedFile || isSubmitting || !user}
                    className="px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover disabled:opacity-40 text-brand-foreground text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0 shadow-sm"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading ({uploadProgress}%)...</span>
                      </>
                    ) : !user ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Sign in to submit</span>
                      </>
                    ) : (
                      <>
                        <span>Submit job</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Right Sidebar: Recent Submissions */}
            <div className="lg:col-span-4">
              <div className="p-5 rounded-xl bg-surface-elevated border border-border shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand" />
                    <span>Recent submissions</span>
                  </h2>
                  {user && (
                    <button
                      type="button"
                      onClick={fetchRecentJobs}
                      className="text-xs text-brand hover:underline cursor-pointer"
                    >
                      Refresh
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {!user ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      Sign in to see your recent jobs.
                    </p>
                  ) : recentSubmissions.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      No submissions yet.
                    </p>
                  ) : (
                    recentSubmissions.map((job) => (
                      <Link
                        key={job.id}
                        href="/dashboard"
                        className="block p-3 rounded-lg bg-surface border border-border hover:border-border-strong transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-medium text-foreground truncate">
                            {job.fileName}
                          </span>
                          <StatusBadge status={job.status} size="sm" />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                          <span className="truncate max-w-[140px]">{job.id}</span>
                          <span>{job.time}</span>
                        </div>
                      </Link>
                    ))
                  )}
                </div>

                {user && (
                  <Link
                    href="/dashboard"
                    className="w-full py-2 px-3 rounded-lg bg-surface hover:bg-muted border border-border text-xs font-medium text-foreground flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>View all in dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
