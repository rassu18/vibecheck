"use client";

import React, { useState } from "react";
import {
  Trophy,
  Crown,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import type { GameFinalResults, QuestionCategory } from "@/lib/firebase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";
import { CATEGORY_OPTIONS } from "@/components/game/StartGameCard";

export interface FinalResultsCardProps {
  finalResults: GameFinalResults;
  isCreator: boolean;
  isStartingRound: boolean;
  actionError: string | null;
  onStartNewGame: (
    category?: QuestionCategory | "all" | null
  ) => Promise<{ success: boolean; error?: string }>;
}

export function FinalResultsCard({
  finalResults,
  isCreator,
  isStartingRound,
  actionError,
  onStartNewGame,
}: FinalResultsCardProps) {
  const [selectedCategory, setSelectedCategory] = useState<QuestionCategory | "all">("all");
  const [expandedRoundId, setExpandedRoundId] = useState<string | null>(null);

  const { reason, total_rounds, completed_rounds, overall_summary } = finalResults;
  const topWinners = overall_summary.top_winners || [];
  const maxRoundsWon = topWinners.length > 0 ? topWinners[0].rounds_won : 0;
  const isTie = topWinners.filter((w) => w.rounds_won === maxRoundsWon).length > 1;

  const toggleRoundDetails = (roundId: string) => {
    setExpandedRoundId((prev) => (prev === roundId ? null : roundId));
  };

  const handleStartNewGame = async () => {
    await onStartNewGame(selectedCategory);
  };

  return (
    <div
      data-testid="final-results-card"
      className="p-5 sm:p-7 rounded-2xl bg-white border border-slate-200 text-left shadow-sm space-y-6"
    >
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                {reason === "pool_exhausted" ? "Game Complete!" : "Game Over"}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                {total_rounds} {total_rounds === 1 ? "Round" : "Rounds"} Played
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {reason === "pool_exhausted"
                ? "All available dilemmas in the library have been played! Check out the final standings."
                : "The host concluded the game session. Here are the results for all revealed rounds."}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Top Champions Banner */}
      {topWinners.length > 0 && maxRoundsWon > 0 ? (
        <div className="p-4 sm:p-5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
              {isTie ? "Tied Overall Champions" : "Overall Game Champion"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {topWinners
              .filter((w) => w.rounds_won === maxRoundsWon)
              .map((winner) => {
                const meta =
                  AVATAR_METAS[winner.avatar_key as AvatarPreset] ||
                  AVATAR_METAS.avatar_1;

                return (
                  <div
                    key={winner.user_id}
                    data-testid="final-champion-card"
                    className="flex items-center justify-between p-3 rounded-lg bg-white border border-amber-200 shadow-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full bg-gradient-to-tr ${meta.gradient} flex items-center justify-center text-sm font-bold text-white shadow-inner shrink-0`}
                        aria-hidden="true"
                      >
                        {meta.glyph}
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-slate-900 truncate block">
                          {winner.display_name}
                        </span>
                        <span className="text-[11px] text-amber-700 font-medium">
                          Voted Most Likely in {winner.rounds_won} {winner.rounds_won === 1 ? "round" : "rounds"}
                        </span>
                      </div>
                    </div>

                    <span className="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      Champion
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
          No rounds were revealed before the game ended.
        </div>
      )}

      {/* 3. Completed Rounds List */}
      {completed_rounds.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Dilemma History & Results
            </span>
            <span className="text-[11px] text-slate-500">
              Click a round to inspect voter breakdown
            </span>
          </div>

          <div className="space-y-2.5">
            {completed_rounds.map((round) => {
              const isExpanded = expandedRoundId === round.round_id;
              const winnersList = round.winners || [];

              return (
                <div
                  key={round.round_id}
                  data-testid="completed-round-summary"
                  className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    data-testid={`expand-round-${round.round_id}`}
                    onClick={() => toggleRoundDetails(round.round_id)}
                    className="w-full p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-left hover:bg-blue-50/40 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                          Round {round.round_number}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-blue-600 tracking-wider">
                          {round.category}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                        &ldquo;{round.question.prompt}&rdquo;
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block font-medium">Winner:</span>
                        <span className="text-xs font-bold text-emerald-700">
                          {winnersList.map((w) => w.display_name).join(", ") || "No votes"}
                        </span>
                      </div>
                      <div className="p-1 rounded-md text-slate-400 hover:text-slate-700">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Expanded Voter Breakdown */}
                  {isExpanded && (
                    <div
                      data-testid="round-voters-breakdown"
                      className="p-4 pt-3 border-t border-slate-200 bg-white space-y-3"
                    >
                      <span className="text-[11px] font-bold text-slate-500 block">
                        Detailed Vote Tallies ({round.vote_count} votes cast)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {round.results.map((target) => (
                          <div
                            key={target.target_user_id}
                            className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between font-semibold text-slate-900">
                              <span>{target.display_name}</span>
                              <span className="font-mono font-bold text-emerald-700">
                                {target.vote_count} {target.vote_count === 1 ? "vote" : "votes"}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-600 leading-relaxed">
                              Voted by: {target.voters.map((v) => v.display_name).join(", ")}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          data-testid="final-results-error"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{actionError}</span>
        </div>
      )}

      {/* 5. Start New Game Controls */}
      <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        {isCreator ? (
          <>
            <div className="space-y-1 text-center sm:text-left">
              <span className="text-xs font-bold text-slate-900 block">
                Start Another Game
              </span>
              <p className="text-[11px] text-slate-600">
                Pick a category or play all categories with a fresh question pool.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <select
                aria-label="Category selector for new game"
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value as QuestionCategory | "all")
                }
                disabled={isStartingRound}
                className="w-full sm:w-44 px-3 py-2 rounded-xl text-xs font-semibold bg-white text-slate-900 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.emoji} {opt.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleStartNewGame}
                disabled={isStartingRound}
                data-testid="start-new-game-button"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer shadow-sm disabled:opacity-50 shrink-0"
              >
                {isStartingRound ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Starting New Game...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Start New Game</span>
                  </>
                )}
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-600 w-full justify-center sm:justify-start">
            <HelpCircle className="w-4 h-4 text-blue-600 animate-pulse" />
            <span>Waiting for the room host to start a new game session...</span>
          </div>
        )}
      </div>
    </div>
  );
}
