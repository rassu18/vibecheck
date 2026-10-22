"use client";

import React from "react";
import { CheckCircle2, Clock } from "lucide-react";

export interface VoteProgressBarProps {
  voteCount: number;
  totalEligibleVoters: number;
}

export function VoteProgressBar({
  voteCount,
  totalEligibleVoters,
}: VoteProgressBarProps) {
  const safeTotal = Math.max(0, totalEligibleVoters);
  const safeVotes = Math.max(0, Math.min(voteCount, safeTotal));
  const percentage = safeTotal > 0 ? Math.round((safeVotes / safeTotal) * 100) : 0;
  const isAllIn = safeTotal > 0 && safeVotes >= safeTotal;

  return (
    <div
      data-testid="vote-progress-bar"
      className="p-4 rounded-xl bg-[#0D0F17] border border-[#22283E] space-y-2.5"
    >
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-zinc-300">
          {isAllIn ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
          ) : (
            <Clock className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
          )}
          <span>
            {isAllIn ? "All votes are locked in!" : "Voting in progress..."}
          </span>
        </div>
        <span
          data-testid="vote-count-label"
          className="font-mono text-[11px] font-bold text-zinc-400"
        >
          {safeVotes} of {safeTotal} {safeTotal === 1 ? "vote" : "votes"} ({percentage}%)
        </span>
      </div>

      {/* Progress Track & Bar */}
      <div className="w-full h-2 rounded-full bg-[#181C2D] overflow-hidden">
        <div
          data-testid="vote-progress-fill"
          style={{ width: `${percentage}%` }}
          className={`h-full transition-all duration-300 rounded-full ${
            isAllIn
              ? "bg-[#10B981]"
              : "bg-gradient-to-r from-[#6366F1] to-[#FF5376]"
          }`}
          role="progressbar"
          aria-valuenow={safeVotes}
          aria-valuemin={0}
          aria-valuemax={safeTotal}
        />
      </div>
    </div>
  );
}
