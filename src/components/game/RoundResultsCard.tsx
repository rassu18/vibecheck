"use client";

import React, { useState } from "react";
import { Crown, Trophy, Play, Loader2, AlertCircle, Sparkles, LogOut } from "lucide-react";
import type {
  QuestionCategory,
  RoundVoteTally,
  RoundWinner,
} from "@/lib/supabase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";
import { CATEGORY_OPTIONS } from "@/components/game/StartGameCard";

export interface RoundResultsCardProps {
  isCreator: boolean;
  results: RoundVoteTally[] | null;
  winners: RoundWinner[];
  totalVotes: number;
  isStartingRound: boolean;
  actionError: string | null;
  onNextRound: (
    category?: QuestionCategory | 'all'
  ) => Promise<{ success: boolean; error?: string }>;
  onEndGame?: () => void;
  isEndingGame?: boolean;
}

export function RoundResultsCard({
  isCreator,
  results,
  winners,
  totalVotes,
  isStartingRound,
  actionError,
  onNextRound,
  onEndGame,
  isEndingGame = false,
}: RoundResultsCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<QuestionCategory | 'all'>("all");
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);

  const safeResults = results || [];
  const safeTotal = totalVotes > 0 ? totalVotes : safeResults.reduce((acc, r) => acc + r.vote_count, 0);

  const isTied = winners.length > 1;

  const handleNextRound = async () => {
    if (isStartingRound) return;
    await onNextRound(selectedCategory);
  };

  return (
    <div
      data-testid="round-results-card"
      className="p-5 sm:p-7 rounded-2xl bg-[#141726] border border-[#272D45] shadow-2xl text-left arcade-glow space-y-5 animate-in fade-in duration-300"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#23283E] pb-3.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">
              Round Results
            </h3>
            <span className="text-[11px] text-zinc-400">
              {safeTotal} {safeTotal === 1 ? "total vote" : "total votes"} cast
            </span>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
          Revealed
        </span>
      </div>

      {/* Winners Spotlight Banner */}
      {winners.length > 0 && (
        <div
          data-testid="winners-spotlight"
          className="p-4 rounded-xl bg-gradient-to-r from-amber-950/40 via-amber-900/20 to-amber-950/40 border border-amber-500/30 shadow-inner space-y-2"
        >
          <div className="flex items-center gap-1.5 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <Crown className="w-3.5 h-3.5" />
            <span>{isTied ? "Tied Winners!" : "Most Likely Winner!"}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {winners.map((winner) => {
              const meta =
                AVATAR_METAS[winner.avatar_key as AvatarPreset] ||
                AVATAR_METAS.avatar_1;

              return (
                <div
                  key={winner.target_user_id}
                  data-testid={`winner-item-${winner.target_user_id}`}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0D0F17]/80 border border-amber-500/40 shadow-sm"
                >
                  <div
                    className={`w-7 h-7 rounded-full bg-gradient-to-tr ${meta.gradient} flex items-center justify-center text-xs font-bold text-white`}
                    aria-hidden="true"
                  >
                    {meta.glyph}
                  </div>
                  <span className="text-sm font-bold text-white">
                    {winner.display_name}
                  </span>
                  <span className="text-[11px] font-mono font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded">
                    {winner.vote_count} {winner.vote_count === 1 ? "vote" : "votes"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Breakdown Tallies */}
      <div className="space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
          Vote Breakdown
        </span>

        {safeResults.length === 0 ? (
          <p className="text-xs text-zinc-500 italic py-2">
            No votes were cast in this round.
          </p>
        ) : (
          <div data-testid="results-tally-list" className="space-y-2.5">
            {safeResults.map((tally) => {
              const meta =
                AVATAR_METAS[tally.avatar_key as AvatarPreset] ||
                AVATAR_METAS.avatar_1;
              const pct =
                safeTotal > 0
                  ? Math.round((tally.vote_count / safeTotal) * 100)
                  : 0;

              return (
                <div
                  key={tally.target_user_id}
                  data-testid={`tally-row-${tally.target_user_id}`}
                  className="p-3 rounded-xl bg-[#0D0F17] border border-[#22283E] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-full bg-gradient-to-tr ${meta.gradient} flex items-center justify-center text-[10px] font-bold text-white shrink-0`}
                        aria-hidden="true"
                      >
                        {meta.glyph}
                      </div>
                      <span className="font-semibold text-white truncate">
                        {tally.display_name}
                      </span>
                    </div>

                    <span className="font-mono text-zinc-300 font-bold shrink-0">
                      {tally.vote_count} ({pct}%)
                    </span>
                  </div>

                  {/* Percentage Progress Bar */}
                  <div className="w-full h-1.5 rounded-full bg-[#181C2D] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-gradient-to-r from-[#6366F1] to-[#FF5376] rounded-full transition-all duration-300"
                    />
                  </div>

                  {/* Voter Chips */}
                  {tally.voters && tally.voters.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="text-[10px] text-zinc-500">Voted by:</span>
                      {tally.voters.map((voter) => (
                        <span
                          key={voter.voter_id}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-[#161B2E] text-zinc-300 border border-[#252C47]"
                        >
                          {voter.display_name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          data-testid="next-round-error"
          className="p-3 rounded-xl bg-rose-950/50 border border-rose-800/60 text-xs text-rose-300 flex items-start gap-2 animate-in fade-in duration-150"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-rose-200">Could not start next round</p>
            <p className="mt-0.5 text-rose-300 leading-relaxed">{actionError}</p>
          </div>
        </div>
      )}

      {/* Next Round Host Controls or Member Waiting State */}
      {isCreator ? (
        <div className="pt-2 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400 font-medium">Ready for the next card?</span>
            <button
              type="button"
              onClick={() => setShowCategoryPicker((prev) => !prev)}
              className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
            >
              {showCategoryPicker ? "Hide category options" : "Change category"}
            </button>
          </div>

          {showCategoryPicker && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition-all text-left ${
                    selectedCategory === cat.key
                      ? "bg-[#1E2337] border-[#6366F1] text-white"
                      : "bg-[#0D0F17] border-[#22283E] text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="mr-1">{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <button
              type="button"
              onClick={handleNextRound}
              disabled={isStartingRound || isEndingGame}
              data-testid="next-round-button"
              className="flex-1 w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all cursor-pointer shadow-lg shadow-indigo-950/40 disabled:opacity-50"
            >
              {isStartingRound ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Starting Next Round...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  <span>Next Dilemma Card</span>
                </>
              )}
            </button>

            {onEndGame && (
              <button
                type="button"
                onClick={onEndGame}
                disabled={isStartingRound || isEndingGame}
                data-testid="end-game-button"
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold text-zinc-300 hover:text-white bg-zinc-800/80 hover:bg-zinc-700/80 border border-zinc-700/60 transition-all cursor-pointer disabled:opacity-50 shrink-0"
              >
                <LogOut className="w-4 h-4 text-zinc-400" />
                <span>End Game</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          data-testid="waiting-for-host-next-round"
          className="p-3.5 rounded-xl bg-[#0D0F17] border border-[#22283E] text-xs text-zinc-400 flex items-center gap-2.5"
        >
          <Sparkles className="w-4 h-4 text-indigo-400 animate-pulse shrink-0" />
          <span>Waiting for the room host to start the next round...</span>
        </div>
      )}
    </div>
  );
}
