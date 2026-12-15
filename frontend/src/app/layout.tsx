import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://wavepipe.dev";
const cfAnalyticsToken = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "WavePipe — Free Audio Transcription, Summaries & Keywords",
    template: "%s | WavePipe",
  },
  description:
    "Free online audio transcription powered by Whisper. Upload audio files and get timestamped transcripts, concise summaries, and extracted keywords.",
  keywords: [
    "free audio transcription",
    "free speech to text",
    "free Whisper transcription",
    "free audio to text",
    "audio transcription",
    "Whisper transcription",
    "audio summary",
    "keyword extraction",
    "WavePipe",
  ],
  authors: [{ name: "WavePipe" }],
  creator: "WavePipe",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "WavePipe",
    title: "WavePipe — Free Audio Transcription, Summaries & Keywords",
    description:
      "Free online audio transcription powered by Whisper. Upload audio files and get timestamped transcripts, concise summaries, and extracted keywords.",
  },
  twitter: {
    card: "summary_large_image",
    title: "WavePipe — Free Audio Transcription, Summaries & Keywords",
    description:
      "Free online audio transcription powered by Whisper. Upload audio files and get timestamped transcripts, concise summaries, and extracted keywords.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "/",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
  ],
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('wavepipe-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = stored || (prefersDark ? 'dark' : 'light');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="bg-background text-foreground antialiased min-h-screen flex flex-col font-sans">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
        {cfAnalyticsToken && (
          <Script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: cfAnalyticsToken })}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
