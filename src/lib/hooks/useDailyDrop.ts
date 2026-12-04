'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type {
  GetOrCreateDailyDropResult,
  GetSquadLeaderboardResult,
  RevealMyVoterResult,
  SubmitDailyVoteResult,
} from '@/lib/supabase/types';
import { UUID_REGEX } from '@/lib/hooks/useRoomLobby';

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
  lastCompletionReward: { coinsAwarded: number; newStreak: number } | null;
  lastRevealedVoter: RevealMyVoterResult['voter'] | null;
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
  clearFeedback: () => void;
}

function triggerHaptic(ms = 15) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported environments
    }
  }
}

export function useDailyDrop(
  groupId: string,
  user: User | null,
  isAuthLoading: boolean,
  options?: { enabled?: boolean }
): UseDailyDropReturn {
  const enabled = options?.enabled ?? true;
  const [supabase] = useState(() => createClient());
  const isInvalidUuid = !groupId || !UUID_REGEX.test(groupId);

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

  const [lastCompletionReward, setLastCompletionReward] = useState<{
    coinsAwarded: number;
    newStreak: number;
  } | null>(null);
  const [lastRevealedVoter, setLastRevealedVoter] = useState<
    RevealMyVoterResult['voter'] | null
  >(null);

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const fetchAll = useCallback(async () => {
    if (!enabled || isInvalidUuid || isAuthLoading || !user) return;

    const reqId = ++requestIdRef.current;

    try {
      const [dropRes, lbRes] = await Promise.all([
        supabase.rpc('get_or_create_daily_drop', { p_group_id: groupId }),
        supabase.rpc('get_squad_leaderboard', { p_group_id: groupId }),
      ]);

      if (reqId !== requestIdRef.current || !isMountedRef.current) return;

      if (dropRes.error) {
        setError(dropRes.error.message || 'Failed to load today’s drop.');
        setHasLoaded(true);
        return;
      }

      if (dropRes.data) {
        setDrop(dropRes.data);
      }
      if (lbRes.data) {
        setLeaderboard(lbRes.data);
      }

      setError(null);
      setHasLoaded(true);
    } catch (err: unknown) {
      if (reqId === requestIdRef.current && isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unexpected error loading VibeCheck.');
        setHasLoaded(true);
      }
    } finally {
      if (reqId === requestIdRef.current && isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [enabled, groupId, user, isAuthLoading, isInvalidUuid, supabase]);

  useEffect(() => {
    isMountedRef.current = true;
    let isCancelled = false;

    const load = async () => {
      if (!isCancelled && enabled && !isInvalidUuid && !isAuthLoading && user) {
        await fetchAll();
      }
    };
    void load();

    return () => {
      isCancelled = true;
      isMountedRef.current = false;
    };
  }, [enabled, fetchAll, isInvalidUuid, isAuthLoading, user]);

  // Event-as-Signal Realtime subscription on safe tables ONLY (game_rounds, games)
  useEffect(() => {
    if (!enabled || isInvalidUuid || isAuthLoading || !user || !hasLoaded) {
      return;
    }

    let isActive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (!isActive) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (isActive) void fetchAll();
      }, 250);
    };

    const channel = supabase
      .channel(`vibecheck-drop:${groupId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_rounds', filter: `group_id=eq.${groupId}` },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'games', filter: `group_id=eq.${groupId}` },
        scheduleRefresh
      )
      .subscribe();

    return () => {
      isActive = false;
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [enabled, groupId, user, isAuthLoading, isInvalidUuid, hasLoaded, supabase, fetchAll]);

  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    await fetchAll();
  }, [fetchAll]);

  const clearFeedback = useCallback(() => {
    setActionError(null);
    setLastCompletionReward(null);
    setLastRevealedVoter(null);
  }, []);

  const submitVote = useCallback(
    async (roundId: string, targetUserId: string) => {
      if (!user || isInvalidUuid) {
        const msg = 'Authentication required to vote.';
        setActionError(msg);
        return { success: false, error: msg };
      }
      if (isVoting) {
        return { success: false, error: 'Vote already in progress.' };
      }

      setIsVoting(true);
      setActionError(null);
      triggerHaptic(18);

      try {
        const { data, error: rpcErr } = await supabase.rpc('submit_daily_vote', {
          p_round_id: roundId,
          p_target_user_id: targetUserId,
        });

        if (rpcErr) {
          throw new Error(rpcErr.message || 'Failed to submit vote.');
        }

        if (data && data.success) {
          if (data.drop_completed && data.coins_awarded > 0) {
            triggerHaptic(35);
            if (isMountedRef.current) {
              setLastCompletionReward({
                coinsAwarded: data.coins_awarded,
                newStreak: data.current_streak,
              });
            }
          }
          await fetchAll();
          return { success: true, data };
        }

        throw new Error('Unexpected server response.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to submit vote.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsVoting(false);
      }
    },
    [user, isInvalidUuid, isVoting, supabase, fetchAll]
  );

  const revealVoter = useCallback(
    async (roundId: string) => {
      if (!user || isInvalidUuid) {
        const msg = 'Authentication required.';
        setActionError(msg);
        return { success: false, error: msg };
      }
      if (isRevealing) {
        return { success: false, error: 'Reveal already in progress.' };
      }

      setIsRevealing(true);
      setActionError(null);
      triggerHaptic(25);

      try {
        const { data, error: rpcErr } = await supabase.rpc('reveal_my_voter', {
          p_round_id: roundId,
        });

        if (rpcErr) {
          throw new Error(rpcErr.message || 'Could not reveal voter.');
        }

        if (data && data.success) {
          if (isMountedRef.current) {
            setLastRevealedVoter(data.voter);
          }
          await fetchAll();
          return { success: true, data };
        }

        throw new Error('Unexpected server response.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Could not reveal voter.';
        if (isMountedRef.current) setActionError(msg);
        return { success: false, error: msg };
      } finally {
        if (isMountedRef.current) setIsRevealing(false);
      }
    },
    [user, isInvalidUuid, isRevealing, supabase, fetchAll]
  );

  const nudgeMember = useCallback(
    async (targetUserId: string) => {
      if (!user || isInvalidUuid) {
        return { success: false, error: 'Authentication required.' };
      }
      setIsNudgingUserId(targetUserId);
      setActionError(null);
      triggerHaptic(12);

      try {
        const { error: rpcErr } = await supabase.rpc('nudge_squad_member', {
          p_group_id: groupId,
          p_target_user_id: targetUserId,
        });
        if (rpcErr) {
          throw new Error(rpcErr.message || 'Failed to send nudge.');
        }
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
    [user, isInvalidUuid, groupId, supabase, fetchAll]
  );

  const simulateNewDay = useCallback(async () => {
    if (!user || isInvalidUuid) {
      return { success: false, error: 'Authentication required.' };
    }
    setIsSimulatingDay(true);
    setActionError(null);

    try {
      const { error: rpcErr } = await supabase.rpc('simulate_new_day', {
        p_group_id: groupId,
      });
      if (rpcErr) {
        throw new Error(rpcErr.message || 'Failed to simulate new day.');
      }
      setLastCompletionReward(null);
      setLastRevealedVoter(null);
      await fetchAll();
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to simulate new day.';
      if (isMountedRef.current) setActionError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsSimulatingDay(false);
    }
  }, [user, isInvalidUuid, groupId, supabase, fetchAll]);

  const isLoading = !hasLoaded && !error && !isInvalidUuid && Boolean(user);

  return {
    drop,
    leaderboard,
    isLoading,
    isRefreshing,
    error,
    actionError,
    isVoting,
    isRevealing,
    isNudgingUserId,
    isSimulatingDay,
    lastCompletionReward,
    lastRevealedVoter,
    refreshAll,
    submitVote,
    revealVoter,
    nudgeMember,
    simulateNewDay,
    clearFeedback,
  };
}
