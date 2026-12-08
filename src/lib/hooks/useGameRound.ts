'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  ActiveRoundState,
  AuthUser,
  GameFinalResults,
  GameParticipantState,
  GetRoomGameStateResult,
  QuestionCategory,
  RoundVoteTally,
  RoundWinner,
} from '@/lib/firebase/types';
import {
  endClassicGame,
  getRoomGameState,
  revealClassicRound,
  startGameRound,
  submitClassicVote,
  subscribeRoomGame,
} from '@/lib/firebase/service';
import { triggerVoteHaptic } from '@/lib/capacitor/native';
import { isValidSquadId } from '@/lib/hooks/useRoomLobby';

export type GameRoundLifecycleStatus = 'idle' | 'voting' | 'revealed' | 'completed';

export type GameRealtimeStatus =
  | 'connecting'
  | 'connected'
  | 'degraded'
  | 'disconnected';

export interface UseGameRoundReturn {
  hasActiveGame: boolean;
  gameId: string | null;
  isCreator: boolean;
  round: ActiveRoundState | null;
  roundStatus: GameRoundLifecycleStatus;
  question: ActiveRoundState['question'] | null;
  participants: GameParticipantState[];
  myVoteTargetId: string | null;
  hasVoted: boolean;
  results: RoundVoteTally[] | null;
  winners: RoundWinner[];
  voteCount: number;
  totalEligibleVoters: number;
  isVotingComplete: boolean;
  unvotedCount: number;
  finalResults: GameFinalResults | null;
  isGameOver: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  actionError: string | null;
  isStartingRound: boolean;
  isSubmittingVote: boolean;
  isRevealingResults: boolean;
  isEndingGame: boolean;
  realtimeStatus: GameRealtimeStatus;
  refreshGameState: () => Promise<void>;
  startRound: (
    category?: QuestionCategory | 'all' | null
  ) => Promise<{ success: boolean; error?: string }>;
  submitVote: (
    targetUserId: string
  ) => Promise<{ success: boolean; error?: string }>;
  revealResults: () => Promise<{ success: boolean; error?: string }>;
  endGame: () => Promise<{ success: boolean; error?: string }>;
  clearActionError: () => void;
}

export function useGameRound(
  groupId: string,
  user: AuthUser | null,
  isAuthLoading: boolean,
  options?: { enabled?: boolean }
): UseGameRoundReturn {
  const enabled = options?.enabled ?? true;
  const isInvalidUuid = !isValidSquadId(groupId);

  const [gameState, setGameState] = useState<GetRoomGameStateResult | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isStartingRound, setIsStartingRound] = useState(false);
  const [isSubmittingVote, setIsSubmittingVote] = useState(false);
  const [isRevealingResults, setIsRevealingResults] = useState(false);
  const [isEndingGame, setIsEndingGame] = useState(false);
  const [realtimeStatus, setRealtimeStatus] =
    useState<GameRealtimeStatus>('disconnected');

  const [prevGroupId, setPrevGroupId] = useState(groupId);
  if (prevGroupId !== groupId) {
    setPrevGroupId(groupId);
    setGameState(null);
    setHasLoaded(false);
    setError(null);
    setActionError(null);
  }

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const fetchGameState = useCallback(async () => {
    if (!enabled || isInvalidUuid || isAuthLoading || !user) return;
    const reqId = ++requestIdRef.current;

    try {
      const state = await getRoomGameState(user.uid, groupId);
      if (reqId !== requestIdRef.current || !isMountedRef.current) return;
      setGameState(state);
      setError(null);
      setHasLoaded(true);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current || !isMountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load game state.');
      setHasLoaded(true);
    }
  }, [enabled, groupId, user, isAuthLoading, isInvalidUuid]);

  useEffect(() => {
    isMountedRef.current = true;
    if (enabled && !isInvalidUuid && !isAuthLoading && user) {
      void Promise.resolve().then(() => {
        if (isMountedRef.current) void fetchGameState();
      });
    }
    return () => {
      isMountedRef.current = false;
    };
  }, [enabled, isInvalidUuid, isAuthLoading, user, fetchGameState]);

  useEffect(() => {
    if (!enabled || isInvalidUuid || isAuthLoading || !user || !hasLoaded) {
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    void Promise.resolve().then(() => {
      if (isMountedRef.current) setRealtimeStatus('connected');
    });
    const unsubscribe = subscribeRoomGame(groupId, () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (isMountedRef.current) void fetchGameState();
      }, 250);
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
      if (isMountedRef.current) setRealtimeStatus('disconnected');
    };
  }, [enabled, groupId, user, isAuthLoading, isInvalidUuid, hasLoaded, fetchGameState]);

  const refreshGameState = useCallback(async () => {
    setIsRefreshing(true);
    await fetchGameState();
    if (isMountedRef.current) setIsRefreshing(false);
  }, [fetchGameState]);

  const startRound = useCallback(
    async (category?: QuestionCategory | 'all' | null) => {
      if (!user || isInvalidUuid || isStartingRound) {
        return { success: false, error: 'Cannot start round right now.' };
      }
      setIsStartingRound(true);
      setActionError(null);
      try {
        await startGameRound(user.uid, groupId, category);
        await fetchGameState();
        return { success: true };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to start round.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsStartingRound(false);
      }
    },
    [user, groupId, isInvalidUuid, isStartingRound, fetchGameState]
  );

  const submitVote = useCallback(
    async (targetUserId: string) => {
      if (
        !user ||
        isInvalidUuid ||
        isSubmittingVote ||
        !gameState?.has_active_game ||
        !gameState.round
      ) {
        return { success: false, error: 'Cannot submit vote right now.' };
      }
      setIsSubmittingVote(true);
      setActionError(null);
      try {
        await submitClassicVote(
          user.uid,
          groupId,
          gameState.game_id,
          gameState.round.id,
          targetUserId
        );
        void triggerVoteHaptic();
        await fetchGameState();
        return { success: true };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to submit vote.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsSubmittingVote(false);
      }
    },
    [user, groupId, isInvalidUuid, isSubmittingVote, gameState, fetchGameState]
  );

  const revealResults = useCallback(async () => {
    if (
      !user ||
      isInvalidUuid ||
      isRevealingResults ||
      !gameState?.has_active_game ||
      !gameState.round
    ) {
      return { success: false, error: 'Cannot reveal results right now.' };
    }
    setIsRevealingResults(true);
    setActionError(null);
    try {
      await revealClassicRound(
        user.uid,
        groupId,
        gameState.game_id,
        gameState.round.id
      );
      await fetchGameState();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reveal results.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsRevealingResults(false);
    }
  }, [user, groupId, isInvalidUuid, isRevealingResults, gameState, fetchGameState]);

  const endGame = useCallback(async () => {
    if (!user || isInvalidUuid || isEndingGame || !gameState?.game_id) {
      return { success: false, error: 'Cannot end game right now.' };
    }
    setIsEndingGame(true);
    setActionError(null);
    try {
      await endClassicGame(user.uid, groupId, gameState.game_id);
      await fetchGameState();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to end game.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsEndingGame(false);
    }
  }, [user, groupId, isInvalidUuid, isEndingGame, gameState, fetchGameState]);

  const clearActionError = useCallback(() => setActionError(null), []);

  const hasActiveGame = Boolean(gameState?.has_active_game);
  const round = gameState?.has_active_game ? gameState.round : null;
  const participants = round?.participants || [];
  const totalEligibleVoters = participants.length;
  const voteCount = round?.vote_count || 0;
  const unvotedCount = Math.max(0, totalEligibleVoters - voteCount);

  return {
    hasActiveGame,
    gameId: gameState?.game_id || null,
    isCreator: Boolean(gameState?.is_creator),
    round,
    roundStatus: round?.status || 'idle',
    question: round?.question || null,
    participants,
    myVoteTargetId: round?.my_vote_target_id || null,
    hasVoted: Boolean(round?.my_vote_target_id),
    results: round?.results || null,
    winners: round?.winners || [],
    voteCount,
    totalEligibleVoters,
    isVotingComplete:
      totalEligibleVoters > 0 && voteCount >= totalEligibleVoters,
    unvotedCount,
    finalResults: !gameState?.has_active_game
      ? gameState?.final_results || null
      : null,
    isGameOver: Boolean(
      gameState && !gameState.has_active_game && gameState.final_results
    ),
    isLoading:
      enabled && !isAuthLoading && Boolean(user) && !isInvalidUuid && !hasLoaded,
    isRefreshing,
    error,
    actionError,
    isStartingRound,
    isSubmittingVote,
    isRevealingResults,
    isEndingGame,
    realtimeStatus,
    refreshGameState,
    startRound,
    submitVote,
    revealResults,
    endGame,
    clearActionError,
  };
}
