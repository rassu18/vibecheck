"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import {
  Users,
  ArrowRight,
  Check,
  AlertCircle,
  Loader2,
  Sparkles,
  KeyRound,
  Edit3,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { validateInviteCodeOrToken, type AvatarPreset } from "@/lib/validation/group";
import { useProfile } from "@/lib/hooks/useProfile";
import {
  ProfileSetupModal,
  AVATAR_METAS,
} from "@/components/ProfileSetupModal";
import type {
  PreviewGroupInviteResult,
  JoinGroupViaInviteResult,
} from "@/lib/supabase/types";

export interface JoinGroupFlowProps {
  initialToken?: string;
}

export function JoinGroupFlow({ initialToken = "" }: JoinGroupFlowProps) {
  const { profile, initializeGuest, updateProfile } = useProfile();
  const [supabase] = useState(() => createClient());

  const [token, setToken] = useState(initialToken);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  const [previewData, setPreviewData] = useState<
    (PreviewGroupInviteResult & { is_valid: true }) | null
  >(null);
  const [joinResult, setJoinResult] = useState<JoinGroupViaInviteResult | null>(
    null
  );

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const isPreviewingRef = useRef(false);
  const isJoiningRef = useRef(false);

  const handleTokenChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setToken(e.target.value);
    if (validationError) setValidationError(null);
    if (previewError) setPreviewError(null);
    if (joinError) setJoinError(null);
  };

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent duplicate preview submissions
    if (isPreviewing || isPreviewingRef.current) return;

    // Validate 5-char squad code or 8-64 char invite token
    const valResult = validateInviteCodeOrToken(token);
    if (!valResult.isValid || !valResult.value) {
      setValidationError(
        valResult.error || "Please enter a valid 5-character squad code or invite token."
      );
      inputRef.current?.focus();
      return;
    }

    setValidationError(null);
    setPreviewError(null);
    setJoinError(null);
    setPreviewData(null);
    setJoinResult(null);

    setIsPreviewing(true);
    isPreviewingRef.current = true;

    try {
      // Call preview_group_invite RPC (safe for both anon and authenticated)
      const { data, error } = await supabase.rpc("preview_group_invite", {
        p_invite_token: valResult.value,
      });

      if (error) {
        setPreviewError(
          "Unable to preview invite. Please check your connection and try again."
        );
        return;
      }

      const legacyData = data as unknown as {
        is_valid?: boolean;
        valid?: boolean;
        message?: string;
        error?: string;
      } | null;
      const isValidInvite = Boolean(legacyData && (legacyData.is_valid || legacyData.valid));

      if (!data || !isValidInvite) {
        const msg =
          legacyData?.message ||
          legacyData?.error ||
          "Invite link is invalid, expired, or disabled.";
        setPreviewError(msg);
        return;
      }

      setPreviewData({
        ...(data as unknown as PreviewGroupInviteResult & { is_valid: true }),
        is_valid: true,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while checking invite.";
      setPreviewError(msg);
    } finally {
      setIsPreviewing(false);
      isPreviewingRef.current = false;
    }
  };

  const executeJoin = async () => {
    if (isJoining || isJoiningRef.current) return;

    const valResult = validateInviteCodeOrToken(token);
    if (!valResult.isValid || !valResult.value) {
      setJoinError("Invalid invite code or token. Please re-check and try again.");
      return;
    }

    setJoinError(null);
    setIsJoining(true);
    isJoiningRef.current = true;

    try {
      // Call join_group_via_invite with exact SQL contract
      const { data, error } = await supabase.rpc("join_group_via_invite", {
        p_invite_token: valResult.value,
      });

      if (error) {
        setJoinError(error.message || "Failed to join group. Please try again.");
        return;
      }

      if (data && typeof data.group_id === "string") {
        setJoinResult(data);
      } else {
        setJoinError("Received unexpected response from server.");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while joining.";
      setJoinError(msg);
    } finally {
      setIsJoining(false);
      isJoiningRef.current = false;
    }
  };

  const handleJoinClick = () => {
    // Unauthenticated users must complete onboarding first
    if (!profile) {
      setIsEditingProfile(false);
      setIsProfileModalOpen(true);
      return;
    }
    executeJoin();
  };

  const handleProfileSuccess = () => {
    // If onboarding was triggered to join, proceed with join now that user has profile
    if (!isEditingProfile) {
      executeJoin();
    }
  };

  const handleResetPreview = async () => {
    if (joinResult && profile) {
      try {
        await supabase
          .from("group_members")
          .delete()
          .eq("group_id", joinResult.group_id)
          .eq("user_id", profile.id);
      } catch {
        // best effort cleanup
      }
    }
    setPreviewData(null);
    setJoinResult(null);
    setPreviewError(null);
    setJoinError(null);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const activeAvatarMeta = profile
    ? AVATAR_METAS[(profile.avatar_key as AvatarPreset)] || AVATAR_METAS.avatar_1
    : null;

  return (
    <div className="w-full max-w-md mx-auto min-w-0">
      {/* Player Identity Badge (When Authenticated) */}
      {profile && activeAvatarMeta && (
        <div
          data-testid="player-badge"
          className="flex items-center justify-between w-full mb-4 px-3.5 py-2 rounded-xl bg-[#141726] border border-[#272D45] text-xs shadow-md animate-in fade-in duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-full bg-gradient-to-tr ${activeAvatarMeta.gradient} flex items-center justify-center text-xs font-bold text-white shadow-inner shrink-0`}
              aria-hidden="true"
            >
              {activeAvatarMeta.glyph}
            </div>
            <span className="text-slate-600 truncate">
              Joining as{" "}
              <strong className="text-slate-900 font-semibold">
                {profile.display_name}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsEditingProfile(true);
              setIsProfileModalOpen(true);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 px-2 py-1 rounded-lg hover:bg-blue-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer shrink-0"
            aria-label="Edit profile"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        </div>
      )}

      {/* Main Flow Container */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-sm text-left min-w-0">
        {/* Step 1: Token Input Form (When Not Previewed & Not Joined) */}
        {!previewData && !joinResult && (
          <div>
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3.5 mb-4">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                  Join a Game Room
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter the invite token or 5-char code shared by your room creator.
                </p>
              </div>
            </div>

            {/* Preview Error Alert */}
            {previewError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in duration-150"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-rose-900">Cannot join room</p>
                  <p className="mt-0.5 leading-relaxed text-rose-700">
                    {previewError}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handlePreview} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="invite-token-input"
                    className="text-xs font-semibold text-slate-700 block"
                  >
                    Invite Token
                  </label>
                  <span className="text-[11px] text-slate-400 font-mono">
                    5-char code or 8–64 chars
                  </span>
                </div>
                <input
                  ref={inputRef}
                  id="invite-token-input"
                  type="text"
                  value={token}
                  onChange={handleTokenChange}
                  disabled={isPreviewing}
                  maxLength={64}
                  placeholder="e.g. abcd1234efgh or K7M9P"
                  autoComplete="off"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border ${
                    validationError ? "border-rose-500" : "border-slate-200"
                  } font-mono text-slate-900 placeholder-slate-400 text-sm tracking-wide focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all disabled:opacity-50`}
                />
                {validationError && (
                  <p className="mt-1.5 text-xs text-rose-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{validationError}</span>
                  </p>
                )}
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={isPreviewing}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 transition-all duration-200 shadow-xs active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isPreviewing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Checking Invite...</span>
                    </>
                  ) : (
                    <>
                      <span>Preview Room</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <Link
                  href="/"
                  className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors text-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-400 rounded-lg"
                >
                  Back to Home
                </Link>
              </div>
            </form>
          </div>
        )}

        {/* Step 2: Previewed Group Confirmation (When Previewed & Not Joined) */}
        {previewData && !joinResult && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                    Room Found!
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Confirm you want to join this group lobby.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Active</span>
              </span>
            </div>

            {/* Group Preview Card */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Group Room
                </span>
                <p
                  data-testid="preview-group-name"
                  className="text-lg font-extrabold text-slate-900 tracking-tight mt-0.5"
                >
                  {previewData.group_name}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500 pt-1 border-t border-slate-200/60">
                <Users className="w-3.5 h-3.5 text-blue-600" />
                <span data-testid="preview-member-count">
                  {previewData.member_count}{" "}
                  {previewData.member_count === 1 ? "player" : "players"} currently
                  in lobby
                </span>
              </div>
            </div>

            {/* Join Error Alert */}
            {joinError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in duration-150"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-rose-900">Failed to join</p>
                  <p className="mt-0.5 leading-relaxed text-rose-700">{joinError}</p>
                </div>
              </div>
            )}

            {/* Explicit Confirmation Action */}
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleJoinClick}
                disabled={isJoining}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 transition-all duration-200 shadow-xs active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {isJoining ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Joining Room...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{profile ? "Confirm & Join Room" : "Set Up Profile & Join"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetPreview}
                disabled={isJoining}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-400 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Enter a different token
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Success View (After Successful Join or Already Member) */}
        {joinResult && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                <Check className="w-4 h-4 stroke-[3]" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                  {joinResult.already_member
                    ? "You're Already a Member!"
                    : "You're in the Room!"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {joinResult.already_member
                    ? "You are already registered in this group lobby."
                    : "Successfully joined the group lobby."}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Room</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 capitalize">
                  {joinResult.role}
                </span>
              </div>
              <p
                data-testid="joined-group-name"
                className="text-lg font-extrabold text-slate-900 tracking-tight"
              >
                {joinResult.group_name}
              </p>
              <p className="text-xs text-slate-500 pt-1 leading-relaxed">
                Ready to play! Enter the room lobby to vote on today&apos;s drop.
              </p>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <Link
                href={`/room?id=${encodeURIComponent(joinResult.group_id)}`}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm text-white bg-emerald-600 hover:bg-emerald-700 transition-all duration-200 shadow-xs flex items-center justify-center gap-2"
              >
                <span>Enter Room Lobby</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <div className="flex items-center justify-between text-xs px-1 pt-1">
                <Link
                  href="/"
                  onClick={async () => {
                    if (joinResult && profile) {
                      try {
                        await supabase
                          .from("group_members")
                          .delete()
                          .eq("group_id", joinResult.group_id)
                          .eq("user_id", profile.id);
                      } catch {
                        // best effort cleanup
                      }
                    }
                  }}
                  className="text-slate-500 hover:text-slate-900 transition-colors"
                >
                  Return to Home
                </Link>

                <button
                  type="button"
                  onClick={handleResetPreview}
                  className="text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  Join another group
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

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
    </div>
  );
}
