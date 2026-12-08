"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  Crown,
  RefreshCw,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  ShieldAlert,
  Archive,
  Loader2,
  LogOut,
} from "lucide-react";
import { useProfile } from "@/lib/hooks/useProfile";
import { useRoomLobby } from "@/lib/hooks/useRoomLobby";
import { VibeCheckSquadView } from "@/components/vibecheck/VibeCheckSquadView";
import {
  ProfileSetupModal,
  AVATAR_METAS,
} from "@/components/ProfileSetupModal";
import { AvatarPickerModal } from "@/components/AvatarPickerModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface RoomLobbyViewProps {
  groupId: string;
}

export function RoomLobbyView({ groupId }: RoomLobbyViewProps) {
  const router = useRouter();
  const { user, profile, isLoading: isAuthLoading, initializeGuest, updateProfile, updateAvatar } = useProfile();
  const {
    status,
    realtimeStatus,
    group,
    members,
    isCreator,
    isLoading,
    isRefreshing,
    error,
    refreshLobby,
    leaveRoom,
    isLeaving,
    leaveError,
  } = useRoomLobby(groupId, user, isAuthLoading);

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [activeGameStatus, setActiveGameStatus] = useState<"lobby" | "playing" | "results">("lobby");

  const handleLeaveAndNavigate = async (destination: string) => {
    if (isLeaving) return;
    if (isCreator) {
      router.push(destination);
      return;
    }
    const result = await leaveRoom();
    if (result.success) {
      router.push(destination);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto min-w-0">
      {/* 1. State: Invalid Squad ID Format */}
      {status === "invalid_uuid" && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Invalid Room Link</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                The room identifier in the URL is not a valid room format. Please check the link and try again.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
      )}

      {/* 2. State: Unauthenticated Visitor */}
      {status === "unauthenticated" && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Player Profile Required</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                You must set up your nickname and avatar to view and join this room lobby.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 transition-all cursor-pointer shadow-xs"
            >
              <Sparkles className="w-4 h-4" />
              <span>Set Up Player Profile</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 border border-slate-200 transition-colors text-center"
            >
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      )}

      {/* 3. State: Not a Member */}
      {status === "not_a_member" && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Private Game Room</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                You are not currently a member of this room. If you have a 5-character invite code, enter it to join your friends.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/join"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 transition-all cursor-pointer shadow-xs text-center"
            >
              <span>Join with Invite Code</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 border border-slate-200 transition-colors text-center"
            >
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      )}

      {/* 4. State: Inactive/Closed Room */}
      {status === "inactive" && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Room Closed</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                This game room {group ? `("${group.name}")` : ""} is no longer active.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>
      )}

      {/* 5. State: Recoverable Error */}
      {status === "error" && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Connection Issue</h2>
              <p className="text-xs text-rose-600 mt-1 leading-relaxed">
                {error || "Failed to load lobby details. Please check your connection."}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => void refreshLobby()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-all cursor-pointer shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 border border-slate-200 transition-colors"
            >
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      )}

      {/* 6. State: Loading Skeleton */}
      {isLoading && (
        <div
          data-testid="entering-room-skeleton"
          className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 animate-pulse">
            <div className="space-y-2">
              <div className="h-4 w-24 bg-emerald-100 rounded-full" />
              <div className="h-6 w-48 bg-slate-200/80 rounded-lg" />
            </div>
            <div className="h-7 w-20 bg-slate-100 rounded-full" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-14 bg-slate-50 rounded-xl border border-slate-200/80 px-3 flex items-center gap-2.5"
              >
                <div className="w-8 h-8 rounded-full bg-slate-200/80 shrink-0" />
                <div className="h-4 w-24 bg-slate-200/80 rounded" />
              </div>
            ))}
          </div>
          <p className="text-center text-xs font-semibold text-slate-500 pt-2 flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            <span>Entering room...</span>
          </p>
        </div>
      )}

      {/* 7. State: Active Unified Room View */}
      {status === "active" && group && (
        <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-200">
          {/* Room Header & Roster Card (collapsed during active gameplay to keep voting cards above the fold) */}
          {activeGameStatus !== "playing" && (
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Active Room</span>
                  </span>
                  {realtimeStatus === "degraded" && (
                    <span
                      data-testid="realtime-status-degraded"
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      <span>Live sync paused</span>
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-slate-500">
                    {members.length} {members.length === 1 ? "player" : "players"}
                  </span>
                </div>
                <h1
                  data-testid="room-name"
                  className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate"
                >
                  {group.name}
                </h1>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                {!isCreator && (
                  <button
                    type="button"
                    onClick={() => handleLeaveAndNavigate("/")}
                    disabled={isLeaving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    aria-label="Leave room"
                  >
                    {isLeaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5" />
                    )}
                    <span>{isLeaving ? "Leaving..." : "Leave Room"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void refreshLobby()}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  aria-label="Refresh lobby"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-blue-600" : ""}`} />
                  <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
                </button>
              </div>
            </div>

            {/* Compact Participant Roster */}
            <div data-testid="participant-roster" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {members.map((member) => {
                const avatarMeta =
                  AVATAR_METAS[member.avatar_key as AvatarPreset] || AVATAR_METAS.avatar_1;

                return (
                  <div
                    key={member.id}
                    data-testid={`member-card-${member.user_id}`}
                    className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                      member.is_current_user
                        ? "bg-emerald-50/70 border-emerald-200"
                        : "bg-slate-50 border-slate-200/70"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {member.is_current_user && updateAvatar ? (
                        <button
                          type="button"
                          onClick={() => setIsAvatarModalOpen(true)}
                          data-testid="lobby-change-avatar-button"
                          aria-label="Change your avatar"
                          className={`w-8 h-8 rounded-full bg-gradient-to-tr ${avatarMeta.gradient} flex items-center justify-center text-xs font-bold text-white shadow-inner shrink-0 cursor-pointer hover:scale-105 transition-transform border-2`}
                          style={
                            profile?.avatar_color
                              ? {
                                  borderColor: profile.avatar_color,
                                  backgroundColor: `${profile.avatar_color}20`,
                                  backgroundImage: "none",
                                }
                              : { borderColor: "transparent" }
                          }
                          title="Tap to change avatar"
                        >
                          {profile?.avatar_emoji || avatarMeta.glyph}
                        </button>
                      ) : (
                        <div
                          className={`w-8 h-8 rounded-full bg-gradient-to-tr ${avatarMeta.gradient} flex items-center justify-center text-xs font-bold text-white shadow-inner shrink-0`}
                          aria-hidden="true"
                        >
                          {avatarMeta.glyph}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {member.display_name}
                          </span>
                          {member.is_current_user && (
                            <span
                              data-testid="you-badge"
                              className="text-[10px] font-semibold text-emerald-700"
                            >
                              (You)
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 block">
                          {member.role === "creator" ? "Host" : "Member"}
                        </span>
                      </div>
                    </div>

                    {member.role === "creator" && (
                      <span
                        data-testid="creator-badge"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0"
                      >
                        <Crown className="w-2.5 h-2.5 text-amber-500" />
                        <span>Host</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          )}

          {/* Unified 5-Question Room Polls Experience */}
          <VibeCheckSquadView
            groupId={groupId}
            user={user}
            profile={profile}
            isAuthLoading={isAuthLoading}
            initializeGuest={initializeGuest}
            updateProfile={updateProfile}
            updateAvatar={updateAvatar}
            onGameStatusChange={setActiveGameStatus}
          />

          {/* Actionable Leave Error Banner */}
          {leaveError && (
            <div
              role="alert"
              data-testid="leave-room-error"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5 animate-in fade-in duration-150"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-rose-800">Could not leave room</p>
                <p className="mt-0.5 text-rose-700 leading-relaxed">{leaveError}</p>
              </div>
            </div>
          )}

          {/* Navigation Actions */}
          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => handleLeaveAndNavigate("/")}
              disabled={isLeaving}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 transition-colors py-1.5 px-2.5 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {isLeaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowLeft className="w-3.5 h-3.5" />
              )}
              <span>{isCreator ? "Back to Home" : "Leave & Back to Home"}</span>
            </button>

            <button
              type="button"
              onClick={() => handleLeaveAndNavigate("/join")}
              disabled={isLeaving}
              className="text-slate-600 hover:text-slate-900 transition-colors py-1.5 px-2.5 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              Join another room
            </button>
          </div>
        </div>
      )}

      {/* Guest Profile Onboarding Modal for Unauthenticated Access */}
      <ProfileSetupModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        initializeGuest={initializeGuest}
        updateProfile={updateProfile}
      />

      {updateAvatar && (
        <AvatarPickerModal
          isOpen={isAvatarModalOpen}
          onClose={() => setIsAvatarModalOpen(false)}
          initialEmoji={profile?.avatar_emoji || "🦊"}
          initialColor={profile?.avatar_color || "#10B981"}
          onSave={async (emoji, color) => {
            await updateAvatar(emoji, color);
          }}
        />
      )}
    </div>
  );
}
