import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "System Status",
  description:
    "Live operational status, service health checks, and pipeline telemetry for WavePipe.",
};

export default function StatusLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
