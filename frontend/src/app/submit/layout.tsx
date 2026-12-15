import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Free Audio Transcription",
  description:
    "Upload WAV, MP3, M4A, FLAC, or OGG audio files for free Whisper transcription, summary, and keyword extraction.",
};

export default function SubmitLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
