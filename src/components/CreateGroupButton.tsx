"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles, ArrowRight, Edit3 } from "lucide-react";
import { useProfile } from "@/lib/hooks/useProfile";
import {
  ProfileSetupModal,
  AVATAR_METAS,
} from "@/components/ProfileSetupModal";
import { CreateGroupModal } from "@/components/CreateGroupModal";
import type { AvatarPreset } from "@/lib/validation/group";
import type { CreateGroupSecureResult } from "@/lib/supabase/types";

export function CreateGroupButton() {
  const { profile, initializeGuest, updateProfile } = useProfile();
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isCreateGroupModalOpen, setIsCreateGroupModalOpen] = useState(false);
  const [lastCreatedGroup, setLastCreatedGroup] = useState<CreateGroupSecureResult | null>(null);

  const handleMainButtonClick = () => {
    if (!profile) {
      setIsEditingProfile(false);
      setIsProfileModalOpen(true);
    } else {
      setIsCreateGroupModalOpen(true);
    }
  };

  const handleEditProfile = () => {
    setIsEditingProfile(true);
    setIsProfileModalOpen(true);
  };

  const handleProfileSuccess = () => {
    // If completing onboarding from unauthenticated state, seamlessly open create group
    if (!isEditingProfile) {
      setIsCreateGroupModalOpen(true);
    }
  };

  const handleGroupSuccess = (group: CreateGroupSecureResult) => {
    setLastCreatedGroup(group);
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

      {/* Active Room Lobby Badge (When Group Created) */}
      {lastCreatedGroup && (
        <div
          data-testid="last-created-group-badge"
          className="flex items-center justify-between w-full max-w-sm px-3.5 py-2.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs shadow-md animate-in fade-in duration-200"
        >
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#10B981] block">
              Active Room Lobby
            </span>
            <span className="text-white font-semibold truncate block">
              {lastCreatedGroup.name}
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsCreateGroupModalOpen(true)}
              className="text-[11px] font-semibold text-zinc-400 hover:text-white cursor-pointer"
            >
              Token
            </button>
            <Link
              href={`/room/${lastCreatedGroup.group_id}`}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#10B981] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#10B981] rounded"
            >
              <span>Enter Lobby →</span>
            </Link>
          </div>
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

      {/* Preview Mode / Status Indicator */}
      <div className="flex items-center justify-center gap-1.5 text-xs text-zinc-400 font-medium text-center flex-wrap">
        <span className="inline-block w-2 h-2 rounded-full bg-[#10B981] animate-pulse shrink-0" />
        <span>Preview Mode • Group creation activates in Milestone 2</span>
      </div>

      {/* Direct Link to Join Group Flow */}
      <Link
        href="/join"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition-colors py-1.5 px-3 rounded-lg hover:bg-[#1E2337] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF5376] cursor-pointer"
      >
        <span>Have an invite token?</span>
        <span className="text-[#FF5376] underline underline-offset-2 hover:text-[#ff7492]">
          Join a Group →
        </span>
      </Link>

      {/* Guest Profile Onboarding & Edit Modal */}
      <ProfileSetupModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        onSuccess={handleProfileSuccess}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
        initialDisplayName={isEditingProfile && profile ? profile.display_name : ""}
        initialAvatarKey={
          isEditingProfile && profile && profile.avatar_key in AVATAR_METAS
            ? (profile.avatar_key as AvatarPreset)
            : "avatar_1"
        }
        isEditing={isEditingProfile}
      />

      {/* Secure Group Creation Modal */}
      <CreateGroupModal
        isOpen={isCreateGroupModalOpen}
        onClose={() => setIsCreateGroupModalOpen(false)}
        onSuccess={handleGroupSuccess}
      />
    </div>
  );
}
