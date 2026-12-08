"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import type { GetSquadLeaderboardResult } from "@/lib/firebase/types";
import { AVATAR_METAS } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface SquadLeaderboardTabProps {
  leaderboard: GetSquadLeaderboardResult | null;
  isNudgingUserId: string | null;
  onNudgeMember: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
}

export function SquadLeaderboardTab({
  leaderboard,
  isNudgingUserId,
  onNudgeMember,
}: SquadLeaderboardTabProps) {
  const entries = leaderboard?.entries || [];

  return (
    <div
      data-testid="squad-leaderboard-tab"
      className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Weekly Standings
          </h3>
          <p className="text-xs text-slate-500">
            Most picked squadmate this week
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-4">
          No votes yet this week.
        </p>
      ) : (
        <div className="divide-y divide-slate-100">
          {entries.map((entry, idx) => {
            const meta =
              AVATAR_METAS[entry.avatar_key as AvatarPreset] || AVATAR_METAS.avatar_1;
            const isNudging = isNudgingUserId === entry.user_id;

            return (
              <div
                key={entry.user_id}
                data-testid={`leaderboard-entry-${entry.user_id}`}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono text-slate-400 w-4 shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-base shrink-0">
                    {meta.glyph}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {entry.display_name}
                      </span>
                      {entry.is_weekly_mvp && (
                        <span
                          data-testid="weekly-mvp-badge"
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 border border-amber-200 text-amber-800"
                        >
                          👑 MVP
                        </span>
                      )}
                      {entry.is_current_user && (
                        <span className="text-[11px] text-slate-500">You</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                      <span>{entry.weekly_votes_received} votes</span>
                      <span>•</span>
                      <span>🔥 {entry.longest_streak}d</span>
                    </div>
                  </div>
                </div>

                {/* Compact Status / Nudge Pill */}
                <div className="shrink-0">
                  {entry.has_completed_today ? (
                    <span className="text-xs font-semibold text-emerald-600">
                      Done
                    </span>
                  ) : entry.can_nudge ? (
                    <button
                      type="button"
                      disabled={isNudging}
                      onClick={() => onNudgeMember(entry.user_id)}
                      data-testid={`nudge-button-${entry.user_id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 hover:bg-blue-100 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isNudging ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : null}
                      <span>Nudge</span>
                    </button>
                  ) : entry.nudged_today ? (
                    <span className="text-xs text-slate-400">Nudged</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
