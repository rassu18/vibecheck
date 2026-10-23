'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type {
  ActiveRoundState,
  GameFinalResults,
  GameParticipantState,
  GetRoomGameStateResult,
  QuestionCategory,
  RoundVoteTally,
  RoundWinner,
} from '@/lib/supabase/types';
import { UUID_REGEX } from '@/lib/hooks/useRoomLobby';

export type GameRoundLifecycleStatus = 'idle' | 'voting' | 'revealed' | 'completed';

export type GameRealtimeStatus =
  | 'connecting'
  | 'connected'
  | 'degraded'
  | 'disconnected';

export interface UseGameRoundReturn {
  // Authoritative State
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

  // Final Results & Lifecycle State
  finalResults: GameFinalResults | null;
  isGameOver: boolean;

  // Status & Errors
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  actionError: string | null;
  isStartingRound: boolean;
  isSubmittingVote: boolean;
  isRevealingResults: boolean;
  isEndingGame: boolean;
  realtimeStatus: GameRealtimeStatus;

  // Actions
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

/**
 * Hook to manage authoritative game state, private voting, and Realtime signals
 * for Most Likely To game rounds in a room.
 *
 * Invariants:
 * - Uses authoritative RPCs exclusively (no direct client table writes).
 * - Subscribes strictly to safe gameplay tables (game_rounds, games) using Event-as-Signal pattern.
 * - NEVER subscribes to or queries round_votes directly.
 * - Enforces single-vote immutability and duplicate action prevention.
 * - Debounces Realtime signals and protects against stale responses overwriting newer data.
 * - Cleans up subscriptions and timers on unmount and groupId changes.
 */
export function useGameRound(
  groupId: string,
  user: User | null,
  isAuthLoading: boolean,
  options?: { enabled?: boolean }
): UseGameRoundReturn {
  const enabled = options?.enabled ?? true;
  const [supabase] = useState(() => createClient());

  const isInvalidUuid = !groupId || !UUID_REGEX.test(groupId);

  const [gameState, setGameState] = useState<GetRoomGameStateResult | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Inflight action pending states
  const [isStartingRound, setIsStartingRound] = useState(false);
  const [isSubmittingVote, setIsSubmittingVote] = useState(false);
  const [isRevealingResults, setIsRevealingResults] = useState(false);
  const [isEndingGame, setIsEndingGame] = useState(false);

  // Round-scoped optimistic vote tracking for immediate feedback upon successful vote RPC
  const [optimisticVote, setOptimisticVote] = useState<{
    roundId: string;
    targetUserId: string;
  } | null>(null);

  // Reset local state when groupId route parameter changes
  const [prevGroupId, setPrevGroupId] = useState(groupId);
  if (prevGroupId !== groupId) {
    setPrevGroupId(groupId);
    setGameState(null);
    setHasLoaded(false);
    setError(null);
    setActionError(null);
    setIsStartingRound(false);
    setIsSubmittingVote(false);
    setIsRevealingResults(false);
    setIsEndingGame(false);
    setOptimisticVote(null);
  }

  const [realtimeState, setRealtimeState] = useState<{
    groupId: string | null;
    status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED' | null;
  }>({ groupId: null, status: null });

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const currentRoundRef = useRef<ActiveRoundState | null>(null);

  // Authoritative state fetcher
  const fetchGameState = useCallback(async () => {
    if (!enabled || isInvalidUuid || isAuthLoading || !user) return;

    const requestId = ++requestIdRef.current;

    try {
      const { data, error: rpcErr } = await supabase.rpc(
        'get_room_game_state',
        { p_group_id: groupId }
      );

      if (requestId !== requestIdRef.current || !isMountedRef.current) return;

      if (rpcErr) {
        setError(rpcErr.message || 'Failed to load game state.');
        setHasLoaded(true);
        return;
      }

      if (data) {
        setGameState(data);
        setError(null);
        setHasLoaded(true);
      }
    } catch (err: unknown) {
      if (requestId === requestIdRef.current && isMountedRef.current) {
        const msg =
          err instanceof Error ? err.message : 'An unexpected error occurred.';
        setError(msg);
        setHasLoaded(true);
      }
    } finally {
      if (requestId === requestIdRef.current && isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [enabled, groupId, user, isAuthLoading, isInvalidUuid, supabase]);

  // Initial load effect
  useEffect(() => {
    isMountedRef.current = true;
    let isCancelled = false;

    const load = async () => {
      if (!isCancelled && enabled && !isInvalidUuid && !isAuthLoading && user) {
        await fetchGameState();
      }
    };
    void load();

    return () => {
      isMountedRef.current = false;
      isCancelled = true;
    };
  }, [enabled, fetchGameState, isInvalidUuid, isAuthLoading, user]);

  const refreshGameState = useCallback(async () => {
    setIsRefreshing(true);
    await fetchGameState();
  }, [fetchGameState]);

  // Clear action error banner
  const clearActionError = useCallback(() => {
    setActionError(null);
  }, []);

  // --------------------------------------------------------------------------
  // Action 1: startRound
  // --------------------------------------------------------------------------
  const startRound = useCallback(
    async (
      category?: QuestionCategory | 'all' | null
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user || isInvalidUuid) {
        const err = 'Authentication required to start a round.';
        setActionError(err);
        return { success: false, error: err };
      }

      if (isStartingRound) {
        return {
          success: false,
          error: 'A round start request is already in progress.',
        };
      }

      setIsStartingRound(true);
      setActionError(null);

      try {
        const cleanCategory =
          category && category !== 'all' ? category : null;

        const { error: rpcErr } = await supabase.rpc('start_game_round', {
          p_group_id: groupId,
          p_category: cleanCategory,
        });

        if (rpcErr) {
          throw new Error(rpcErr.message || 'Failed to start game round.');
        }

        if (isMountedRef.current) {
          setOptimisticVote(null);
        }
        // Immediately refetch authoritative state
        await fetchGameState();
        return { success: true };
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to start game round. Please try again.';
        if (isMountedRef.current) {
          setActionError(msg);
        }
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) {
          setIsStartingRound(false);
        }
      }
    },
    [user, isInvalidUuid, isStartingRound, groupId, supabase, fetchGameState]
  );

  // --------------------------------------------------------------------------
  // Action 2: submitVote
  // --------------------------------------------------------------------------
  const submitVote = useCallback(
    async (
      targetUserId: string
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user || isInvalidUuid) {
        const err = 'Authentication required to submit a vote.';
        setActionError(err);
        return { success: false, error: err };
      }

      const activeRound = currentRoundRef.current;
      if (!activeRound) {
        const err = 'No active round available to vote on.';
        setActionError(err);
        return { success: false, error: err };
      }

      if (activeRound.status !== 'voting') {
        const err = 'Voting is closed for this round.';
        setActionError(err);
        return { success: false, error: err };
      }

      const currentVoteTarget =
        activeRound.my_vote_target_id ||
        (optimisticVote && optimisticVote.roundId === activeRound.id
          ? optimisticVote.targetUserId
          : null);

      if (currentVoteTarget) {
        const err = 'You have already voted in this round. Votes are final.';
        setActionError(err);
        return { success: false, error: err };
      }

      if (!targetUserId || !UUID_REGEX.test(targetUserId)) {
        const err = 'Please select a valid player to vote for.';
        setActionError(err);
        return { success: false, error: err };
      }

      if (isSubmittingVote) {
        return {
          success: false,
          error: 'Vote submission is already in progress.',
        };
      }

      setIsSubmittingVote(true);
      setActionError(null);

      try {
        const { data, error: rpcErr } = await supabase.rpc(
          'submit_round_vote',
          {
            p_round_id: activeRound.id,
            p_target_user_id: targetUserId,
          }
        );

        if (rpcErr) {
          throw new Error(rpcErr.message || 'Failed to submit vote.');
        }

        if (data && data.success) {
          if (isMountedRef.current) {
            setOptimisticVote({
              roundId: activeRound.id,
              targetUserId,
            });
          }
          // Immediately refetch authoritative state
          await fetchGameState();
          return { success: true };
        }

        throw new Error('Unexpected response received from server.');
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to submit vote. Please try again.';
        if (isMountedRef.current) {
          setActionError(msg);
        }
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) {
          setIsSubmittingVote(false);
        }
      }
    },
    [
      user,
      isInvalidUuid,
      optimisticVote,
      isSubmittingVote,
      supabase,
      fetchGameState,
    ]
  );

  // --------------------------------------------------------------------------
  // Action 3: revealResults
  // --------------------------------------------------------------------------
  const revealResults = useCallback(async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    if (!user || isInvalidUuid) {
      const err = 'Authentication required.';
      setActionError(err);
      return { success: false, error: err };
    }

    const activeRound = currentRoundRef.current;
    if (!activeRound) {
      const err = 'No active round to reveal.';
      setActionError(err);
      return { success: false, error: err };
    }

    if (isRevealingResults) {
      return {
        success: false,
        error: 'Reveal request is already in progress.',
      };
    }

    setIsRevealingResults(true);
    setActionError(null);

    try {
      const { data, error: rpcErr } = await supabase.rpc(
        'reveal_round_results',
        {
          p_round_id: activeRound.id,
        }
      );

      if (rpcErr) {
        throw new Error(rpcErr.message || 'Failed to reveal results.');
      }

      if (data && data.success) {
        await fetchGameState();
        return { success: true };
      }

      throw new Error('Unexpected response received from server.');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to reveal results. Please try again.';
      if (isMountedRef.current) {
        setActionError(msg);
      }
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) {
        setIsRevealingResults(false);
      }
    }
  }, [user, isInvalidUuid, isRevealingResults, supabase, fetchGameState]);

  // --------------------------------------------------------------------------
  // Action 4: endGame (Explicit Host Termination)
  // --------------------------------------------------------------------------
  const endGame = useCallback(async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    if (!user || isInvalidUuid) {
      const err = 'Authentication required to end the game.';
      setActionError(err);
      return { success: false, error: err };
    }

    if (isEndingGame) {
      return {
        success: false,
        error: 'An end game request is already in progress.',
      };
    }

    setIsEndingGame(true);
    setActionError(null);

    try {
      const { data, error: rpcErr } = await supabase.rpc('end_game', {
        p_group_id: groupId,
      });

      if (rpcErr) {
        throw new Error(rpcErr.message || 'Failed to end the game.');
      }

      if (data && data.success) {
        if (isMountedRef.current) {
          setOptimisticVote(null);
        }
        await fetchGameState();
        return { success: true };
      }

      throw new Error('Unexpected response received from server.');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to end the game. Please try again.';
      if (isMountedRef.current) {
        setActionError(msg);
      }
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) {
        setIsEndingGame(false);
      }
    }
  }, [user, isInvalidUuid, isEndingGame, groupId, supabase, fetchGameState]);

  // --------------------------------------------------------------------------
  // Realtime Subscription (Event-as-Signal on safe tables)
  // Subscribes strictly to game_rounds and games; NEVER round_votes.
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!enabled || isInvalidUuid || isAuthLoading || !user || !hasLoaded) {
      return;
    }

    let isEffectActive = true;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleDebouncedRefresh = () => {
      if (!isEffectActive) return;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        if (isEffectActive) {
          void fetchGameState();
        }
      }, 200);
    };

    const channel = supabase
      .channel(`room-game:${groupId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'game_rounds',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          // Event-as-Signal: never parse or merge payload; refetch authoritative state
          scheduleDebouncedRefresh();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'games',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          // Event-as-Signal on session changes (e.g., game started or completed)
          scheduleDebouncedRefresh();
        }
      )
      .subscribe((subStatus) => {
        if (!isEffectActive) return;
        setRealtimeState({ groupId, status: subStatus });

        if (subStatus === 'SUBSCRIBED') {
          // Authoritative catch-up on initial subscription or reconnect
          void fetchGameState();
        }
      });

    return () => {
      isEffectActive = false;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      void supabase.removeChannel(channel);
    };
  }, [enabled, groupId, user, isAuthLoading, isInvalidUuid, hasLoaded, supabase, fetchGameState]);

  // --------------------------------------------------------------------------
  // Derived State & Lifecycle Synchronization
  // --------------------------------------------------------------------------
  const hasActiveGame = Boolean(gameState && gameState.has_active_game);
  const gameId =
    gameState && gameState.has_active_game
      ? gameState.game_id
      : gameState && !gameState.has_active_game && gameState.game_id
      ? gameState.game_id
      : null;
  const isCreator = gameState ? Boolean(gameState.is_creator) : false;
  const activeRound =
    gameState && gameState.has_active_game ? gameState.round : null;
  const finalResults =
    gameState && !gameState.has_active_game && gameState.final_results
      ? gameState.final_results
      : null;
  const isGameOver = Boolean(!hasActiveGame && finalResults);

  // Synchronize current round ref for callbacks
  useEffect(() => {
    currentRoundRef.current = activeRound;
  }, [activeRound]);

  // Clear optimistic vote and stale errors when advancing to a new round
  const activeRoundId = activeRound ? activeRound.id : null;
  const prevRoundIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (activeRoundId !== prevRoundIdRef.current) {
      prevRoundIdRef.current = activeRoundId;
      setOptimisticVote(null);
      setActionError(null);
    }
  }, [activeRoundId]);

  let roundStatus: GameRoundLifecycleStatus = 'idle';
  if (activeRound) {
    roundStatus = activeRound.status;
  } else if (isGameOver) {
    roundStatus = 'completed';
  }

  const question = activeRound ? activeRound.question : null;
  const participants = activeRound ? activeRound.participants : [];
  const isOptimisticForCurrentRound = Boolean(
    optimisticVote && activeRound && optimisticVote.roundId === activeRound.id
  );
  const myVoteTargetId =
    (activeRound ? activeRound.my_vote_target_id : null) ||
    (isOptimisticForCurrentRound ? optimisticVote!.targetUserId : null);
  const hasVoted = Boolean(myVoteTargetId);
  const results = activeRound ? activeRound.results : null;
  const winners = activeRound ? activeRound.winners : [];
  const voteCount = activeRound ? activeRound.vote_count : 0;
  const totalEligibleVoters = participants.length;
  const unvotedParticipants = participants.filter((p) => !p.has_voted);
  const unvotedCount = unvotedParticipants.length;
  const isVotingComplete =
    participants.length >= 2 && unvotedCount === 0;

  let realtimeStatus: GameRealtimeStatus = 'disconnected';
  if (!isInvalidUuid && user && !isAuthLoading) {
    if (realtimeState.groupId !== groupId || realtimeState.status === null) {
      realtimeStatus = 'connecting';
    } else if (realtimeState.status === 'SUBSCRIBED') {
      realtimeStatus = 'connected';
    } else if (
      realtimeState.status === 'CHANNEL_ERROR' ||
      realtimeState.status === 'TIMED_OUT'
    ) {
      realtimeStatus = 'degraded';
    } else {
      realtimeStatus = 'disconnected';
    }
  }

  const isLoading = !hasLoaded && !error && !isInvalidUuid && Boolean(user);

  return {
    hasActiveGame,
    gameId,
    isCreator,
    round: activeRound,
    roundStatus,
    question,
    participants,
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
    isLoading,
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
