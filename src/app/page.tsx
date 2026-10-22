import React from "react";
import Link from "next/link";
import { CreateGroupButton } from "@/components/CreateGroupButton";
import { HeroIllustration } from "@/components/HeroIllustration";
import { Sparkles, Zap, ShieldCheck, Share2, FileText } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#0D0F17] text-[#F3F4F8]">
      {/* Top Navigation Bar */}
      <header className="w-full border-b border-[#1E2337] bg-[#0D0F17]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* Logo Mark */}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#6366F1] to-[#FF5376] flex items-center justify-center shadow-md shadow-indigo-900/30">
              <span className="font-black text-white text-base tracking-tighter">FL</span>
            </div>
            <span className="font-extrabold text-lg sm:text-xl tracking-tight text-white">
              Friend<span className="text-[#FF5376]">Loop</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1C2136] text-zinc-300 border border-[#2B3252]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              Milestone 1 Foundation
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-14 max-w-5xl mx-auto w-full">
        {/* Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#181C2E] border border-[#2B3252] text-xs font-semibold text-zinc-300 mb-5">
            <Sparkles className="w-3.5 h-3.5 text-[#FF5376]" />
            <span>Mobile-First Social Party Game</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.15] mb-4">
            Party games for your{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#6366F1] via-[#A855F7] to-[#FF5376]">
              inner circle.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed max-w-xl mx-auto">
            Drop an invite link in your group chat. Cast secret votes on hilarious dilemmas asynchronously. Reveal the results together and share the fallout.
          </p>
        </div>

        {/* Visual Element / Kinetic Arcade Preview */}
        <section aria-label="Game Preview" className="w-full mb-10 sm:mb-12">
          <HeroIllustration />
        </section>

        {/* Prominent Action Callout */}
        <section aria-label="Get Started" className="w-full max-w-md mx-auto mb-14">
          <CreateGroupButton />
        </section>

        {/* Three Core Tenets (Non-bloated, crisp value points) */}
        <section
          aria-label="How FriendLoop Works"
          className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-4 text-left pt-6 border-t border-[#1E2337]"
        >
          <div className="p-4 rounded-xl bg-[#131625] border border-[#23283E]">
            <div className="w-8 h-8 rounded-lg bg-[#6366F1]/10 border border-[#6366F1]/30 flex items-center justify-center text-[#6366F1] mb-2.5">
              <Zap className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-zinc-100">Zero App Friction</h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              No downloads or passwords. Friends join directly as guests via your shared invite link.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#131625] border border-[#23283E]">
            <div className="w-8 h-8 rounded-lg bg-[#FF5376]/10 border border-[#FF5376]/30 flex items-center justify-center text-[#FF5376] mb-2.5">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-zinc-100">Secret Locked Votes</h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Votes remain encrypted and hidden until the room creator triggers the grand reveal.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#131625] border border-[#23283E]">
            <div className="w-8 h-8 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] mb-2.5">
              <Share2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-zinc-100">Viral Recap Cards</h3>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Generate bite-sized recap cards ready for Instagram Stories, WhatsApp, and iMessage.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-[#1E2337] bg-[#0A0C13] py-6 px-4">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <p>© 2026 FriendLoop. Built with Next.js App Router & Tailwind CSS.</p>
          <div className="flex items-center gap-4">
            <Link
              href="/#roadmap"
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Roadmap: README_FriendLoop_Roadmap.md</span>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
