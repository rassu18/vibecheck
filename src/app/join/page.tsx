import React, { Suspense } from "react";
import Link from "next/link";
import { JoinGroupContent } from "./JoinGroupContent";

export default function JoinPage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-slate-50 text-slate-900 overflow-x-hidden">
      {/* Top Header */}
      <header className="w-full border-b border-slate-200 bg-white/90 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0 group">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shadow-sm shrink-0">
              <span className="font-black text-white text-sm tracking-tighter">VC</span>
            </div>
            <span className="font-extrabold text-base sm:text-lg md:text-xl tracking-tight text-slate-900">
              Vibe<span className="text-emerald-600">Check</span>
            </span>
          </Link>

          <Link
            href="/"
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            ← Back to Home
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-3.5 sm:px-6 py-8 sm:py-16 max-w-5xl mx-auto w-full min-w-0">
        <Suspense
          fallback={
            <div className="text-slate-500 text-xs py-8 animate-pulse text-center">
              Loading room joiner...
            </div>
          }
        >
          <JoinGroupContent />
        </Suspense>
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
