"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2, ArrowRight, RotateCw, Clock } from "lucide-react";
import type { DailyDropRound, GetOrCreateDailyDropResult } from "@/lib/firebase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";
import { triggerVoteHaptic } from "@/lib/capacitor/native";

const QUESTION_DURATION_SEC = 15;

export interface DailyDropFlowProps {
  drop: GetOrCreateDailyDropResult;
  isVoting: boolean;
  actionError: string | null;
  lastCompletionReward: { coinsAwarded: number; newStreak: number } | null;
  timeoutPenaltyToast?: string | null;
  onSubmitVote: (
    roundId: string,
    targetUserId: string
  ) => Promise<{ success: boolean; error?: string }>;
  onViewResults: () => void;
  onAdvanceQuestion?: () => Promise<{ success: boolean; error?: string }>;
  onQuestionTimeout?: (
    questionIdx: number
  ) => Promise<{ penaltyApplied: boolean; coinsDeducted: number }>;
  onPlayNextRound?: (resetMatch?: boolean) => Promise<{ success: boolean; error?: string }>;
  isStartingNextRound?: boolean;
}

export function DailyDropFlow({
  drop,
  isVoting,
  actionError,
  lastCompletionReward,
  timeoutPenaltyToast = null,
  onSubmitVote,
  onViewResults,
  onAdvanceQuestion,
  onQuestionTimeout,
  onPlayNextRound,
  isStartingNextRound = false,
}: DailyDropFlowProps) {
  const firstUnvotedIdx = drop.rounds.findIndex((r) => !r.has_voted);
  const [localIndex, setLocalIndex] = useState<number>(
    firstUnvotedIdx >= 0 ? firstUnvotedIdx : 0
  );
  const [lockedTargetId, setLockedTargetId] = useState<string | null>(null);
  const [justVotedRoundId, setJustVotedRoundId] = useState<string | null>(null);

  const [prevDropId, setPrevDropId] = useState(drop.drop_id);
  if (prevDropId !== drop.drop_id) {
    setPrevDropId(drop.drop_id);
    setLocalIndex(0);
    setLockedTargetId(null);
    setJustVotedRoundId(null);
  }

  const activeIndex =
    typeof drop.current_question_index === "number"
      ? drop.current_question_index
      : localIndex;

  const currentRound: DailyDropRound | undefined =
    drop.rounds[activeIndex] || drop.rounds[0];

  const isViewingJustVoted =
    Boolean(currentRound && justVotedRoundId === currentRound.round_id);

  const activeCount =
    drop.active_member_ids && drop.active_member_ids.length > 0
      ? drop.active_member_ids.length
      : drop.member_count;
  const votedCount = currentRound
    ? currentRound.voted_count ??
      (currentRound.results
        ? currentRound.results.reduce((sum, r) => sum + r.vote_count, 0)
        : currentRound.has_voted
        ? 1
        : 0)
    : 0;
  const allActiveVoted = votedCount >= activeCount && activeCount > 0;
  const isQuestionRevealed = Boolean(
    drop.question_revealed ||
      (currentRound?.has_voted &&
        currentRound?.results &&
        currentRound.results.length > 0 &&
        !onAdvanceQuestion)
  );
  const showBreakdown = Boolean(
    (drop.question_revealed ||
      allActiveVoted ||
      (currentRound?.has_voted && !onAdvanceQuestion)) &&
      (currentRound?.results || drop.question_revealed)
  );

  const [secondsLeft, setSecondsLeft] = useState<number>(QUESTION_DURATION_SEC);
  const [timedOutKey, setTimedOutKey] = useState<string | null>(null);
  const timeoutFiredRef = useRef<Set<string>>(new Set());
  const lastHapticSecRef = useRef<number | null>(null);
  const localStartRef = useRef<{ key: string; startedAt: number }>({
    key: "",
    startedAt: 0,
  });

  const roundKey = `${drop.drop_id}_${drop.round_number || 1}_${activeIndex}`;
  const isTimedOut = timedOutKey === roundKey;

  useEffect(() => {
    if (localStartRef.current.key !== roundKey) {
      localStartRef.current = { key: roundKey, startedAt: Date.now() };
      lastHapticSecRef.current = null;
      setSecondsLeft(QUESTION_DURATION_SEC);
      setTimedOutKey(null);
    }

    if (
      drop.game_status !== "playing" ||
      drop.is_late_joiner ||
      !currentRound ||
      isQuestionRevealed ||
      showBreakdown
    ) {
      return;
    }

    const computeRemaining = () => {
      const startMs =
        typeof drop.question_started_at === "number" && drop.question_started_at > 0
          ? drop.question_started_at
          : localStartRef.current.startedAt;
      const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
      return Math.max(0, QUESTION_DURATION_SEC - elapsedSec);
    };

    const tick = () => {
      const rem = computeRemaining();
      setSecondsLeft(rem);
      if (rem > 0 && rem < 5 && lastHapticSecRef.current !== rem) {
        lastHapticSecRef.current = rem;
        void triggerVoteHaptic();
      }
      if (rem <= 0 && !currentRound.has_voted) {
        setTimedOutKey(roundKey);
      }
      if (
        rem <= 0 &&
        onQuestionTimeout &&
        !timeoutFiredRef.current.has(roundKey)
      ) {
        timeoutFiredRef.current.add(roundKey);
        void onQuestionTimeout(activeIndex);
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [
    roundKey,
    drop.game_status,
    drop.is_late_joiner,
    drop.question_started_at,
    currentRound,
    isQuestionRevealed,
    showBreakdown,
    activeIndex,
    onQuestionTimeout,
  ]);

  // Standalone completion view when game_status is not driving Results directly
  if (
    drop.game_status !== "playing" &&
    drop.has_completed_drop &&
    !isViewingJustVoted
  ) {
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
            All locked in
          </h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            {lastCompletionReward && lastCompletionReward.coinsAwarded > 0
              ? `You earned +${lastCompletionReward.coinsAwarded} Coins!`
              : `You’ve voted on all ${drop.total_questions} questions in this round. Check results to see who won.`}
          </p>
        </div>

        {lastCompletionReward && lastCompletionReward.coinsAwarded > 0 && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 tabular-nums">
            <span>🪙 +{lastCompletionReward.coinsAwarded} Coins</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onViewResults}
            data-testid="view-daily-results-button"
            className="w-full sm:w-auto px-6 py-3.5 rounded-2xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
          >
            See Results
          </button>

          {onPlayNextRound && (
            <button
              type="button"
              disabled={isStartingNextRound}
              onClick={() => void onPlayNextRound()}
              data-testid="celebration-next-round-button"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              {isStartingNextRound ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCw className="w-4 h-4" />
              )}
              <span>Play Again</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!currentRound) return null;

  // Late-joiner waiting gate when a round is already in progress
  if (drop.is_late_joiner) {
    return (
      <div
        data-testid="late-joiner-waiting-banner"
        className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2"
      >
        <div className="text-2xl" aria-hidden="true">
          ⏳
        </div>
        <h3 className="text-base font-bold text-amber-900">
          Round in progress — you&apos;ll join automatically for the next round!
        </h3>
        <p className="text-xs text-amber-800">
          Hang tight while the squad finishes the current 5-question round.
        </p>
      </div>
    );
  }

  const isHost = drop.is_creator ?? true;
  const isLastQuestion = activeIndex + 1 >= drop.rounds.length;

  const handleSelectCandidate = async (candidateUserId: string) => {
    if (isVoting || currentRound.has_voted) return;
    setLockedTargetId(candidateUserId);

    const res = await onSubmitVote(currentRound.round_id, candidateUserId);
    setLockedTargetId(null);
    if (res.success) {
      setJustVotedRoundId(currentRound.round_id);
    }
  };

  const handleNextStep = async () => {
    setJustVotedRoundId(null);
    if (onAdvanceQuestion) {
      await onAdvanceQuestion();
      return;
    }
    if (activeIndex + 1 < drop.rounds.length) {
      setLocalIndex(activeIndex + 1);
    } else {
      onViewResults();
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
              onClick={() => {
                if (typeof drop.current_question_index !== "number") {
                  setJustVotedRoundId(null);
                  setLocalIndex(idx);
                }
              }}
              aria-label={`Question ${idx + 1} of ${drop.total_questions}`}
              className={`h-[3px] flex-1 rounded-full transition-colors ${
                r.has_voted || idx <= activeIndex
                  ? "bg-emerald-600"
                  : "bg-slate-200"
              }`}
            />
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-slate-700">
            Question {activeIndex + 1} of {drop.total_questions}
          </span>
          <div className="flex items-center gap-2">
            {!showBreakdown && (
              <span
                data-testid="question-timer-pill"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[11px] font-bold tabular-nums border transition-colors ${
                  secondsLeft < 5
                    ? "bg-amber-100 text-amber-800 border-amber-300"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>{secondsLeft}s</span>
              </span>
            )}
            <span data-testid="live-vote-progress" className="font-mono text-slate-600">
              {votedCount} of {activeCount} voted
            </span>
          </div>
        </div>
        {!showBreakdown && (
          <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              data-testid="question-timer-bar"
              className={`h-full transition-all duration-200 ${
                secondsLeft < 5 ? "bg-amber-500" : "bg-blue-500"
              }`}
              style={{
                width: `${Math.max(0, Math.min(100, (secondsLeft / QUESTION_DURATION_SEC) * 100))}%`,
              }}
            />
          </div>
        )}
      </div>

      {!showBreakdown &&
        !currentRound.has_voted &&
        (isTimedOut || Boolean(timeoutPenaltyToast)) && (
          <div
            role="status"
            data-testid="timeout-penalty-toast"
            className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 text-center"
          >
            {timeoutPenaltyToast ||
              "⏰ Time's up! -10 coins — Cast your vote now so everyone can see the results!"}
          </div>
        )}

      {/* Centered, distraction-free prompt */}
      <div data-testid="daily-question-card" className="py-4 px-2 text-center">
        <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-blue-600 mb-2">
          {currentRound.category}
        </span>
        <h3 className="text-xl sm:text-2xl font-semibold text-slate-900 leading-snug tracking-tight max-w-md mx-auto">
          {currentRound.prompt}
        </h3>
      </div>

      {/* Tactile Full-Width Candidate Cards */}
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

      {/* Strict Vote Gate: waiting message naming who still needs to vote */}
      {!showBreakdown && currentRound.has_voted && (() => {
        const pendingNames = currentRound.pending_voter_names || [];
        const waitingWho =
          pendingNames.length > 0
            ? pendingNames.join(", ")
            : `${Math.max(1, activeCount - votedCount)} ${
                activeCount - votedCount === 1 ? "player" : "players"
              }`;
        const isLate = isTimedOut || secondsLeft <= 0;

        return (
          <div
            data-testid="waiting-for-votes-banner"
            className={`p-3 rounded-2xl border text-xs font-semibold text-center ${
              isLate
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            {isLate
              ? `⏰ Time's up! -10 coins applied to late voters — Waiting for ${waitingWho} to vote...`
              : `⏳ Waiting for ${waitingWho} to lock in their vote... (${votedCount}/${activeCount} • ${secondsLeft}s)`}
          </div>
        );
      })()}

      {/* Instant Crowd Percentage Bars (only after all active players voted OR 15s timer expired) */}
      {(showBreakdown || isQuestionRevealed) && (
        <div
          data-testid="instant-crowd-results"
          className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900">Question Breakdown</span>
            <span className="text-emerald-700 font-semibold">Revealed ✓</span>
          </div>

          {currentRound.results &&
          currentRound.results.length > 0 &&
          votedCount > 0 ? (
            <div className="space-y-2">
              {currentRound.results.map((item) => {
                const meta =
                  AVATAR_METAS[item.avatar_key as AvatarPreset] || AVATAR_METAS.avatar_1;
                return (
                  <div
                    key={item.target_user_id}
                    className="relative h-10 rounded-xl bg-slate-50 border border-slate-200/70 overflow-hidden flex items-center justify-between px-3"
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-blue-500/15 transition-all duration-500"
                      style={{ width: `${item.percentage}%` }}
                    />
                    <span className="relative z-10 text-xs font-semibold text-slate-900 flex items-center gap-2">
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
            <p
              data-testid="no-votes-cast-banner"
              className="text-xs text-slate-500 font-medium py-2 text-center"
            >
              No votes cast this round
            </p>
          )}

          {(isHost || !onAdvanceQuestion) && (
            <button
              type="button"
              onClick={() => void handleNextStep()}
              data-testid="next-question-button"
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
            >
              <span>
                {isLastQuestion ? "See Final Results" : "Next Question"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {actionError && (
        <p role="alert" className="text-xs text-rose-600 text-center font-medium">
          {actionError}
        </p>
      )}
    </div>
  );
}
