import React from "react";
import { Lock, Eye, Flame, Users, Check } from "lucide-react";

export function HeroIllustration() {
  return (
    <div
      aria-label="Illustration of a FriendLoop 'Most Likely To' challenge card"
      className="relative w-full max-w-md mx-auto"
    >
      {/* Ambient background glow */}
      <div
        className="absolute -inset-1.5 bg-gradient-to-r from-[#6366F1]/30 via-[#FF5376]/20 to-[#6366F1]/30 rounded-2xl blur-xl opacity-75 animate-subtle-pulse pointer-events-none"
        aria-hidden="true"
      />

      {/* Main Card Surface */}
      <div className="relative rounded-2xl bg-[#141726] border border-[#272D45] p-5 sm:p-6 shadow-2xl arcade-glow overflow-hidden">
        {/* Top bar / Category Tag */}
        <div className="flex items-center justify-between gap-2 border-b border-[#23283E] pb-3.5 mb-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF5376]/10 border border-[#FF5376]/30 text-[#FF5376] text-xs font-bold tracking-wide uppercase">
            <Flame className="w-3.5 h-3.5" />
            <span>Most Likely To</span>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            <span>3 of 4 Voted</span>
          </div>
        </div>

        {/* Prompt */}
        <div className="mb-5">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
            Round 01 Dilemma
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-zinc-100 mt-1 leading-snug">
            &ldquo;Who is most likely to order takeout while food is actively cooking in the oven?&rdquo;
          </h2>
        </div>

        {/* Player Roster & Secret Vote Tokens */}
        <div className="space-y-2.5 mb-5">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-medium px-1">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Room: The Weekend Crew
            </span>
            <span className="flex items-center gap-1 text-zinc-400">
              <Lock className="w-3 h-3 text-amber-400" /> Votes hidden
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Player 1 */}
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#1B1F33] border border-[#2B3252]">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
                M
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-zinc-200 truncate">Maya</p>
                <p className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                  <Check className="w-2.5 h-2.5" /> Locked in
                </p>
              </div>
            </div>

            {/* Player 2 */}
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#1B1F33] border border-[#2B3252]">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-pink-500 to-rose-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
                L
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-zinc-200 truncate">Leo</p>
                <p className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                  <Check className="w-2.5 h-2.5" /> Locked in
                </p>
              </div>
            </div>

            {/* Player 3 */}
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#1B1F33] border border-[#2B3252]">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
                S
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-zinc-200 truncate">Sam</p>
                <p className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                  <Check className="w-2.5 h-2.5" /> Locked in
                </p>
              </div>
            </div>

            {/* Player 4 (Pending) */}
            <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#161928]/60 border border-[#23283E] border-dashed">
              <div className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-medium text-zinc-500 shrink-0">
                J
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-zinc-400 truncate">Jordan</p>
                <p className="text-[10px] text-amber-400/90 animate-pulse">Thinking...</p>
              </div>
            </div>
          </div>
        </div>

        {/* Reveal Peek Banner */}
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-gradient-to-r from-indigo-950/60 to-purple-950/60 border border-indigo-800/30 text-xs text-zinc-300">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#6366F1]" />
            <span className="font-medium text-xs">Waiting for 1 more vote to trigger reveal</span>
          </div>
          <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider bg-indigo-900/50 px-2 py-0.5 rounded">
            Live
          </span>
        </div>
      </div>
    </div>
  );
}
