"use client";

import React, { useState } from "react";
import { Loader2, X } from "lucide-react";
import type { Profile } from "@/lib/hooks/useProfile";
import { AVATAR_METAS, ProfileSetupModal } from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface ProfileStatsBarProps {
  profile: Profile | null;
  coinsOverride?: number;
  streakOverride?: number;
  longestStreakOverride?: number;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile?: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  onSimulateNewDay?: () => Promise<{ success: boolean; error?: string }>;
  isSimulatingDay?: boolean;
}

export function ProfileStatsBar({
  profile,
  coinsOverride,
  streakOverride,
  longestStreakOverride,
  initializeGuest,
  updateProfile,
  onSimulateNewDay,
  isSimulatingDay = false,
}: ProfileStatsBarProps) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [simMessage, setSimMessage] = useState<string | null>(null);

  if (!profile) return null;

  const meta = AVATAR_METAS[profile.avatar_key as AvatarPreset] || AVATAR_METAS.avatar_1;
  const coins = coinsOverride ?? profile.coins ?? 100;
  const streak = streakOverride ?? profile.current_streak ?? 1;
  const longestStreak = longestStreakOverride ?? profile.longest_streak ?? 1;

  const handleSimulate = async () => {
    if (!onSimulateNewDay || isSimulatingDay) return;
    setSimMessage(null);
    const res = await onSimulateNewDay();
    if (res.success) {
      setSimMessage("New day simulated! Fresh drop is live.");
    } else if (res.error) {
      setSimMessage(res.error);
    }
  };

  return (
    <>
      <div
        data-testid="vibecheck-profile-bar"
        className="w-full py-2.5 px-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between gap-3"
      >
        {/* Minimal Wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold tracking-tight text-slate-900">
            VibeCheck
          </span>
          <span className="text-xs text-slate-500 truncate hidden sm:inline">
            • {profile.display_name}
          </span>
        </div>

        {/* Crisp Pills & Circular Avatar */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            data-testid="streak-pill"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold tabular-nums"
            title={`Current Streak: ${streak} days (Best: ${longestStreak})`}
          >
            <span aria-hidden="true">🔥</span>
            <span>{streak}d</span>
          </div>

          <div
            data-testid="coin-balance-pill"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold tabular-nums"
            title="VibeCheck Coins"
          >
            <span aria-hidden="true">🪙</span>
            <span>{coins}</span>
          </div>

          <button
            type="button"
            onClick={() => (onSimulateNewDay ? setIsSettingsOpen(true) : setIsProfileModalOpen(true))}
            data-testid="profile-settings-button"
            aria-label="Profile & Settings"
            className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-sm font-semibold text-slate-800 hover:bg-slate-200 active:scale-95 transition-all cursor-pointer"
            title={profile.display_name}
          >
            {meta.glyph}
          </button>
        </div>
      </div>

      <ProfileSetupModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initialDisplayName={profile.display_name}
        initialAvatarKey={profile.avatar_key as AvatarPreset}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
      />

      {/* Bottom-Sheet Style Profile & Settings Modal */}
      {isSettingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="profile-settings-modal"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSettingsOpen(false);
          }}
        >
          <div className="w-full sm:max-w-sm p-5 pb-7 sm:pb-5 rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-xl space-y-4">
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-base">
                  {meta.glyph}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {profile.display_name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setIsProfileModalOpen(true);
                    }}
                    className="text-xs text-blue-600 hover:text-blue-700 font-medium transition-colors cursor-pointer"
                  >
                    Edit profile
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Coins</span>
                <span className="font-semibold text-slate-900 tabular-nums">🪙 {coins}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Daily Streak</span>
                <span className="font-semibold text-slate-900 tabular-nums">🔥 {streak} days</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Best Streak</span>
                <span className="font-semibold text-slate-900 tabular-nums">{longestStreak} days</span>
              </div>
            </div>

            {onSimulateNewDay && (
              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <span className="text-xs font-semibold text-slate-900 block">
                  Test Mode
                </span>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Shift today&apos;s drop back 1 day to test a fresh 3-question drop and streak increment.
                </p>
                <button
                  type="button"
                  onClick={handleSimulate}
                  disabled={isSimulatingDay}
                  data-testid="simulate-new-day-button"
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSimulatingDay ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Simulating...</span>
                    </>
                  ) : (
                    <span>Simulate New Day / Test Drop</span>
                  )}
                </button>
                {simMessage && (
                  <p className="text-[11px] text-emerald-700 font-medium text-center">
                    {simMessage}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
