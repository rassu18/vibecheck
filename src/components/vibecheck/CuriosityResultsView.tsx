"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import type { GetOrCreateDailyDropResult, RevealMyVoterResult } from "@/lib/supabase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface CuriosityResultsViewProps {
  drop: GetOrCreateDailyDropResult;
  isRevealing: boolean;
  actionError: string | null;
  lastRevealedVoter: RevealMyVoterResult["voter"] | null;
  onRevealVoter: (
    roundId: string
  ) => Promise<{ success: boolean; error?: string }>;
}

export function CuriosityResultsView({
  drop,
  isRevealing,
  actionError,
  lastRevealedVoter,
  onRevealVoter,
}: CuriosityResultsViewProps) {
  return (
    <div data-testid="curiosity-results-view" className="space-y-4">
      {actionError && (
        <div
          role="alert"
          data-testid="reveal-error-banner"
          className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
        >
          {actionError}
        </div>
      )}

      {lastRevealedVoter && (
        <div
          data-testid="newly-revealed-voter-banner"
          className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-sm text-blue-900 animate-in fade-in duration-200"
        >
          <span className="font-semibold text-blue-700">
            {lastRevealedVoter.display_name}
          </span>{" "}
          picked you on this question.
        </div>
      )}

      {drop.rounds.map((round) => {
        const hasVotesForMe = round.my_votes_received_count > 0;
        const canAffordReveal = drop.my_coins >= 50;

        return (
          <div
            key={round.round_id}
            data-testid={`curiosity-round-${round.question_index}`}
            className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Question {round.question_index}</span>
              <span className="capitalize">{round.category}</span>
            </div>

            <h4 className="text-base font-semibold text-slate-900 leading-snug tracking-tight">
              {round.prompt}
            </h4>

            {/* Clean Ocean Blue Curiosity Highlight Card */}
            {hasVotesForMe && (
              <div
                data-testid={`someone-voted-for-you-${round.question_index}`}
                className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs font-semibold text-blue-900">
                    👀{" "}
                    {round.my_votes_received_count === 1
                      ? "1 person picked you"
                      : `${round.my_votes_received_count} people picked you`}
                  </div>

                  {round.unrevealed_voters_count > 0 && (
                    <button
                      type="button"
                      disabled={isRevealing || !canAffordReveal}
                      onClick={() => onRevealVoter(round.round_id)}
                      data-testid={`reveal-voter-button-${round.question_index}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed shrink-0"
                    >
                      {isRevealing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : null}
                      <span>
                        {canAffordReveal ? "Reveal (50 🪙)" : "Need 50 Coins"}
                      </span>
                    </button>
                  )}
                </div>

                {/* Smoothly Expanded Revealed Voters */}
                {round.revealed_voters.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1 animate-in fade-in duration-200">
                    {round.revealed_voters.map((voter) => {
                      const meta =
                        AVATAR_METAS[voter.avatar_key as AvatarPreset] ||
                        AVATAR_METAS.avatar_1;
                      return (
                        <span
                          key={voter.voter_id}
                          data-testid="revealed-voter-chip"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-blue-200 text-xs font-medium text-slate-900 shadow-2xs"
                        >
                          <span>{meta.glyph}</span>
                          <span>{voter.display_name}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Editorial Horizontal Fill-Bar Percentage Rows */}
            {round.results && round.results.length > 0 ? (
              <div className="space-y-2 pt-1">
                {round.results.map((item) => {
                  const meta =
                    AVATAR_METAS[item.avatar_key as AvatarPreset] ||
                    AVATAR_METAS.avatar_1;
                  return (
                    <div
                      key={item.target_user_id}
                      className="relative h-11 rounded-xl bg-slate-50 border border-slate-200/70 overflow-hidden flex items-center justify-between px-3.5"
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-blue-500/15 transition-all duration-500"
                        style={{ width: `${item.percentage}%` }}
                      />
                      <span className="relative z-10 text-sm font-medium text-slate-900 flex items-center gap-2">
                        <span>{meta.glyph}</span>
                        <span>{item.display_name}</span>
                      </span>
                      <span className="relative z-10 text-xs font-semibold text-slate-600 tabular-nums">
                        {item.percentage}% ({item.vote_count})
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Vote on all questions to see results.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
