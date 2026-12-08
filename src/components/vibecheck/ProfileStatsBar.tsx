"use client";

import React, { useState } from "react";
import type { Profile } from "@/lib/hooks/useProfile";
import { AVATAR_METAS, ProfileSetupModal } from "@/components/ProfileSetupModal";
import { AvatarPickerModal } from "@/components/AvatarPickerModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface ProfileStatsBarProps {
  profile: Profile | null;
  coinsOverride?: number;
  totalPointsOverride?: number;
  dailyBonusToast?: string | null;
  onDismissDailyBonusToast?: () => void;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile?: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateAvatar?: (avatarEmoji: string, avatarColor: string) => Promise<Profile | null>;
}

export function ProfileStatsBar({
  profile,
  coinsOverride,
  totalPointsOverride,
  dailyBonusToast,
  onDismissDailyBonusToast,
  initializeGuest,
  updateProfile,
  updateAvatar,
}: ProfileStatsBarProps) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);

  if (!profile) return null;

  const meta = AVATAR_METAS[profile.avatar_key as AvatarPreset] || AVATAR_METAS.avatar_1;
  const coins = coinsOverride ?? profile.coins ?? 100;
  const totalPoints = totalPointsOverride ?? profile.total_points ?? 0;
  const displayGlyph = profile.avatar_emoji || meta.glyph;
  const ringColor = profile.avatar_color || undefined;

  return (
    <>
      <div
        data-testid="vibecheck-profile-bar"
        className="w-full py-2.5 px-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold tracking-tight bg-gradient-to-r from-emerald-600 to-violet-600 bg-clip-text text-transparent">
            VibeCheck
          </span>
          <span className="text-xs text-slate-500 truncate hidden sm:inline">
            • {profile.display_name}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            data-testid="points-balance-pill"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold tabular-nums"
            title="Lifetime VibeCheck Points"
          >
            <span aria-hidden="true">⭐</span>
            <span>{totalPoints}</span>
          </div>

          <div
            data-testid="coin-balance-pill"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-50 border border-violet-200 text-violet-700 text-xs font-semibold tabular-nums"
            title="VibeCheck Coins"
          >
            <span aria-hidden="true">🪙</span>
            <span>{coins}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (updateAvatar) {
                setIsAvatarModalOpen(true);
              } else {
                setIsProfileModalOpen(true);
              }
            }}
            data-testid="profile-settings-button"
            aria-label={updateAvatar ? "Change avatar" : "Edit profile"}
            className="w-8 h-8 rounded-full bg-slate-100 border-2 border-slate-200 flex items-center justify-center text-sm font-semibold text-slate-800 hover:bg-slate-200 active:scale-95 transition-all cursor-pointer"
            style={
              ringColor
                ? { borderColor: ringColor, backgroundColor: `${ringColor}20` }
                : undefined
            }
            title={profile.display_name}
          >
            {displayGlyph}
          </button>
        </div>
      </div>

      {dailyBonusToast && (
        <div
          data-testid="daily-login-bonus-toast"
          role="status"
          className="w-full px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2 animate-in fade-in duration-200"
        >
          <span>{dailyBonusToast}</span>
          {onDismissDailyBonusToast && (
            <button
              type="button"
              onClick={onDismissDailyBonusToast}
              className="text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"
              aria-label="Dismiss daily bonus"
            >
              ×
            </button>
          )}
        </div>
      )}

      <ProfileSetupModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
        initialDisplayName={profile.display_name}
        initialAvatarKey={
          profile.avatar_key in AVATAR_METAS
            ? (profile.avatar_key as AvatarPreset)
            : "avatar_1"
        }
        isEditing
      />

      {updateAvatar && (
        <AvatarPickerModal
          isOpen={isAvatarModalOpen}
          onClose={() => setIsAvatarModalOpen(false)}
          initialEmoji={profile.avatar_emoji || "🦊"}
          initialColor={profile.avatar_color || "#10B981"}
          onSave={async (emoji, color) => {
            await updateAvatar(emoji, color);
          }}
        />
      )}
    </>
  );
}
