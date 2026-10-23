"use client";

import React, { useState } from "react";
import { Lock, Check, AlertCircle, Loader2, Sparkles } from "lucide-react";
import type { GameParticipantState } from "@/lib/supabase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface PlayerVotingGridProps {
  participants: GameParticipantState[];
  myVoteTargetId: string | null;
  hasVoted: boolean;
  isSubmittingVote: boolean;
  actionError: string | null;
  onSubmitVote: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
}

export function PlayerVotingGrid({
  participants,
  myVoteTargetId,
  hasVoted,
  isSubmittingVote,
  actionError,
  onSubmitVote,
}: PlayerVotingGridProps) {
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);

  const activeTargetId = hasVoted ? myVoteTargetId : (myVoteTargetId || selectedTargetId);
  const selectedParticipant = participants.find((p) => p.user_id === selectedTargetId);

  const handleSelect = (userId: string) => {
    if (hasVoted || isSubmittingVote) return;
    setSelectedTargetId(userId);
  };

  const handleConfirmVote = async () => {
    if (!selectedTargetId || hasVoted || isSubmittingVote) return;
    await onSubmitVote(selectedTargetId);
  };

  return (
    <div
      data-testid="player-voting-grid"
      className="p-5 sm:p-6 rounded-2xl bg-[#141726] border border-[#272D45] shadow-2xl text-left arcade-glow space-y-4"
    >
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
            {hasVoted ? "Your Secret Vote" : "Select Your Choice"}
          </span>
          <span className="text-[11px] text-zinc-400">
            {hasVoted
              ? "Your choice is locked and hidden until results are revealed."
              : "Tap a player below to cast your secret vote."}
          </span>
        </div>

        {hasVoted && (
          <span
            data-testid="vote-locked-badge"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0"
          >
            <Lock className="w-3 h-3" />
            <span>Vote Locked</span>
          </span>
        )}
      </div>

      {/* Grid of Players */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {participants.map((player) => {
          const meta =
            AVATAR_METAS[player.avatar_key as AvatarPreset] ||
            AVATAR_METAS.avatar_1;
          const isSelected = activeTargetId === player.user_id;
          const isMyLockedVote = myVoteTargetId === player.user_id;

          return (
            <button
              key={player.user_id}
              type="button"
              onClick={() => handleSelect(player.user_id)}
              disabled={hasVoted || isSubmittingVote}
              data-testid={`candidate-card-${player.user_id}`}
              className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-all ${
                hasVoted
                  ? isMyLockedVote
                    ? "bg-[#1B2033] border-emerald-500/60 ring-2 ring-emerald-500/30 shadow-md shadow-emerald-950/40"
                    : "bg-[#0D0F17]/60 border-[#20253B] opacity-60 cursor-default"
                  : isSelected
                  ? "bg-[#1E2337] border-[#6366F1] ring-2 ring-[#6366F1]/50 shadow-md shadow-indigo-950/50 cursor-pointer"
                  : "bg-[#0D0F17] border-[#22283E] hover:border-zinc-600 hover:bg-[#151928] cursor-pointer"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-full bg-gradient-to-tr ${meta.gradient} flex items-center justify-center text-xs font-bold text-white shadow-inner shrink-0`}
                  aria-hidden="true"
                >
                  {meta.glyph}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-white truncate">
                      {player.display_name}
                    </span>
                    {player.is_current_user && (
                      <span className="text-[10px] font-semibold text-zinc-400">
                        (You)
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-500 block">
                    {player.role === "creator" ? "Host" : "Player"}
                  </span>
                </div>
              </div>

              {/* Selection status indicators */}
              <div className="shrink-0 flex items-center gap-1">
                {isMyLockedVote ? (
                  <span
                    data-testid="locked-vote-indicator"
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-800/60"
                  >
                    <Check className="w-3 h-3 stroke-[2.5]" />
                    <span>Your Pick</span>
                  </span>
                ) : isSelected && !hasVoted ? (
                  <span className="w-5 h-5 rounded-full bg-[#6366F1] text-white flex items-center justify-center text-xs">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Actionable Error Banner */}
      {actionError && (
        <div
          role="alert"
          data-testid="vote-submission-error"
          className="p-3 rounded-xl bg-rose-950/50 border border-rose-800/60 text-xs text-rose-300 flex items-start gap-2 animate-in fade-in duration-150"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-rose-200">Vote submission failed</p>
            <p className="mt-0.5 text-rose-300 leading-relaxed">{actionError}</p>
          </div>
        </div>
      )}

      {/* Submission CTA for unvoted state */}
      {!hasVoted && (
        <div className="pt-1">
          <button
            type="button"
            onClick={handleConfirmVote}
            disabled={!selectedTargetId || isSubmittingVote}
            data-testid="confirm-vote-button"
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all cursor-pointer shadow-lg shadow-indigo-950/40 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isSubmittingVote ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Locking in vote...</span>
              </>
            ) : selectedParticipant ? (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Lock in Vote for {selectedParticipant.display_name}</span>
              </>
            ) : (
              <span>Select a Player to Vote</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
