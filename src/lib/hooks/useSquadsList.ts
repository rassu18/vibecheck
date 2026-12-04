'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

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
  user: User | null,
  isAuthLoading: boolean
): UseSquadsListReturn {
  const [supabase] = useState(() => createClient());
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
      const { data: memberships, error: memErr } = await supabase
        .from('group_members')
        .select('group_id, role')
        .eq('user_id', user.id);

      if (memErr) throw new Error(memErr.message);

      if (!memberships || memberships.length === 0) {
        if (isMountedRef.current) {
          setSquads([]);
          setError(null);
          setIsLoading(false);
        }
        return;
      }

      const groupIds = memberships.map((m) => m.group_id);
      const roleMap = new Map(memberships.map((m) => [m.group_id, m.role]));

      const { data: groupsData, error: grpErr } = await supabase
        .from('groups')
        .select('id, name, invite_token, invite_code, group_streak, status')
        .in('id', groupIds)
        .eq('status', 'active')
        .order('updated_at', { ascending: false });

      if (grpErr) throw new Error(grpErr.message);

      const { data: allMembers } = await supabase
        .from('group_members')
        .select('group_id, user_id')
        .in('group_id', groupIds);

      const memberCountMap = new Map<string, number>();
      (allMembers || []).forEach((row) => {
        memberCountMap.set(row.group_id, (memberCountMap.get(row.group_id) || 0) + 1);
      });

      const items: SquadSummaryItem[] = await Promise.all(
        (groupsData || []).map(async (g) => {
          const memberCount = memberCountMap.get(g.id) || 1;
          let statusBadge: SquadDropStatusBadge = 'new_drop';
          let waitingCount = 0;

          try {
            const { data: dropData } = await supabase.rpc('get_or_create_daily_drop', {
              p_group_id: g.id,
            });
            if (dropData) {
              if (!dropData.has_completed_drop) {
                statusBadge = 'new_drop';
              } else if (dropData.waiting_for_count > 0) {
                statusBadge = 'waiting';
                waitingCount = dropData.waiting_for_count;
              } else {
                statusBadge = 'completed';
              }
            }
          } catch {
            // Default to new_drop if drop RPC not yet applied
          }

          return {
            id: g.id,
            name: g.name,
            invite_token: g.invite_token,
            invite_code: g.invite_code || g.invite_token.slice(0, 5).toUpperCase(),
            group_streak: g.group_streak ?? 0,
            member_count: memberCount,
            status_badge: statusBadge,
            waiting_count: waitingCount,
            role: (roleMap.get(g.id) as 'creator' | 'member') || 'member',
          };
        })
      );

      if (isMountedRef.current) {
        setSquads(items);
        setError(null);
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load squads.');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [user, isAuthLoading, supabase]);

  useEffect(() => {
    isMountedRef.current = true;
    let isCancelled = false;

    const load = async () => {
      if (!isCancelled && !isAuthLoading && user) {
        await fetchSquads();
      }
    };
    void load();

    return () => {
      isCancelled = true;
      isMountedRef.current = false;
    };
  }, [fetchSquads, isAuthLoading, user]);

  return {
    squads: user ? squads : [],
    isLoading: Boolean(user && isLoading),
    error,
    refreshSquads: fetchSquads,
  };
}
