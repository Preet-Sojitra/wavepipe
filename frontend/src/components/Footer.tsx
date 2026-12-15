import React from "react";
import Link from "next/link";
import { SystemStatusBadge } from "./SystemStatusBadge";

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface/50 py-8 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">WavePipe</span>
            <span>·</span>
            <span>© {new Date().getFullYear()} All rights reserved.</span>
          </div>
          <SystemStatusBadge />
        </div>

        <nav className="flex items-center gap-5" aria-label="Footer navigation">
          <Link href="/" className="hover:text-foreground transition-colors">
            Overview
          </Link>
          <Link href="/submit" className="hover:text-foreground transition-colors">
            Submit Audio
          </Link>
          <Link href="/dashboard" className="hover:text-foreground transition-colors">
            Dashboard
          </Link>
          <Link href="/status" className="hover:text-foreground transition-colors">
            Status
          </Link>
        </nav>
      </div>
    </footer>
  );
}
