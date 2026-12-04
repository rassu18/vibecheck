"use client";

import React, { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { DailyDropRound, GetOrCreateDailyDropResult } from "@/lib/supabase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface DailyDropFlowProps {
  drop: GetOrCreateDailyDropResult;
  isVoting: boolean;
  actionError: string | null;
  lastCompletionReward: { coinsAwarded: number; newStreak: number } | null;
  onSubmitVote: (
    roundId: string,
    targetUserId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onViewResults: () => void;
}

export function DailyDropFlow({
  drop,
  isVoting,
  actionError,
  lastCompletionReward,
  onSubmitVote,
  onViewResults,
}: DailyDropFlowProps) {
  const firstUnvotedIdx = drop.rounds.findIndex((r) => !r.has_voted);
  const [activeIndex, setActiveIndex] = useState<number>(
    firstUnvotedIdx >= 0 ? firstUnvotedIdx : 0
  );
  const [lockedTargetId, setLockedTargetId] = useState<string | null>(null);

  const currentRound: DailyDropRound | undefined =
    drop.rounds[activeIndex] || drop.rounds[0];

  if (drop.has_completed_drop) {
    return (
      <div
        data-testid="daily-drop-completed-celebration"
        className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm text-center space-y-5"
      >
        <div className="text-3xl" aria-hidden="true">
          🎉
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xl font-semibold text-slate-900 tracking-tight">
            {drop.is_solo_demo ? "Solo demo done" : "All locked in"}
          </h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            {lastCompletionReward && lastCompletionReward.coinsAwarded > 0
              ? `You earned +${lastCompletionReward.coinsAwarded} Coins · 🔥 ${lastCompletionReward.newStreak}d streak`
              : "You’ve voted on today’s questions. Check results to see who picked you."}
          </p>
        </div>

        {lastCompletionReward && lastCompletionReward.coinsAwarded > 0 && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 tabular-nums">
            <span>🪙 +{lastCompletionReward.coinsAwarded} Coins</span>
            <span className="text-emerald-300">•</span>
            <span>🔥 {lastCompletionReward.newStreak}d</span>
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={onViewResults}
            data-testid="view-daily-results-button"
            className="w-full sm:w-auto px-6 py-3.5 rounded-2xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
          >
            See Results
          </button>
        </div>
      </div>
    );
  }

  if (!currentRound) return null;

  const handleSelectCandidate = async (candidateUserId: string) => {
    if (isVoting || currentRound.has_voted) return;
    setLockedTargetId(candidateUserId);

    const res = await onSubmitVote(currentRound.round_id, candidateUserId);
    if (res.success) {
      setLockedTargetId(null);
      if (activeIndex + 1 < drop.rounds.length) {
        setActiveIndex(activeIndex + 1);
      }
    } else {
      setLockedTargetId(null);
    }
  };

  return (
    <div data-testid="daily-drop-flow" className="space-y-6 py-2">
      {/* Ultra-thin 3px top segmented progress bar */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          {drop.rounds.map((r, idx) => (
            <button
              key={r.round_id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Question ${idx + 1} of ${drop.total_questions}`}
              className={`h-[3px] flex-1 rounded-full transition-colors cursor-pointer ${
                r.has_voted || idx === activeIndex
                  ? "bg-emerald-600"
                  : "bg-slate-200"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            {activeIndex + 1} of {drop.total_questions}
          </span>
          <span className="capitalize">{currentRound.category}</span>
        </div>
      </div>

      {/* Solo Demo Notice */}
      {drop.is_solo_demo && (
        <div
          data-testid="solo-demo-banner"
          className="px-4 py-3 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-700 font-medium"
        >
          Solo demo drop — invite 1+ friend to unlock 3-question daily drops.
        </div>
      )}

      {/* Centered, distraction-free prompt */}
      <div data-testid="daily-question-card" className="py-4 px-2 text-center">
        <h3 className="text-xl sm:text-2xl font-semibold text-slate-900 leading-snug tracking-tight max-w-md mx-auto">
          {currentRound.prompt}
        </h3>
      </div>

      {/* 4 Tactile Full-Width Candidate Cards */}
      <div className="space-y-2.5">
        {currentRound.candidates.map((candidate) => {
          const meta =
            AVATAR_METAS[candidate.avatar_key as AvatarPreset] || AVATAR_METAS.avatar_1;
          const isSelected =
            currentRound.my_vote_target_id === candidate.user_id ||
            lockedTargetId === candidate.user_id;

          return (
            <button
              key={candidate.user_id}
              type="button"
              disabled={isVoting || currentRound.has_voted}
              onClick={() => handleSelectCandidate(candidate.user_id)}
              data-testid={`daily-candidate-${candidate.user_id}`}
              className={`w-full h-16 px-4 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.98] disabled:cursor-not-allowed shadow-xs ${
                isSelected
                  ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                  : "bg-white border-slate-200/80 text-slate-900 hover:bg-slate-50 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0 ${
                    isSelected ? "bg-emerald-100" : "bg-slate-100"
                  }`}
                >
                  {meta.glyph}
                </div>
                <span className="text-base font-semibold truncate">
                  {candidate.display_name}
                </span>
              </div>

              {isSelected && (
                <span className="shrink-0 text-emerald-600">
                  {isVoting && lockedTargetId === candidate.user_id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {actionError && (
        <p role="alert" className="text-xs text-rose-600 text-center font-medium">
          {actionError}
        </p>
      )}
    </div>
  );
}
