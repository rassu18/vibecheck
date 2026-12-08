"use client";

import React, { useEffect, useState } from "react";
import { Loader2, AlertCircle, Copy, Check, Play, ArrowRight } from "lucide-react";
import type { AuthUser, SquadGameStatus } from "@/lib/firebase/types";
import type { Profile } from "@/lib/hooks/useProfile";
import { useDailyDrop } from "@/lib/hooks/useDailyDrop";
import { ProfileStatsBar } from "@/components/vibecheck/ProfileStatsBar";
import { DailyDropFlow } from "@/components/vibecheck/DailyDropFlow";
import { CuriosityResultsView } from "@/components/vibecheck/CuriosityResultsView";
import { InviteSquadCard } from "@/components/vibecheck/InviteSquadCard";
import { REGION_OPTIONS, type SquadRegion } from "@/lib/region";

export interface VibeCheckSquadViewProps {
  groupId: string;
  user: AuthUser | null;
  profile: Profile | null;
  isAuthLoading: boolean;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateAvatar?: (avatarEmoji: string, avatarColor: string) => Promise<Profile | null>;
  onGameStatusChange?: (status: SquadGameStatus) => void;
}

export function VibeCheckSquadView({
  groupId,
  user,
  profile,
  isAuthLoading,
  initializeGuest,
  updateProfile,
  updateAvatar,
  onGameStatusChange,
}: VibeCheckSquadViewProps) {
  const {
    drop,
    isLoading,
    error,
    actionError,
    isVoting,
    isRevealing,
    isStartingNextRound,
    lastCompletionReward,
    lastRevealedVoter,
    timeoutPenaltyToast,
    submitVote,
    revealVoter,
    startGame,
    advanceQuestion,
    triggerQuestionTimeout,
    startNextRound,
    changeRegion,
  } = useDailyDrop(groupId, user, isAuthLoading);

  const [copiedCode, setCopiedCode] = useState(false);

  const currentStatus: SquadGameStatus = drop?.game_status || "lobby";
  useEffect(() => {
    onGameStatusChange?.(currentStatus);
  }, [currentStatus, onGameStatusChange]);

  if (isLoading) {
    return (
      <div className="p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
        <span>Loading room...</span>
      </div>
    );
  }

  if (error || !drop) {
    return (
      <div
        role="alert"
        className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5"
      >
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{error || "Could not load game room."}</span>
      </div>
    );
  }

  const handleCopyCode = async () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(drop.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const gameStatus = drop.game_status || "lobby";
  const isCreator = drop.is_creator ?? true;
  const hasEnoughPlayers = drop.member_count >= 2;
  const totalPoints = profile?.total_points ?? 0;

  return (
    <div data-testid="vibecheck-squad-view" className="space-y-3">
      {gameStatus === "playing" ? (
        <div
          data-testid="playing-compact-header"
          className="sticky top-16 z-30 px-3.5 py-2 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200/90 shadow-xs flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="font-bold text-slate-900 truncate">
              Room: {drop.group_name}
            </span>
            <span className="text-slate-300">•</span>
            <button
              type="button"
              onClick={handleCopyCode}
              data-testid="squad-invite-code"
              className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700 hover:text-slate-900 cursor-pointer shrink-0"
              title="Copy Room Code"
            >
              <span>Code: {drop.invite_code}</span>
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-2 shrink-0 font-semibold tabular-nums">
            <span className="text-amber-700">⭐ {totalPoints} pts</span>
            <span className="text-blue-700">🪙 {drop.my_coins}</span>
          </div>
        </div>
      ) : (
        <ProfileStatsBar
          profile={profile}
          coinsOverride={drop.my_coins}
          initializeGuest={initializeGuest}
          updateProfile={updateProfile}
          updateAvatar={updateAvatar}
        />
      )}

      {/* Compact Room Code & Question Pack Strip (only in lobby; collapsed during playing & results) */}
      {gameStatus === "lobby" && (
        <div className="px-4 py-2.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Code</span>
            <button
              type="button"
              onClick={handleCopyCode}
              data-testid="squad-invite-code"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-mono font-semibold text-slate-900 tabular-nums cursor-pointer transition-colors"
            >
              <span>{drop.invite_code}</span>
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </button>
          </div>

          {/* Compact Region Pack Selector */}
          <div
            className="inline-flex items-center gap-1 p-0.5 rounded-full bg-slate-100"
            role="group"
            aria-label="Question pack region"
          >
            {REGION_OPTIONS.map((opt) => {
              const isSelected = (drop.region || "GLOBAL") === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void changeRegion(opt.value as SquadRegion)}
                  data-testid={`lobby-region-pill-${opt.value}`}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.flag} {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 1. LOBBY STATE: Primary Start Game / Waiting Control first, Invite Friends below */}
      {gameStatus === "lobby" && (
        <div data-testid="room-lobby-state" className="space-y-4">
          <div
            data-testid="lobby-primary-controls"
            className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3"
          >
            {isCreator ? (
              <button
                type="button"
                disabled={!hasEnoughPlayers || isStartingNextRound}
                onClick={() => void startGame()}
                data-testid="lobby-start-game-button"
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer shadow-sm disabled:opacity-50 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed"
              >
                {isStartingNextRound ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Starting Game...</span>
                  </>
                ) : !hasEnoughPlayers ? (
                  <span>
                    Waiting for at least 2 players ({drop.member_count}/2)...
                  </span>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    <span>Start Game</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : (
              <p className="text-xs text-center text-slate-600 font-medium py-1">
                {hasEnoughPlayers
                  ? "Ready! Waiting for the host to start the game..."
                  : `Waiting for at least 2 players (${drop.member_count}/2)...`}
              </p>
            )}
          </div>

          <InviteSquadCard
            squadName={drop.group_name}
            inviteCode={drop.invite_code}
            inviteToken={drop.invite_code}
          />
        </div>
      )}

      {/* 2. PLAYING STATE: Live 5-Question Sequence */}
      {gameStatus === "playing" && (
        <DailyDropFlow
          drop={drop}
          isVoting={isVoting}
          actionError={actionError}
          lastCompletionReward={lastCompletionReward}
          timeoutPenaltyToast={timeoutPenaltyToast}
          onSubmitVote={submitVote}
          onViewResults={() => void advanceQuestion()}
          onAdvanceQuestion={advanceQuestion}
          onQuestionTimeout={triggerQuestionTimeout}
          onPlayNextRound={startNextRound}
          isStartingNextRound={isStartingNextRound}
        />
      )}

      {/* 3. RESULTS STATE: Final Results + Conditional 50-Coin Reveal (3+ players) + Play Again */}
      {gameStatus === "results" && (
        <CuriosityResultsView
          drop={drop}
          isRevealing={isRevealing}
          actionError={actionError}
          lastRevealedVoter={lastRevealedVoter}
          onRevealVoter={revealVoter}
          onPlayNextRound={startNextRound}
          isStartingNextRound={isStartingNextRound}
        />
      )}
    </div>
  );
}
