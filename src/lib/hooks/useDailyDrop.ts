'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  AuthUser,
  GetOrCreateDailyDropResult,
  GetSquadLeaderboardResult,
  RevealMyVoterResult,
  SubmitDailyVoteResult,
} from '@/lib/firebase/types';
import {
  advanceLobbyQuestion,
  getOrCreateDailyDrop,
  getSquadLeaderboard,
  handleQuestionTimeout,
  nudgeSquadMember,
  recordRoundPoints,
  revealMyVoter,
  simulateNewDay,
  startLobbyGame,
  startNextSquadRound,
  submitDailyVote,
  subscribeSquadLobby,
  updateSquadRegion,
} from '@/lib/firebase/service';
import type { SquadRegion } from '@/lib/region';
import { triggerVoteHaptic } from '@/lib/capacitor/native';
import { isValidSquadId } from '@/lib/hooks/useRoomLobby';

export interface UseDailyDropReturn {
  drop: GetOrCreateDailyDropResult | null;
  leaderboard: GetSquadLeaderboardResult | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  actionError: string | null;
  isVoting: boolean;
  isRevealing: boolean;
  isNudgingUserId: string | null;
  isSimulatingDay: boolean;
  isStartingNextRound: boolean;
  lastCompletionReward: { coinsAwarded: number; newStreak: number } | null;
  lastRevealedVoter: RevealMyVoterResult['voter'] | null;
  timeoutPenaltyToast?: string | null;
  clearTimeoutToast?: () => void;
  triggerQuestionTimeout?: (
    questionIdx: number
  ) => Promise<{ penaltyApplied: boolean; coinsDeducted: number }>;
  refreshAll: () => Promise<void>;
  submitVote: (
    roundId: string,
    targetUserId: string
  ) => Promise<{ success: boolean; data?: SubmitDailyVoteResult; error?: string }>;
  revealVoter: (
    roundId: string
  ) => Promise<{ success: boolean; data?: RevealMyVoterResult; error?: string }>;
  nudgeMember: (targetUserId: string) => Promise<{ success: boolean; error?: string }>;
  simulateNewDay: () => Promise<{ success: boolean; error?: string }>;
  startGame: () => Promise<{ success: boolean; error?: string }>;
  advanceQuestion: () => Promise<{ success: boolean; error?: string }>;
  startNextRound: (resetMatch?: boolean) => Promise<{ success: boolean; error?: string }>;
  changeRegion: (region: SquadRegion) => Promise<{ success: boolean; error?: string }>;
  clearFeedback: () => void;
}

export function useDailyDrop(
  groupId: string,
  user: AuthUser | null,
  isAuthLoading: boolean,
  options?: { enabled?: boolean }
): UseDailyDropReturn {
  const enabled = options?.enabled ?? true;
  const isInvalidId = !isValidSquadId(groupId);

  const [drop, setDrop] = useState<GetOrCreateDailyDropResult | null>(null);
  const [leaderboard, setLeaderboard] = useState<GetSquadLeaderboardResult | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isVoting, setIsVoting] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);
  const [isNudgingUserId, setIsNudgingUserId] = useState<string | null>(null);
  const [isSimulatingDay, setIsSimulatingDay] = useState(false);
  const [isStartingNextRound, setIsStartingNextRound] = useState(false);

  const [lastCompletionReward, setLastCompletionReward] = useState<{
    coinsAwarded: number;
    newStreak: number;
  } | null>(null);
  const [lastRevealedVoter, setLastRevealedVoter] = useState<
    RevealMyVoterResult['voter'] | null
  >(null);
  const [timeoutPenaltyState, setTimeoutPenaltyState] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const scoredDropIdsRef = useRef<Set<string>>(new Set());

  const fetchAll = useCallback(async () => {
    if (!enabled || isInvalidId || isAuthLoading || !user) return;

    const reqId = ++requestIdRef.current;

    try {
      const [dropData, lbData] = await Promise.all([
        getOrCreateDailyDrop(user.uid, groupId),
        getSquadLeaderboard(user.uid, groupId),
      ]);

      if (reqId !== requestIdRef.current || !isMountedRef.current) return;

      setDrop(dropData);
      setLeaderboard(lbData);
      setError(null);
      setHasLoaded(true);

      if (
        dropData.game_status === 'results' &&
        (dropData.my_round_points ?? 0) > 0 &&
        !scoredDropIdsRef.current.has(dropData.drop_id) &&
        typeof recordRoundPoints === 'function'
      ) {
        scoredDropIdsRef.current.add(dropData.drop_id);
        void recordRoundPoints(
          user.uid,
          dropData.drop_id,
          dropData.my_round_points ?? 0
        ).catch(() => {
          scoredDropIdsRef.current.delete(dropData.drop_id);
        });
      }
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current || !isMountedRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load today's VibeCheck drop.");
      setHasLoaded(true);
    }
  }, [enabled, groupId, user, isAuthLoading, isInvalidId]);

  useEffect(() => {
    isMountedRef.current = true;
    if (enabled && !isInvalidId && !isAuthLoading && user) {
      void Promise.resolve().then(() => {
        if (isMountedRef.current) void fetchAll();
      });
    }
    return () => {
      isMountedRef.current = false;
    };
  }, [enabled, isInvalidId, isAuthLoading, user, fetchAll]);

  useEffect(() => {
    if (!enabled || isInvalidId || isAuthLoading || !user || !hasLoaded) {
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeSquadLobby(groupId, () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (isMountedRef.current) void fetchAll();
      }, 250);
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [enabled, groupId, user, isAuthLoading, isInvalidId, hasLoaded, fetchAll]);

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    await fetchAll();
    if (isMountedRef.current) setIsRefreshing(false);
  }, [fetchAll]);

  const submitVote = useCallback(
    async (roundId: string, targetUserId: string) => {
      if (!user || isInvalidId || isVoting) {
        return { success: false, error: 'Cannot submit vote right now.' };
      }

      setIsVoting(true);
      setActionError(null);
      setLastCompletionReward(null);

      try {
        const result = await submitDailyVote(user.uid, groupId, roundId, targetUserId);
        void triggerVoteHaptic();

        if (result.drop_completed && result.coins_awarded > 0 && isMountedRef.current) {
          setLastCompletionReward({
            coinsAwarded: result.coins_awarded,
            newStreak: result.current_streak,
          });
        }

        await fetchAll();
        return { success: true, data: result };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to submit vote.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsVoting(false);
      }
    },
    [user, groupId, isInvalidId, isVoting, fetchAll]
  );

  const revealVoter = useCallback(
    async (roundId: string) => {
      if (!user || isInvalidId || isRevealing) {
        return { success: false, error: 'Cannot reveal voter right now.' };
      }

      setIsRevealing(true);
      setActionError(null);
      setLastRevealedVoter(null);

      try {
        const result = await revealMyVoter(user.uid, groupId, roundId);
        void triggerVoteHaptic();

        if (isMountedRef.current && result.voter) {
          setLastRevealedVoter(result.voter);
        }

        await fetchAll();
        return { success: true, data: result };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to reveal voter.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsRevealing(false);
      }
    },
    [user, groupId, isInvalidId, isRevealing, fetchAll]
  );

  const nudgeMember = useCallback(
    async (targetUserId: string) => {
      if (!user || isInvalidId) return { success: false, error: 'Not signed in.' };
      setIsNudgingUserId(targetUserId);
      setActionError(null);

      try {
        await nudgeSquadMember(user.uid, groupId, targetUserId);
        void triggerVoteHaptic();
        await fetchAll();
        return { success: true };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to send nudge.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsNudgingUserId(null);
      }
    },
    [user, isInvalidId, groupId, fetchAll]
  );

  const handleSimulateNewDay = useCallback(async () => {
    if (!user || isInvalidId) return { success: false, error: 'Not signed in.' };
    setIsSimulatingDay(true);
    setActionError(null);
    setLastCompletionReward(null);
    setLastRevealedVoter(null);

    try {
      await simulateNewDay(user.uid, groupId);
      await fetchAll();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to simulate new day.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsSimulatingDay(false);
    }
  }, [user, isInvalidId, groupId, fetchAll]);

  const startGame = useCallback(async () => {
    if (!user || isInvalidId || isStartingNextRound) {
      return { success: false, error: 'Cannot start game right now.' };
    }
    setIsStartingNextRound(true);
    setActionError(null);
    try {
      await startLobbyGame(user.uid, groupId);
      await fetchAll();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start game.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsStartingNextRound(false);
    }
  }, [user, isInvalidId, isStartingNextRound, groupId, fetchAll]);

  const advanceQuestion = useCallback(async () => {
    if (!user || isInvalidId) {
      return { success: false, error: 'Cannot advance question right now.' };
    }
    setActionError(null);
    try {
      await advanceLobbyQuestion(user.uid, groupId);
      await fetchAll();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to advance question.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    }
  }, [user, isInvalidId, groupId, fetchAll]);

  const startNextRound = useCallback(async (resetMatch = false) => {
    if (!user || isInvalidId || isStartingNextRound) {
      return { success: false, error: 'Cannot start next round right now.' };
    }
    setIsStartingNextRound(true);
    setActionError(null);
    setLastCompletionReward(null);
    setLastRevealedVoter(null);

    try {
      await startNextSquadRound(user.uid, groupId, resetMatch);
      await fetchAll();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to start next round.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsStartingNextRound(false);
    }
  }, [user, isInvalidId, isStartingNextRound, groupId, fetchAll]);

  const changeRegion = useCallback(
    async (region: SquadRegion) => {
      if (!user || isInvalidId) return { success: false, error: 'Not signed in.' };
      setActionError(null);
      try {
        await updateSquadRegion(user.uid, groupId, region);
        await fetchAll();
        return { success: true };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to change region.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      }
    },
    [user, isInvalidId, groupId, fetchAll]
  );

  const clearTimeoutToast = useCallback(() => {
    setTimeoutPenaltyState(null);
  }, []);

  const penalizedQuestionsRef = useRef<Set<string>>(new Set());
  const activeQuestionKey = `${drop?.drop_id ?? groupId}_${drop?.round_number ?? 1}_${drop?.current_question_index ?? 0}`;
  const timeoutPenaltyToast =
    timeoutPenaltyState?.key === activeQuestionKey
      ? timeoutPenaltyState.message
      : null;

  const triggerQuestionTimeout = useCallback(
    async (questionIdx: number) => {
      if (!user || isInvalidId || typeof handleQuestionTimeout !== 'function') {
        return { penaltyApplied: false, coinsDeducted: 0 };
      }
      const key = `${drop?.drop_id ?? groupId}_${drop?.round_number ?? 1}_${questionIdx}`;
      if (penalizedQuestionsRef.current.has(key)) {
        return { penaltyApplied: false, coinsDeducted: 0 };
      }
      penalizedQuestionsRef.current.add(key);

      try {
        const res = await handleQuestionTimeout(user.uid, groupId, questionIdx);
        if (res.penaltyApplied && isMountedRef.current) {
          setTimeoutPenaltyState({
            key,
            message:
              "⏰ Time's up! -10 coins — Cast your vote now so everyone can see the results!",
          });
        }
        await fetchAll();
        return {
          penaltyApplied: res.penaltyApplied,
          coinsDeducted: res.coinsDeducted,
        };
      } catch {
        penalizedQuestionsRef.current.delete(key);
        return { penaltyApplied: false, coinsDeducted: 0 };
      }
    },
    [user, isInvalidId, groupId, drop?.drop_id, drop?.round_number, fetchAll]
  );

  const clearFeedback = useCallback(() => {
    setActionError(null);
    setLastCompletionReward(null);
    setLastRevealedVoter(null);
  }, []);

  return {
    drop,
    leaderboard,
    isLoading: !isAuthLoading && Boolean(user) && !isInvalidId && !hasLoaded,
    isRefreshing,
    error,
    actionError,
    isVoting,
    isRevealing,
    isNudgingUserId,
    isSimulatingDay,
    isStartingNextRound,
    lastCompletionReward,
    lastRevealedVoter,
    timeoutPenaltyToast,
    clearTimeoutToast,
    triggerQuestionTimeout,
    refreshAll,
    submitVote,
    revealVoter,
    nudgeMember,
    simulateNewDay: handleSimulateNewDay,
    startGame,
    advanceQuestion,
    startNextRound,
    changeRegion,
    clearFeedback,
  };
}
