import { ImageResponse } from "next/og";

export const alt = "WavePipe — Free Audio Transcription, Summaries & Keywords";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#09090b",
          padding: "72px",
          fontFamily: "sans-serif",
          border: "1px solid #27272a",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "10px",
              backgroundColor: "#18181b",
              border: "1px solid #27272a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "4px",
            }}
          >
            <div style={{ width: "4px", height: "12px", borderRadius: "2px", backgroundColor: "#a1a1aa" }} />
            <div style={{ width: "4px", height: "24px", borderRadius: "2px", backgroundColor: "#fafafa" }} />
            <div style={{ width: "4px", height: "18px", borderRadius: "2px", backgroundColor: "#fafafa" }} />
            <div style={{ width: "4px", height: "8px", borderRadius: "2px", backgroundColor: "#a1a1aa" }} />
          </div>
          <span style={{ fontSize: "28px", fontWeight: 600, color: "#fafafa", letterSpacing: "-0.02em" }}>
            WavePipe
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "900px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 700,
              color: "#fafafa",
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
            }}
          >
            Free audio transcription, summaries, and keywords.
          </div>
          <div style={{ fontSize: "26px", color: "#a1a1aa", lineHeight: 1.4 }}>
            Upload audio files and inspect timestamped Whisper transcripts and extracted insights in one clean workspace.
          </div>
        </div>

        <div style={{ display: "flex", gap: "24px", fontSize: "18px", color: "#71717a" }}>
          <span>Whisper ASR</span>
          <span>•</span>
          <span>Summarization</span>
          <span>•</span>
          <span>Keyword Extraction</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
