"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  Crown,
  RefreshCw,
  Copy,
  Check,
  AlertCircle,
  RotateCw,
  Sparkles,
  ArrowLeft,
  ShieldAlert,
  Archive,
  Loader2,
  LogOut,
  Trophy,
  AlertTriangle,
} from "lucide-react";
import { useProfile } from "@/lib/hooks/useProfile";
import { useRoomLobby } from "@/lib/hooks/useRoomLobby";
import { useGameRound } from "@/lib/hooks/useGameRound";
import { StartGameCard } from "@/components/game/StartGameCard";
import { DilemmaQuestionCard } from "@/components/game/DilemmaQuestionCard";
import { VoteProgressBar } from "@/components/game/VoteProgressBar";
import { PlayerVotingGrid } from "@/components/game/PlayerVotingGrid";
import { RoundResultsCard } from "@/components/game/RoundResultsCard";
import { FinalResultsCard } from "@/components/game/FinalResultsCard";
import { VibeCheckSquadView } from "@/components/vibecheck/VibeCheckSquadView";
import {
  ProfileSetupModal,
  AVATAR_METAS,
} from "@/components/ProfileSetupModal";
import type { AvatarPreset } from "@/lib/validation/group";

export interface RoomLobbyViewProps {
  groupId: string;
}

export function RoomLobbyView({ groupId }: RoomLobbyViewProps) {
  const router = useRouter();
  const { user, profile, isLoading: isAuthLoading, initializeGuest, updateProfile } = useProfile();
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
    rotateToken,
    isRotatingToken,
    rotateError,
    leaveRoom,
    isLeaving,
    leaveError,
  } = useRoomLobby(groupId, user, isAuthLoading);

  const {
    hasActiveGame,
    round,
    roundStatus,
    question,
    participants: gameParticipants,
    myVoteTargetId,
    hasVoted,
    results,
    winners,
    voteCount,
    totalEligibleVoters,
    isVotingComplete,
    unvotedCount,
    finalResults,
    isGameOver,
    isRefreshing: isGameRefreshing,
    isStartingRound,
    isSubmittingVote,
    isRevealingResults,
    isEndingGame,
    actionError: gameActionError,
    refreshGameState,
    startRound,
    submitVote,
    revealResults,
    endGame,
    clearActionError,
  } = useGameRound(groupId, user, isAuthLoading, {
    enabled: status === "active",
  });

  const isAnyRefreshing = isRefreshing || isGameRefreshing;

  const handleRefreshAll = async () => {
    await Promise.all([refreshLobby(), refreshGameState()]);
  };

  const [copySuccess, setCopySuccess] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isEndGameModalOpen, setIsEndGameModalOpen] = useState(false);
  const isDailyParam = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("mode") === "daily",
    () => false
  );
  const [manualPlayMode, setManualPlayMode] = useState<"classic" | "daily" | null>(null);
  const playMode = manualPlayMode ?? (isDailyParam ? "daily" : "classic");
  const setPlayMode = setManualPlayMode;

  // Clear copy feedback if access or active status is lost
  const [prevStatus, setPrevStatus] = useState(status);
  if (prevStatus !== status) {
    setPrevStatus(status);
    if (status !== "active") {
      setCopySuccess(false);
      setCopyError(null);
    }
  }

  const handleCopyToken = async () => {
    if (!group?.invite_token) return;

    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      setCopySuccess(false);
      setCopyError("Clipboard copy is not supported in this browser. Please copy manually.");
      return;
    }

    try {
      await navigator.clipboard.writeText(group.invite_token);
      setCopySuccess(true);
      setCopyError(null);
      setTimeout(() => setCopySuccess(false), 2500);
    } catch {
      setCopySuccess(false);
      setCopyError("Failed to copy invite token. Please select and copy manually.");
    }
  };

  const handleRotate = async () => {
    const newToken = await rotateToken();
    if (newToken) {
      setCopySuccess(false);
      setCopyError(null);
    }
  };

  const handleLeaveAndNavigate = async (destination: string) => {
    if (isLeaving) return;

    if (!isCreator && user) {
      const res = await leaveRoom();
      if (!res.success) {
        // Failed to leave: do NOT navigate away! leaveError is rendered in the UI.
        return;
      }
    }

    router.push(destination);
  };

  const handleConfirmEndGame = async () => {
    const res = await endGame();
    if (res.success) {
      setIsEndGameModalOpen(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto min-w-0">
      {/* 1. State: Invalid UUID */}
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

      {/* 3. State: RLS Denied or Not a Member */}
      {status === "not_a_member" && (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Private Game Room</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                You are not currently a member of this room. If you have an invite code, enter it to join your friends in the lobby.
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
              onClick={() => refreshLobby()}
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
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 text-left shadow-sm animate-pulse space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="h-6 w-48 bg-slate-100 rounded-lg" />
            <div className="h-6 w-20 bg-slate-100 rounded-full" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-slate-50 rounded-xl border border-slate-200" />
            ))}
          </div>
          <p className="text-center text-xs text-slate-400 pt-2 flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading room lobby...</span>
          </p>
        </div>
      )}

      {/* 7. State: Successful Active Room Lobby */}
      {status === "active" && group && (
        <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
          {/* Lobby Main Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm text-left">
            {/* Header: Room Title & Live Stats */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Active Lobby</span>
                  </span>
                  {realtimeStatus === "degraded" && (
                    <span
                      data-testid="realtime-status-degraded"
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200"
                      title="Live connection degraded. Use the Refresh button to check for updates."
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

              {/* Header Actions */}
              <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                {/* Leave Room Action for Non-Creators */}
                {!isCreator && (
                  <button
                    type="button"
                    onClick={() => handleLeaveAndNavigate("/")}
                    disabled={isLeaving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer disabled:opacity-50 shrink-0"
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

                {/* Refresh Action */}
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  disabled={isAnyRefreshing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer disabled:opacity-50 shrink-0"
                  aria-label="Refresh lobby"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAnyRefreshing ? "animate-spin text-blue-600" : ""}`} />
                  <span>{isAnyRefreshing ? "Refreshing..." : "Refresh"}</span>
                </button>
              </div>
            </div>

            {/* Participant Roster */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Players in Lobby
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {members.length} ready
                </span>
              </div>

              <div
                data-testid="participant-roster"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {members.map((member) => {
                  const meta =
                    AVATAR_METAS[member.avatar_key as AvatarPreset] ||
                    AVATAR_METAS.avatar_1;

                  return (
                    <div
                      key={member.id || member.user_id}
                      data-testid={`member-card-${member.user_id}`}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                        member.is_current_user
                          ? "bg-blue-50/60 border-blue-200"
                          : "bg-slate-50 border-slate-200/80"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-800 shrink-0"
                          aria-hidden="true"
                        >
                          {meta.glyph}
                        </div>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {member.display_name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {member.role === "creator" && (
                          <span
                            data-testid="creator-badge"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200"
                          >
                            <Crown className="w-3 h-3 text-amber-500" />
                            <span>Host</span>
                          </span>
                        )}

                        {member.is_current_user && (
                          <span
                            data-testid="you-badge"
                            className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200"
                          >
                            You
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Invite Token Card (Member Sharing) */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Invite Your Friends
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Share this 12-character token so others can join this room.
                  </span>
                </div>

                {isCreator && (
                  <button
                    type="button"
                    onClick={handleRotate}
                    disabled={isRotatingToken}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500 cursor-pointer disabled:opacity-50 shrink-0"
                    title="Rotate invite token"
                    aria-label="Rotate invite token"
                  >
                    <RotateCw className={`w-3 h-3 ${isRotatingToken ? "animate-spin text-blue-600" : ""}`} />
                    <span>{isRotatingToken ? "Rotating..." : "Rotate"}</span>
                  </button>
                )}
              </div>

              {rotateError && (
                <p role="alert" className="text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{rotateError}</span>
                </p>
              )}

              <div className="flex items-center gap-2">
                <div
                  data-testid="lobby-invite-token"
                  className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-200 font-mono text-sm sm:text-base text-slate-900 tracking-wider select-all truncate"
                >
                  {group.invite_token}
                </div>

                <button
                  type="button"
                  onClick={handleCopyToken}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-semibold text-xs transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    copySuccess
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-blue-600 hover:bg-blue-50 border border-blue-200"
                  }`}
                  aria-label="Copy invite token"
                >
                  {copySuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              {copyError && (
                <p role="alert" className="text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{copyError}</span>
                </p>
              )}
            </div>
          </div>

          {/* Mode Switcher: VibeCheck Daily Drop vs Classic Live */}
          <div className="inline-flex p-1 rounded-full bg-slate-100 self-start">
            <button
              type="button"
              onClick={() => setPlayMode("daily")}
              data-testid="mode-switch-daily"
              className={`py-1.5 px-4 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                playMode === "daily"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setPlayMode("classic")}
              data-testid="mode-switch-classic"
              className={`py-1.5 px-4 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                playMode === "classic"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Classic
            </button>
          </div>

          {playMode === "daily" ? (
            <VibeCheckSquadView
              groupId={groupId}
              user={user}
              profile={profile}
              isAuthLoading={isAuthLoading}
              initializeGuest={initializeGuest}
              updateProfile={updateProfile}
            />
          ) : (
            <>
              {/* Gameplay Section */}
              {isGameOver && finalResults ? (
            <FinalResultsCard
              finalResults={finalResults}
              isCreator={isCreator}
              isStartingRound={isStartingRound}
              actionError={gameActionError}
              onStartNewGame={(cat) => startRound(cat)}
            />
          ) : (!hasActiveGame || roundStatus === "idle") ? (
            <>
              {isCreator ? (
                <StartGameCard
                  isCreator={isCreator}
                  eligiblePlayerCount={members.length}
                  isStartingRound={isStartingRound}
                  actionError={gameActionError}
                  onStartRound={(cat) => startRound(cat)}
                  onClearError={clearActionError}
                />
              ) : (
                <div
                  data-testid="waiting-for-game-start"
                  className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm text-xs text-slate-600 flex items-start gap-3"
                >
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 animate-pulse" />
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">Lobby Ready</p>
                    <p className="leading-relaxed">
                      Waiting for the room host to start the first round of Most Likely To!
                    </p>
                  </div>
                </div>
              )}
            </>
          ) : hasActiveGame && roundStatus === "voting" && question && round ? (
            <div data-testid="active-voting-section" className="space-y-4">
              <DilemmaQuestionCard
                prompt={question.prompt}
                category={question.category}
                roundNumber={round.round_number}
                tone={question.tone}
              />

              <VoteProgressBar
                voteCount={voteCount}
                totalEligibleVoters={totalEligibleVoters || members.length}
              />

              <PlayerVotingGrid
                key={round.id}
                participants={
                  gameParticipants.length > 0
                    ? gameParticipants
                    : members.map((m) => ({
                        user_id: m.user_id,
                        display_name: m.display_name,
                        avatar_key: m.avatar_key,
                        role: m.role,
                        is_current_user: m.is_current_user,
                        has_voted: false,
                      }))
                }
                myVoteTargetId={myVoteTargetId}
                hasVoted={hasVoted}
                isSubmittingVote={isSubmittingVote}
                actionError={gameActionError}
                onSubmitVote={(targetId) => submitVote(targetId)}
              />

              {/* Host Reveal & End Controls */}
              {isCreator && (
                <div
                  data-testid="host-reveal-controls"
                  className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Host Controls
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {isVotingComplete
                        ? "All votes are locked in! You can reveal results now."
                        : unvotedCount > 0
                        ? `Waiting for all players to vote (${unvotedCount} remaining)...`
                        : "Waiting for all players to vote before revealing results."}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setIsEndGameModalOpen(true)}
                      disabled={isEndingGame || isRevealingResults}
                      data-testid="end-game-button"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50 shrink-0 w-full sm:w-auto"
                    >
                      <LogOut className="w-3.5 h-3.5 text-slate-500" />
                      <span>End Game</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => revealResults()}
                      disabled={isRevealingResults || !isVotingComplete || isEndingGame}
                      data-testid="reveal-results-button"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed shrink-0 w-full sm:w-auto"
                    >
                      {isRevealingResults ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Revealing...</span>
                        </>
                      ) : (
                        <>
                          <Trophy className="w-3.5 h-3.5" />
                          <span>Reveal Results</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : hasActiveGame &&
            (roundStatus === "revealed" || roundStatus === "completed") &&
            round &&
            question ? (
              <div data-testid="results-section" className="space-y-4">
                <DilemmaQuestionCard
                  prompt={question.prompt}
                  category={question.category}
                  roundNumber={round.round_number}
                  tone={question.tone}
                />

                <RoundResultsCard
                  isCreator={isCreator}
                  results={results}
                  winners={winners}
                  totalVotes={voteCount}
                  isStartingRound={isStartingRound}
                  actionError={gameActionError}
                  onNextRound={(cat) => startRound(cat)}
                  onEndGame={() => setIsEndGameModalOpen(true)}
                  isEndingGame={isEndingGame}
                />
              </div>
            ) : null}
            </>
          )}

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
              Join another group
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

      {/* Host End Game Confirmation Modal */}
      {isEndGameModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-game-title"
          data-testid="end-game-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="w-full max-w-md p-6 rounded-2xl bg-white border border-slate-200 shadow-xl space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="end-game-title" className="text-base font-bold text-slate-900">
                  End Game Session?
                </h3>
                <p className="text-xs text-slate-500">
                  This will conclude the current game and display final standings.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
              {roundStatus === "voting"
                ? "Ending now will cancel the current round in voting without revealing individual votes. Only previously revealed rounds will count toward the final standings."
                : "All revealed dilemma results will be summarized and champions crowned. You will be able to start a fresh game anytime."}
            </p>

            {gameActionError && (
              <p role="alert" className="text-xs text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{gameActionError}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsEndGameModalOpen(false);
                  clearActionError();
                }}
                disabled={isEndingGame}
                data-testid="cancel-end-game-button"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmEndGame}
                disabled={isEndingGame}
                data-testid="confirm-end-game-button"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isEndingGame ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Ending Game...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Yes, End Game</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
