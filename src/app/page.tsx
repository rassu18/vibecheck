import React from "react";
import Link from "next/link";
import { HeroIllustration } from "@/components/HeroIllustration";
import { VibeCheckHomeSection } from "@/components/vibecheck/VibeCheckHomeSection";
import { Sparkles, Zap, ShieldCheck, Share2 } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 text-slate-900 overflow-x-hidden">
      {/* Top Navigation Bar */}
      <header className="w-full border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shadow-sm shrink-0">
              <span className="font-black text-white text-sm tracking-tighter">VC</span>
            </div>
            <span className="font-extrabold text-base sm:text-lg md:text-xl tracking-tight text-slate-900">
              Vibe<span className="text-emerald-600">Check</span>
            </span>
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-3.5 sm:px-6 py-6 sm:py-12 max-w-5xl mx-auto w-full min-w-0">
        {/* Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 shadow-xs text-xs font-semibold text-slate-600 mb-4">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Daily Squad Polls</span>
          </div>

          <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight text-slate-900 leading-[1.2] mb-3 px-1">
            Party games for your{" "}
            <span className="text-emerald-600">
              inner circle.
            </span>
          </h1>

          <p className="text-sm sm:text-base md:text-lg text-slate-500 font-normal leading-relaxed max-w-xl mx-auto px-1">
            Drop an invite link in your group chat. Cast secret votes on hilarious dilemmas asynchronously. Reveal the results together and share the fallout.
          </p>
        </div>

        {/* VibeCheck Squads Dashboard (authenticated) or Get Started (unauthenticated) */}
        <VibeCheckHomeSection />

        {/* Visual Element / Challenge Card Preview */}
        <section aria-label="Game Preview" className="w-full max-w-md mx-auto mb-10 sm:mb-12 min-w-0">
          <HeroIllustration />
        </section>

        {/* Three Core Tenets */}
        <section
          aria-label="How VibeCheck Works"
          className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-left pt-6 border-t border-slate-200"
        >
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 mb-2.5">
              <Zap className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Zero App Friction</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              No downloads or passwords. Friends join directly as guests via your shared invite link.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 mb-2.5">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Secret Locked Votes</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Votes remain encrypted and hidden until the room creator triggers the grand reveal.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 mb-2.5">
              <Share2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Viral Recap Cards</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Generate bite-sized recap cards ready for Instagram Stories, WhatsApp, and iMessage.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-slate-200 bg-white py-5 px-3.5 sm:px-4">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© 2026 VibeCheck. Built with Next.js App Router &amp; Tailwind CSS.</p>
        </div>
      </footer>
    </div>
  );
}
