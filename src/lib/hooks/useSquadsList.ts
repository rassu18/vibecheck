'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { AuthUser } from '@/lib/firebase/types';
import { getUserSquads } from '@/lib/firebase/service';

export type SquadDropStatusBadge = 'new_drop' | 'waiting' | 'completed';

export interface SquadSummaryItem {
  id: string;
  name: string;
  invite_token: string;
  invite_code: string;
  group_streak: number;
  member_count: number;
  status_badge: SquadDropStatusBadge;
  waiting_count: number;
  role: 'creator' | 'member';
}

export interface UseSquadsListReturn {
  squads: SquadSummaryItem[];
  isLoading: boolean;
  error: string | null;
  refreshSquads: () => Promise<void>;
}

export function useSquadsList(
  user: AuthUser | null,
  isAuthLoading: boolean
): UseSquadsListReturn {
  const [squads, setSquads] = useState<SquadSummaryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);

  const fetchSquads = useCallback(async () => {
    if (isAuthLoading || !user) {
      return;
    }

    if (isMountedRef.current) {
      setIsLoading(true);
    }

    try {
      const items = await getUserSquads(user.uid);
      if (isMountedRef.current) {
        setSquads(items);
        setError(null);
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load your squads.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [user, isAuthLoading]);

  useEffect(() => {
    isMountedRef.current = true;
    void Promise.resolve().then(() => {
      if (isMountedRef.current) void fetchSquads();
    });
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchSquads]);

  return {
    squads,
    isLoading,
    error,
    refreshSquads: fetchSquads,
  };
}
