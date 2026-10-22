"use client";

import React, { useState } from "react";
import { Sparkles, ArrowRight, Info, Edit3 } from "lucide-react";
import { useProfile } from "@/lib/hooks/useProfile";
import {
  ProfileSetupModal,
  AVATAR_METAS,
} from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export function CreateGroupButton() {
  const { profile, initializeGuest, updateProfile } = useProfile();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showPreviewNotice, setShowPreviewNotice] = useState(false);

  const handleMainButtonClick = () => {
    if (!profile) {
      setIsEditing(false);
      setIsModalOpen(true);
    } else {
      setShowPreviewNotice(true);
    }
  };

  const handleEditProfile = () => {
    setIsEditing(true);
    setIsModalOpen(true);
  };

  const activeAvatarMeta = profile
    ? AVATAR_METAS[(profile.avatar_key as AvatarPreset)] || AVATAR_METAS.avatar_1
    : null;

  return (
    <div className="w-full flex flex-col items-center gap-3 min-w-0">
      {/* Authenticated Player Status Badge */}
      {profile && activeAvatarMeta && (
        <div
          data-testid="player-badge"
          className="flex items-center justify-between w-full max-w-sm px-3.5 py-2 rounded-xl bg-[#141726] border border-[#272D45] text-xs shadow-md animate-in fade-in duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-full bg-gradient-to-tr ${activeAvatarMeta.gradient} flex items-center justify-center text-xs font-bold text-white shadow-inner shrink-0`}
              aria-hidden="true"
            >
              {activeAvatarMeta.glyph}
            </div>
            <span className="text-zinc-300 truncate">
              Playing as{" "}
              <strong className="text-white font-semibold">
                {profile.display_name}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={handleEditProfile}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5376] hover:text-[#ff7492] px-2 py-1 rounded-lg hover:bg-[#1E2337] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] cursor-pointer shrink-0"
            aria-label="Edit profile"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        </div>
      )}

      {/* Main Action Button */}
      <button
        type="button"
        onClick={handleMainButtonClick}
        className="group relative w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 sm:gap-3 px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl font-semibold text-base sm:text-lg text-white bg-gradient-to-r from-[#6366F1] to-[#FF5376] hover:from-[#4F46E5] hover:to-[#E84063] transition-all duration-200 shadow-lg shadow-indigo-950/40 hover:shadow-indigo-800/50 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5376] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0F17] cursor-pointer"
        aria-label="Create a group (Preview mode)"
      >
        <Sparkles className="w-5 h-5 text-white/90 group-hover:rotate-12 transition-transform duration-200 shrink-0" />
        <span>Create a Group</span>
        <ArrowRight className="w-5 h-5 text-white/80 group-hover:translate-x-1 transition-transform duration-200 shrink-0" />
      </button>

      {/* Preview Mode Indicator */}
      <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-400 font-medium text-center flex-wrap">
        <span className="inline-block w-2 h-2 rounded-full bg-[#10B981] animate-pulse shrink-0" />
        <span>Preview Mode • Group creation activates in Milestone 2</span>
      </div>

      {/* Milestone Preview Notice */}
      {showPreviewNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 w-full max-w-md p-3.5 sm:p-4 rounded-xl bg-[#161928] border border-[#272D45] text-left shadow-xl animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[#FF5376] shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-zinc-100">
                Milestone 1 Foundation Verified
              </p>
              <p className="text-zinc-400 mt-1 text-xs leading-relaxed">
                You are viewing the verified Milestone 1 foundation. The group
                creation wizard, shareable invite links, and guest lobby are
                scheduled for Milestone 2.
              </p>
              <button
                type="button"
                onClick={() => setShowPreviewNotice(false)}
                className="mt-3 text-xs font-semibold text-[#FF5376] hover:text-[#ff7492] underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5376] rounded cursor-pointer"
              >
                Dismiss notice
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Profile Onboarding & Edit Modal */}
      <ProfileSetupModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
        initialDisplayName={isEditing && profile ? profile.display_name : ""}
        initialAvatarKey={
          isEditing && profile && profile.avatar_key in AVATAR_METAS
            ? (profile.avatar_key as AvatarPreset)
            : "avatar_1"
        }
        isEditing={isEditing}
      />
    </div>
  );
}
