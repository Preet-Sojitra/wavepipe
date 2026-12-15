import React from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { StatusBadge } from "@/components/StatusBadge";
import {
  ArrowRight,
  Upload,
  Cpu,
  FileText,
  AudioLines,
  Download,
  ShieldCheck,
  Clock,
  Sparkles,
  Tag,
} from "lucide-react";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://wavepipe.dev";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "WavePipe",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Web",
  url: siteUrl,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description:
    "Free asynchronous audio transcription and analysis pipeline. Upload audio files to generate timestamped Whisper transcripts, concise summaries, and extracted keywords.",
};

const pipelineSteps = [
  {
    step: "01",
    title: "Upload audio",
    description:
      "Drag and drop WAV, MP3, M4A, FLAC, OGG, or record live from your mic (up to 50 MB). Files are stored securely and enqueued for asynchronous processing.",
    meta: "S3 / Local Storage · Redis Queue",
    icon: Upload,
    iconStyle: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
  },
  {
    step: "02",
    title: "Transcribe with Whisper",
    description:
      "Background workers normalize audio via FFmpeg and run whisper.cpp to produce accurate, timestamped transcript segments.",
    meta: "FFmpeg · whisper.cpp",
    icon: Cpu,
    iconStyle: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
  },
  {
    step: "03",
    title: "Extract insights",
    description:
      "Downstream stages generate a concise summary and extract key topics, persisted alongside your transcript in PostgreSQL.",
    meta: "Summary · Keywords · JSON",
    icon: FileText,
    iconStyle: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  },
];

const capabilities = [
  {
    title: "Synced audio playback",
    description:
      "Click any timestamped transcript segment in the dashboard to jump directly to that moment in the recording.",
    icon: AudioLines,
  },
  {
    title: "Async job tracking",
    description:
      "Follow every upload through queued, processing, completed, or failed states with clear processing latency.",
    icon: Clock,
  },
  {
    title: "Structured JSON export",
    description:
      "Download full transcripts, summaries, keywords, and job metadata as clean JSON with one click.",
    icon: Download,
  },
  {
    title: "Private by default",
    description:
      "Jobs are scoped to your account with authenticated sessions and time-limited presigned media URLs.",
    icon: ShieldCheck,
  },
];

const sampleSegments = [
  {
    time: "00:00.00 – 00:05.20",
    text: "The stale smell of old beer lingers. It takes heat to bring out the odor.",
  },
  {
    time: "00:05.20 – 00:11.40",
    text: "A cold dip restores health and zest. A salt pickle tastes fine with ham.",
  },
  {
    time: "00:11.40 – 00:18.00",
    text: "Tacos al pastor are my favorite. A zestful food is the hot cross bun.",
  },
];

const sampleKeywords = ["old beer", "salt pickle", "tacos al pastor", "hot cross bun"];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="hero-tint pt-16 pb-20 sm:pt-24 sm:pb-24 border-b border-border">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-soft border border-brand-border text-brand text-xs font-medium mb-6">
                <AudioLines className="w-3.5 h-3.5" />
                <span>Free Audio Transcription & Insights</span>
              </div>

              <h1 className="text-4xl sm:text-5xl md:text-[56px] font-semibold tracking-tight text-foreground leading-[1.08]">
                Upload audio. Get{" "}
                <span className="text-brand">transcripts, summaries,</span> and
                keywords.
              </h1>

              <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
                WavePipe turns raw recordings into timestamped Whisper transcripts and
                structured insights through a reliable asynchronous worker queue.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href="/submit"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground font-medium text-sm transition-colors shadow-sm"
                >
                  <span>Start transcribing</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/dashboard"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-surface-elevated hover:bg-muted text-foreground font-medium text-sm border border-border transition-colors"
                >
                  <span>Open dashboard</span>
                </Link>
              </div>

              <p className="mt-5 text-xs text-muted-foreground font-mono">
                Free to use · Record live or upload WAV, MP3, M4A, FLAC, OGG — up to 50 MB
              </p>
            </div>

            {/* Clean Output Preview Card */}
            <div className="mt-14 rounded-2xl bg-surface-elevated border border-border shadow-xl shadow-black/5 dark:shadow-black/30 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border bg-surface flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <StatusBadge status="COMPLETED" size="sm" />
                  <span className="font-mono text-xs text-foreground font-medium">
                    harvard.wav
                  </span>
                  <span className="text-xs font-mono text-muted-foreground hidden sm:inline">
                    00:18 · whisper-base.en
                  </span>
                </div>
                <Link
                  href="/submit"
                  className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-1"
                >
                  <span>Run this sample</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border">
                {/* Transcript Column */}
                <div className="lg:col-span-7 p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-medium text-foreground flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-brand" />
                      Timestamped Transcript
                    </span>
                    <span className="font-mono text-[11px]">3 segments</span>
                  </div>
                  <div className="space-y-2">
                    {sampleSegments.map((seg, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-lg bg-surface border border-border/80"
                      >
                        <div className="text-[11px] font-mono text-brand mb-1">
                          {seg.time}
                        </div>
                        <p className="text-xs sm:text-sm text-foreground leading-relaxed">
                          {seg.text}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Insights Column */}
                <div className="lg:col-span-5 p-5 space-y-5 bg-surface/40">
                  <div>
                    <div className="text-xs font-medium text-foreground flex items-center gap-1.5 mb-2">
                      <Sparkles className="w-3.5 h-3.5 text-violet-500" />
                      Extracted Summary
                    </div>
                    <p className="p-3.5 rounded-lg bg-surface-elevated border border-border text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      Short phonetically balanced speech sample covering food, flavors,
                      and sensory phrases used to benchmark speech-to-text accuracy.
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-foreground flex items-center gap-1.5 mb-2.5">
                      <Tag className="w-3.5 h-3.5 text-emerald-500" />
                      Keywords
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sampleKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="px-2.5 py-1 rounded-md bg-surface-elevated border border-border text-xs font-mono text-foreground"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-20 border-b border-border bg-surface/40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-xl mb-12">
              <h2 className="text-xs font-mono uppercase tracking-widest text-brand font-medium">
                Pipeline
              </h2>
              <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                Three stages from upload to structured output
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {pipelineSteps.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="p-6 rounded-xl bg-surface-elevated border border-border hover:border-border-strong transition-colors flex flex-col justify-between shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-5">
                        <div
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center ${item.iconStyle}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-mono text-muted-foreground">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-border text-xs font-mono text-muted-foreground">
                      {item.meta}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section className="py-20 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-xl mb-12">
              <h2 className="text-xs font-mono uppercase tracking-widest text-brand font-medium">
                Built for clarity
              </h2>
              <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                Everything you need to review audio faster
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {capabilities.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.title}
                    className="p-6 rounded-xl bg-surface-elevated border border-border hover:border-border-strong transition-colors flex items-start gap-4 shadow-sm"
                  >
                    <div className="w-9 h-9 rounded-lg bg-brand-soft border border-brand-border flex items-center justify-center text-brand shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {cap.title}
                      </h3>
                      <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                        {cap.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="py-20 bg-surface/40">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              Ready to transcribe your first file?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground">
              Create an account and upload an audio file or try the included sample clip.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-foreground font-medium text-sm transition-colors shadow-sm"
              >
                <span>Upload audio</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-surface-elevated hover:bg-muted text-foreground font-medium text-sm border border-border transition-colors"
              >
                <span>Create account</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
