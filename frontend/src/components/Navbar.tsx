"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, X, Sun, Moon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

function BrandMark() {
  return (
    <span className="w-7 h-7 rounded-lg bg-brand flex items-center justify-center shrink-0 shadow-sm">
      <svg
        width="15"
        height="15"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <rect x="2" y="6" width="2" height="4" rx="1" fill="rgba(255,255,255,0.7)" />
        <rect x="5.5" y="3" width="2" height="10" rx="1" fill="#ffffff" />
        <rect x="9" y="4.5" width="2" height="7" rx="1" fill="#ffffff" />
        <rect x="12.5" y="6.5" width="2" height="3" rx="1" fill="rgba(255,255,255,0.7)" />
      </svg>
    </span>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    { href: "/", label: "Overview" },
    { href: "/submit", label: "Submit" },
    { href: "/dashboard", label: "Dashboard" },
    { href: "/status", label: "Status" },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Left: Brand & Nav */}
        <div className="flex items-center gap-7">
          <Link href="/" className="flex items-center gap-2.5 group">
            <BrandMark />
            <span className="font-semibold text-sm tracking-tight text-foreground">
              WavePipe
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {links.map(({ href, label }) => {
              const isActive = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                    isActive
                      ? "text-foreground bg-muted font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Theme Toggle & Auth */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {!loading && user ? (
            <div className="flex items-center gap-2 ml-1">
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-surface border border-border text-xs text-foreground">
                <span className="w-5 h-5 rounded-full bg-brand-soft text-brand flex items-center justify-center text-[10px] font-semibold">
                  {(user.name || user.email).charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[140px] truncate font-medium">
                  {user.name || user.email}
                </span>
              </div>
              <button
                onClick={() => logout()}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-md text-muted-foreground hover:text-rose-500 hover:bg-muted transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            !loading && (
              <div className="flex items-center gap-2 ml-1">
                <Link
                  href="/login"
                  className="px-3 py-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/submit"
                  className="px-3.5 py-1.5 rounded-md text-sm font-medium bg-brand hover:bg-brand-hover text-brand-foreground transition-colors shadow-sm"
                >
                  Get started
                </Link>
              </div>
            )
          )}
        </div>

        {/* Mobile controls */}
        <div className="md:hidden flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-background px-4 py-3 space-y-2">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {links.map(({ href, label }) => {
              const isActive = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`px-3 py-2 rounded-md text-sm transition-colors ${
                    isActive
                      ? "text-foreground bg-muted font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
            {!loading && user ? (
              <>
                <span className="text-xs text-muted-foreground truncate px-2">
                  {user.name || user.email}
                </span>
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                  className="px-3 py-1.5 rounded-md text-xs text-foreground bg-surface border border-border"
                >
                  Sign out
                </button>
              </>
            ) : (
              !loading && (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full text-center px-3 py-2 rounded-md text-sm font-medium bg-brand text-brand-foreground hover:bg-brand-hover transition-colors"
                >
                  Sign in
                </Link>
              )
            )}
          </div>
        </div>
      )}
    </header>
  );
}
