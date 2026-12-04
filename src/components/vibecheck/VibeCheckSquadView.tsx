"use client";

import React, { useState } from "react";
import { Loader2, AlertCircle, ArrowUpRight, Copy, Check } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import type { Profile } from "@/lib/hooks/useProfile";
import { useDailyDrop } from "@/lib/hooks/useDailyDrop";
import { ProfileStatsBar } from "@/components/vibecheck/ProfileStatsBar";
import { DailyDropFlow } from "@/components/vibecheck/DailyDropFlow";
import { CuriosityResultsView } from "@/components/vibecheck/CuriosityResultsView";
import { SquadLeaderboardTab } from "@/components/vibecheck/SquadLeaderboardTab";
import { buildWhatsAppShareUrl } from "@/components/vibecheck/SquadsDashboard";

export interface VibeCheckSquadViewProps {
  groupId: string;
  user: User | null;
  profile: Profile | null;
  isAuthLoading: boolean;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile: (displayName: string, avatarKey: string) => Promise<Profile | null>;
}

type SquadTab = "drop" | "results" | "leaderboard";

export function VibeCheckSquadView({
  groupId,
  user,
  profile,
  isAuthLoading,
  initializeGuest,
  updateProfile,
}: VibeCheckSquadViewProps) {
  const {
    drop,
    leaderboard,
    isLoading,
    error,
    actionError,
    isVoting,
    isRevealing,
    isNudgingUserId,
    isSimulatingDay,
    lastCompletionReward,
    lastRevealedVoter,
    submitVote,
    revealVoter,
    nudgeMember,
    simulateNewDay,
  } = useDailyDrop(groupId, user, isAuthLoading);

  const [activeTab, setActiveTab] = useState<SquadTab>("drop");
  const [copiedCode, setCopiedCode] = useState(false);

  if (isLoading) {
    return (
      <div className="p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
        <span>Loading today&apos;s drop...</span>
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
        <span>{error || "Could not load today's drop."}</span>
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

  return (
    <div data-testid="vibecheck-squad-view" className="space-y-4">
      <ProfileStatsBar
        profile={profile}
        coinsOverride={drop.my_coins}
        streakOverride={drop.my_current_streak}
        longestStreakOverride={drop.my_longest_streak}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
        onSimulateNewDay={simulateNewDay}
        isSimulatingDay={isSimulatingDay}
      />

      {/* Minimal Squad Code & Share Strip */}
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
          <span className="text-xs text-emerald-700 font-medium tabular-nums">
            🔥 {drop.group_streak}d
          </span>
        </div>

        <a
          href={buildWhatsAppShareUrl(
            drop.group_name,
            drop.invite_code,
            drop.invite_token
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
        >
          <span>Share on WhatsApp</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Uniform Pill Tab Switcher */}
      <div className="inline-flex p-1 rounded-full bg-slate-100 self-start">
        <button
          type="button"
          onClick={() => setActiveTab("drop")}
          data-testid="tab-daily-drop"
          className={`py-1.5 px-4 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "drop"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Today
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("results")}
          data-testid="tab-curiosity-results"
          className={`py-1.5 px-4 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "results"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Results
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("leaderboard")}
          data-testid="tab-squad-leaderboard"
          className={`py-1.5 px-4 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "leaderboard"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Squad
        </button>
      </div>

      {activeTab === "drop" && (
        <DailyDropFlow
          drop={drop}
          isVoting={isVoting}
          actionError={actionError}
          lastCompletionReward={lastCompletionReward}
          onSubmitVote={submitVote}
          onViewResults={() => setActiveTab("results")}
        />
      )}

      {activeTab === "results" && (
        <CuriosityResultsView
          drop={drop}
          isRevealing={isRevealing}
          actionError={actionError}
          lastRevealedVoter={lastRevealedVoter}
          onRevealVoter={revealVoter}
        />
      )}

      {activeTab === "leaderboard" && (
        <SquadLeaderboardTab
          leaderboard={leaderboard}
          isNudgingUserId={isNudgingUserId}
          onNudgeMember={nudgeMember}
        />
      )}
    </div>
  );
}
