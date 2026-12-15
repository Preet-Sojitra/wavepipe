"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Copy,
  Check,
  FileText,
  Sparkles,
  Tag,
  Code2,
  Play,
  Pause,
  Clock,
  Cpu,
  Layers,
  Download,
} from "lucide-react";
import { StatusBadge, JobStatusType } from "./StatusBadge";

export interface JobItem {
  id: string;
  fileName: string;
  fileSize: string;
  status: JobStatusType;
  duration: string;
  processingTime: string;
  model: string;
  submittedAt: string;
  audioUrl?: string | null;
  currentStage?: string;
  summary: string;
  keywords: string[];
  sentiment?: string;
  transcript: {
    start: string;
    end: string;
    speaker: string;
    text: string;
  }[];
}

interface JobDetailDrawerProps {
  job: JobItem | null;
  onClose: () => void;
}

function parseTimeToSeconds(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(":");
  if (parts.length === 2) {
    const mins = parseFloat(parts[0]) || 0;
    const secs = parseFloat(parts[1]) || 0;
    return mins * 60 + secs;
  }
  return parseFloat(timeStr) || 0;
}

function formatSeconds(secs: number): string {
  if (isNaN(secs) || secs < 0) return "00:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function JobDetailDrawer({ job, onClose }: JobDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<"transcript" | "summary" | "keywords" | "json">("transcript");
  const [copied, setCopied] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setTotalDuration(0);
    setActiveTab("transcript");
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [job?.id]);

  useEffect(() => {
    if (!job) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [job, onClose]);

  if (!job) return null;

  const handleCopyId = () => {
    navigator.clipboard.writeText(job.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const togglePlay = () => {
    if (!audioRef.current || !job.audioUrl) return;

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          console.error("Audio playback error:", err);
          setIsPlaying(false);
        });
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setTotalDuration(audioRef.current.duration || parseTimeToSeconds(job.duration));
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !audioRef.current || totalDuration <= 0) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = percentage * totalDuration;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const handleJumpToSegment = (startStr: string) => {
    const seconds = parseTimeToSeconds(startStr);
    if (audioRef.current) {
      audioRef.current.currentTime = seconds;
      setCurrentTime(seconds);
      if (!isPlaying) {
        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    }
  };

  const handleDownloadJson = () => {
    const file = new Blob([JSON.stringify(job, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(file);
    const element = document.createElement("a");
    element.href = url;
    element.download = `${job.id}-results.json`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(url);
  };

  const progressPercent = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-sm flex justify-end"
      onClick={onClose}
    >
      {job.audioUrl && (
        <audio
          ref={audioRef}
          src={job.audioUrl}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={handleEnded}
          preload="metadata"
        />
      )}

      <div
        className="w-full max-w-2xl bg-background border-l border-border h-full flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-6 border-b border-border bg-surface/60">
          <div className="flex items-center justify-between gap-4 mb-3">
            <div className="flex items-center gap-2.5">
              <StatusBadge status={job.status} />
              <button
                onClick={handleCopyId}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-elevated hover:bg-muted text-[11px] font-mono text-muted-foreground hover:text-foreground border border-border transition-colors cursor-pointer"
                title="Copy Job ID"
              >
                <span>{job.id}</span>
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <button
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-lg font-semibold text-foreground tracking-tight break-all">
            {job.fileName}
          </h2>

          {/* Metrics Row */}
          <div className="mt-4 grid grid-cols-3 gap-3 p-3 rounded-lg bg-surface-elevated border border-border text-xs">
            <div>
              <div className="text-muted-foreground text-[11px] flex items-center gap-1">
                <Clock className="w-3 h-3" /> Duration
              </div>
              <div className="font-mono text-foreground font-medium mt-0.5">{job.duration}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-[11px] flex items-center gap-1">
                <Cpu className="w-3 h-3" /> Processing
              </div>
              <div className="font-mono text-foreground font-medium mt-0.5">{job.processingTime}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-[11px] flex items-center gap-1">
                <Layers className="w-3 h-3" /> Engine
              </div>
              <div className="font-mono text-brand font-medium mt-0.5 truncate">{job.model}</div>
            </div>
          </div>

          {/* Audio Player */}
          <div className="mt-3 p-3 rounded-lg bg-surface-elevated border border-border flex items-center gap-3">
            <button
              onClick={togglePlay}
              disabled={!job.audioUrl}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                job.audioUrl
                  ? "bg-brand hover:bg-brand-hover text-brand-foreground cursor-pointer shadow-sm"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              }`}
              title={job.audioUrl ? (isPlaying ? "Pause audio" : "Play audio") : "No audio file available"}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 translate-x-0.5" />}
            </button>

            <div className="flex-1 cursor-pointer py-2" ref={progressBarRef} onClick={handleSeek}>
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full transition-all duration-100"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="text-[11px] font-mono text-muted-foreground shrink-0 select-none">
              <span className="text-foreground font-medium">{formatSeconds(currentTime)}</span>
              <span className="mx-1">/</span>
              <span>{formatSeconds(totalDuration || parseTimeToSeconds(job.duration))}</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 border-b border-border bg-surface/40">
          {[
            { id: "transcript" as const, label: `Transcript (${job.transcript.length})`, icon: FileText },
            { id: "summary" as const, label: "Summary", icon: Sparkles },
            { id: "keywords" as const, label: `Keywords (${job.keywords.length})`, icon: Tag },
            { id: "json" as const, label: "JSON", icon: Code2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-brand text-brand"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeTab === "transcript" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground pb-2 border-b border-border">
                <span>Timestamped segments</span>
                {job.audioUrl && <span>Click a segment to seek</span>}
              </div>

              {job.transcript.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  No transcript available for this job yet.
                </div>
              ) : (
                job.transcript.map((seg, idx) => {
                  const segStartSec = parseTimeToSeconds(seg.start);
                  const segEndSec = parseTimeToSeconds(seg.end);
                  const isCurrentSeg =
                    isPlaying &&
                    currentTime >= segStartSec &&
                    (currentTime <= segEndSec || segEndSec === 0);

                  return (
                    <div
                      key={idx}
                      onClick={() => job.audioUrl && handleJumpToSegment(seg.start)}
                      className={`p-3.5 rounded-lg border transition-colors ${
                        job.audioUrl ? "cursor-pointer" : ""
                      } ${
                        isCurrentSeg
                          ? "bg-brand-soft border-brand-border"
                          : "bg-surface border-border hover:border-border-strong"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-medium text-muted-foreground">
                          {seg.speaker}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-brand px-1.5 py-0.5 rounded bg-brand-soft border border-brand-border">
                          {seg.start} – {seg.end}
                        </span>
                      </div>
                      <p className="text-sm text-foreground leading-relaxed">{seg.text}</p>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "summary" && (
            <div className="p-4 rounded-lg bg-surface border border-border space-y-2.5">
              <h3 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-brand" />
                Extracted summary
              </h3>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                {job.summary}
              </p>
            </div>
          )}

          {activeTab === "keywords" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Key topics and phrases extracted from the transcript.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {job.keywords.length === 0 ? (
                  <span className="text-xs text-muted-foreground">No keywords extracted yet.</span>
                ) : (
                  job.keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-brand-soft border border-brand-border text-xs font-mono text-brand"
                    >
                      {kw}
                    </span>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === "json" && (
            <pre className="p-4 rounded-lg bg-surface border border-border text-[11px] font-mono text-foreground overflow-x-auto leading-relaxed">
              {JSON.stringify(job, null, 2)}
            </pre>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-border bg-surface/60 flex items-center justify-between">
          <span className="text-xs text-muted-foreground font-mono">
            Submitted {job.submittedAt}
          </span>
          <button
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-elevated hover:bg-muted text-xs font-medium text-foreground border border-border transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
}
