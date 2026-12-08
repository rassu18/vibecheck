import React from "react";
import Link from "next/link";
import { VibeCheckHomeSection } from "@/components/vibecheck/VibeCheckHomeSection";
import { BrandLogo } from "@/components/BrandLogo";
import { Sparkles } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 text-slate-900 overflow-x-hidden">
      {/* Top Navigation Bar */}
      <header className="w-full border-b border-slate-200 bg-white/95 backdrop-blur-sm sticky top-0 z-50 pt-safe">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-3.5 sm:px-6 py-4 sm:py-8 max-w-5xl mx-auto w-full min-w-0">
        {/* Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 shadow-xs text-xs font-semibold text-slate-600 mb-4">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Party Game for Friends</span>
          </div>

          <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight text-slate-900 leading-[1.2] mb-3 px-1">
            Party games for your{" "}
            <span className="text-emerald-600">
              inner circle.
            </span>
          </h1>

          <p className="text-sm sm:text-base md:text-lg text-slate-500 font-normal leading-relaxed max-w-xl mx-auto px-1">
            Create a room, share your 5-character Room Code, and vote on hilarious 5-question rounds together.
          </p>
        </div>

        {/* VibeCheck Squads Dashboard (authenticated) or Start a Game / Join with Room Code (unauthenticated) */}
        <VibeCheckHomeSection />
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-slate-200 bg-white py-5 px-3.5 sm:px-4">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© 2026 VibeCheck. Party games for your inner circle.</p>
          <Link
            href="/privacy"
            className="text-slate-500 hover:text-slate-900 underline underline-offset-2 transition-colors"
          >
            Privacy Policy
          </Link>
        </div>
      </footer>
    </div>
  );
}
