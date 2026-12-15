"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Square, Pause, Play, RotateCcw, AlertCircle } from "lucide-react";

const MAX_RECORDING_SECONDS = 600; // 10 minutes
const RECORDING_BITRATE_BPS = 32000; // 32 kbps (~240 KB/min, clear for Whisper speech)

interface AudioRecorderProps {
  onRecordingComplete: (file: File) => void;
  onClear: () => void;
  disabled?: boolean;
}

function getPreferredMimeType(): { mimeType: string; ext: string } {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return { mimeType: "audio/webm", ext: "webm" };
  }
  const candidates = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/mp4", ext: "m4a" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: "", ext: "webm" };
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function AudioRecorder({
  onRecordingComplete,
  onClear,
  disabled = false,
}: AudioRecorderProps) {
  const [status, setStatus] = useState<"idle" | "recording" | "paused" | "recorded">("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [limitReached, setLimitReached] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>(Array(16).fill(12));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const mimeRef = useRef<{ mimeType: string; ext: string }>({ mimeType: "audio/webm", ext: "webm" });

  const stopMeter = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setLevels(Array(16).fill(12));
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      stopMeter();
      stopStream();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [stopTimer, stopMeter, stopStream, previewUrl]);

  const startMeterLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);
      const bars: number[] = [];
      const step = Math.max(1, Math.floor(dataArray.length / 16));
      for (let i = 0; i < 16; i++) {
        const val = dataArray[i * step] || 0;
        const pct = Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
        bars.push(pct);
      }
      setLevels(bars);
      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
  }, []);

  const startRecording = async () => {
    setError(null);
    setLimitReached(false);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Audio recording is not supported in this browser or requires HTTPS.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferred = getPreferredMimeType();
      mimeRef.current = preferred;

      const options: MediaRecorderOptions = {
        audioBitsPerSecond: RECORDING_BITRATE_BPS,
        ...(preferred.mimeType ? { mimeType: preferred.mimeType } : {}),
      };
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || preferred.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const fileName = `voice-recording-${timestamp}.${preferred.ext}`;
        const file = new File([blob], fileName, { type: finalMime });

        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });

        setStatus("recorded");
        onRecordingComplete(file);
      };

      // Live audio level meter
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          startMeterLoop();
        }
      } catch {
        // Level meter is optional; recording still works without it
      }

      recorder.start(250);
      setElapsedSeconds(0);
      setStatus("recording");

      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            setLimitReached(true);
            // Stop cleanly on next tick
            setTimeout(() => stopRecording(), 0);
            return MAX_RECORDING_SECONDS;
          }
          return next;
        });
      }, 1000);
    } catch (err: any) {
      stopStream();
      stopMeter();
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setError("Microphone permission was denied. Allow microphone access in your browser settings and try again.");
      } else if (err?.name === "NotFoundError") {
        setError("No microphone was detected on this device.");
      } else {
        setError(err?.message || "Could not start microphone recording.");
      }
    }
  };

  const pauseRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "recording") {
      recorder.pause();
      stopTimer();
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      setLevels(Array(16).fill(12));
      setStatus("paused");
    }
  };

  const resumeRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "paused") {
      recorder.resume();
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            setLimitReached(true);
            setTimeout(() => stopRecording(), 0);
            return MAX_RECORDING_SECONDS;
          }
          return next;
        });
      }, 1000);
      startMeterLoop();
      setStatus("recording");
    }
  };

  const stopRecording = () => {
    stopTimer();
    stopMeter();
    const recorder = mediaRecorderRef.current;
    if (recorder && (recorder.state === "recording" || recorder.state === "paused")) {
      recorder.stop();
    }
    stopStream();
  };

  const resetRecording = () => {
    stopTimer();
    stopMeter();
    stopStream();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    chunksRef.current = [];
    setElapsedSeconds(0);
    setLimitReached(false);
    setStatus("idle");
    setError(null);
    onClear();
  };

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-xl border border-border bg-surface/60 p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-5">
        {status === "idle" && (
          <>
            <button
              type="button"
              onClick={startRecording}
              disabled={disabled}
              className="w-16 h-16 rounded-full bg-brand hover:bg-brand-hover text-brand-foreground flex items-center justify-center shadow-md transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
              aria-label="Start recording"
            >
              <Mic className="w-6 h-6" />
            </button>
            <div>
              <p className="text-sm font-medium text-foreground">
                Click to start recording
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Speak directly from your microphone — up to 10 minutes per recording.
              </p>
            </div>
          </>
        )}

        {(status === "recording" || status === "paused") && (
          <>
            {/* Status + Timer */}
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  status === "recording" ? "bg-rose-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              <span className="text-xs font-medium text-foreground">
                {status === "recording" ? "Recording" : "Paused"}
              </span>
              <span className="text-sm font-mono font-semibold text-foreground ml-1">
                {formatDuration(elapsedSeconds)}
                <span className="text-muted-foreground font-normal">
                  {" "}
                  / {formatDuration(MAX_RECORDING_SECONDS)}
                </span>
              </span>
            </div>

            {MAX_RECORDING_SECONDS - elapsedSeconds <= 60 && (
              <p className="text-xs font-mono text-amber-600 dark:text-amber-400">
                Auto-stopping in {MAX_RECORDING_SECONDS - elapsedSeconds}s
              </p>
            )}

            {/* Live Audio Level Bars */}
            <div className="h-12 flex items-center justify-center gap-1.5 w-full max-w-xs">
              {levels.map((pct, i) => (
                <div
                  key={i}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    status === "recording" ? "bg-brand" : "bg-muted-foreground/40"
                  }`}
                  style={{ height: `${pct}%` }}
                />
              ))}
            </div>

            {/* Controls */}
            <div className="flex items-center gap-3">
              {status === "recording" ? (
                <button
                  type="button"
                  onClick={pauseRecording}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-surface-elevated hover:bg-muted border border-border text-xs font-medium text-foreground transition-colors cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resumeRecording}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-surface-elevated hover:bg-muted border border-border text-xs font-medium text-foreground transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              )}

              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition-colors cursor-pointer shadow-sm"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop & attach</span>
              </button>
            </div>
          </>
        )}

        {status === "recorded" && previewUrl && (
          <div className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-brand" />
                Recording ready ({formatDuration(elapsedSeconds)})
              </span>
              <button
                type="button"
                onClick={resetRecording}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Re-record</span>
              </button>
            </div>

            <audio
              controls
              src={previewUrl}
              className="w-full h-10"
            />

            <p className="text-xs text-muted-foreground">
              {limitReached
                ? "Reached the 10-minute recording limit. Preview above, then click Submit job below."
                : "Preview your audio above, then click Submit job below to transcribe it."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
