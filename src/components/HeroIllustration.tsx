import React from "react";
import { Lock, Eye, Flame, Users, Check } from "lucide-react";

export function HeroIllustration() {
  return (
    <div
      aria-label="Illustration of a VibeCheck 'Most Likely To' challenge card"
      className="relative w-full max-w-md mx-auto min-w-0"
    >
      {/* Main Card Surface */}
      <div className="relative rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 md:p-6 shadow-sm overflow-hidden min-w-0">
        {/* Top bar / Category Tag */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3.5 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-600 text-xs font-bold tracking-wide uppercase shrink-0">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>Most Likely To</span>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>3 of 4 Voted</span>
          </div>
        </div>

        {/* Prompt */}
        <div className="mb-4 sm:mb-5 min-w-0">
          <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase block">
            Round 01 Dilemma
          </span>
          <h2 className="text-base sm:text-lg md:text-xl font-bold text-slate-900 mt-1 leading-snug break-words">
            &ldquo;Who is most likely to order takeout while food is actively cooking in the oven?&rdquo;
          </h2>
        </div>

        {/* Player Roster & Secret Vote Tokens */}
        <div className="space-y-2 mb-4 sm:mb-5 min-w-0">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium px-0.5 gap-2 flex-wrap">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Room: The Weekend Crew</span>
            </span>
            <span className="flex items-center gap-1 text-slate-500 shrink-0 text-[11px] sm:text-xs">
              <Lock className="w-3 h-3 text-amber-500 shrink-0" />
              <span>Votes hidden</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Player 1 */}
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 min-w-0">
              <div className="w-7 h-7 rounded-full bg-emerald-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                M
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">Maya</p>
                <p className="text-[10px] text-emerald-700 flex items-center gap-0.5 truncate">
                  <Check className="w-2.5 h-2.5 shrink-0" />
                  <span>Locked in</span>
                </p>
              </div>
            </div>

            {/* Player 2 */}
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 min-w-0">
              <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                L
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">Leo</p>
                <p className="text-[10px] text-emerald-700 flex items-center gap-0.5 truncate">
                  <Check className="w-2.5 h-2.5 shrink-0" />
                  <span>Locked in</span>
                </p>
              </div>
            </div>

            {/* Player 3 */}
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 min-w-0">
              <div className="w-7 h-7 rounded-full bg-emerald-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                S
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">Sam</p>
                <p className="text-[10px] text-emerald-700 flex items-center gap-0.5 truncate">
                  <Check className="w-2.5 h-2.5 shrink-0" />
                  <span>Locked in</span>
                </p>
              </div>
            </div>

            {/* Player 4 (Pending) */}
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 border-dashed min-w-0">
              <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-xs font-medium text-slate-600 shrink-0">
                J
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-600 truncate">Jordan</p>
                <p className="text-[10px] text-slate-400 truncate">Thinking...</p>
              </div>
            </div>
          </div>
        </div>

        {/* Reveal Peek Banner */}
        <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Eye className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-medium text-xs leading-tight break-words">
              Waiting for 1 more vote to trigger reveal
            </span>
          </div>
          <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider bg-white px-2 py-0.5 rounded border border-blue-200 shrink-0 self-start sm:self-auto">
            Live
          </span>
        </div>
      </div>
    </div>
  );
}
