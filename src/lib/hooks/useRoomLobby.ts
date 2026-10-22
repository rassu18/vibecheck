'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LobbyGroup {
  id: string;
  name: string;
  creator_id: string;
  invite_token: string;
  invite_enabled: boolean;
  status: 'active' | 'archived' | 'closed';
  created_at: string;
}

export interface LobbyMember {
  id: string;
  user_id: string;
  role: 'creator' | 'member';
  joined_at: string;
  display_name: string;
  avatar_key: string;
  is_current_user: boolean;
}

export type LobbyStatus =
  | 'loading'
  | 'invalid_uuid'
  | 'unauthenticated'
  | 'not_a_member'
  | 'inactive'
  | 'error'
  | 'active';

export type RealtimeStatus =
  | 'connected'
  | 'connecting'
  | 'degraded'
  | 'disconnected';

export interface UseRoomLobbyReturn {
  status: LobbyStatus;
  realtimeStatus: RealtimeStatus;
  group: LobbyGroup | null;
  members: LobbyMember[];
  isCreator: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refreshLobby: () => Promise<void>;
  rotateToken: () => Promise<string | null>;
  isRotatingToken: boolean;
  rotateError: string | null;
  leaveRoom: () => Promise<{ success: boolean; error?: string }>;
  isLeaving: boolean;
  leaveError: string | null;
}

/**
 * Hook to manage loading, access control, and membership roster for a room lobby.
 *
 * Invariants:
 * - Validates route parameter as a UUID before issuing database queries.
 * - Respects RLS: unauthenticated users and non-members are rejected gracefully without bypassing RLS.
 * - Does not create guest sessions on room view.
 * - Performs explicit column selection on groups, group_members, and profiles.
 * - Avoids synchronous state cascading during effects.
 * - Manages cancellation and prevents state updates after unmount.
 */
export function useRoomLobby(
  groupId: string,
  user: User | null,
  isAuthLoading: boolean
): UseRoomLobbyReturn {
  const [supabase] = useState(() => createClient());

  const isInvalidUuid = !groupId || !UUID_REGEX.test(groupId);
  const isUnauthenticated = !isAuthLoading && !user;

  const [group, setGroup] = useState<LobbyGroup | null>(null);
  const [members, setMembers] = useState<LobbyMember[]>([]);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isNotMember, setIsNotMember] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRotatingToken, setIsRotatingToken] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  // Clear stale data during render if groupId route param changes
  const [prevGroupId, setPrevGroupId] = useState(groupId);
  if (prevGroupId !== groupId) {
    setPrevGroupId(groupId);
    setGroup(null);
    setMembers([]);
    setHasLoaded(false);
    setIsNotMember(false);
    setFetchError(null);
    setIsLeaving(false);
    setLeaveError(null);
  }

  const [realtimeState, setRealtimeState] = useState<{
    groupId: string | null;
    status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED' | null;
  }>({ groupId: null, status: null });

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const currentGroupRef = useRef<LobbyGroup | null>(null);

  useEffect(() => {
    currentGroupRef.current = group;
  }, [group]);

  const fetchLobbyData = useCallback(async () => {
    if (isInvalidUuid || isAuthLoading || !user) return;

    const requestId = ++requestIdRef.current;

    try {
      // 1. Query group details under RLS (groups_select_members_only)
      const { data: groupData, error: groupErr } = await supabase
        .from('groups')
        .select('id, name, creator_id, invite_token, invite_enabled, status, created_at')
        .eq('id', groupId)
        .maybeSingle();

      if (requestId !== requestIdRef.current || !isMountedRef.current) return;

      if (groupErr) {
        setFetchError(groupErr.message || 'Failed to load room details.');
        setHasLoaded(true);
        return;
      }

      // If RLS returns no row, user is not a member (or room does not exist)
      if (!groupData) {
        setIsNotMember(true);
        setGroup(null);
        setMembers([]);
        setFetchError(null);
        setHasLoaded(true);
        return;
      }

      // Check if room is archived or closed
      if (groupData.status !== 'active') {
        setGroup(groupData);
        setMembers([]);
        setFetchError(null);
        setHasLoaded(true);
        return;
      }

      // 2. Query group members under RLS (group_members_select_policy)
      const { data: membersData, error: membersErr } = await supabase
        .from('group_members')
        .select('id, group_id, user_id, role, joined_at')
        .eq('group_id', groupId)
        .order('joined_at', { ascending: true });

      if (requestId !== requestIdRef.current || !isMountedRef.current) return;

      if (membersErr) {
        setFetchError(membersErr.message || 'Failed to load room members.');
        setHasLoaded(true);
        return;
      }

      // 3. Query fellow member profiles under RLS (profiles_select_policy with share_common_group)
      const userIds = (membersData || []).map((m) => m.user_id);
      let profileMap = new Map<string, { display_name: string; avatar_key: string }>();

      if (userIds.length > 0) {
        const { data: profilesData, error: profilesErr } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_key')
          .in('id', userIds);

        if (requestId !== requestIdRef.current || !isMountedRef.current) return;

        if (!profilesErr && profilesData) {
          profileMap = new Map(
            profilesData.map((p) => [
              p.id,
              { display_name: p.display_name, avatar_key: p.avatar_key },
            ])
          );
        }
      }

      // 4. Assemble participant roster with creator & current-user indicators
      const assembledMembers: LobbyMember[] = (membersData || []).map((m) => {
        const prof = profileMap.get(m.user_id);
        return {
          id: m.id,
          user_id: m.user_id,
          role: m.role,
          joined_at: m.joined_at,
          display_name: prof?.display_name || 'Player',
          avatar_key: prof?.avatar_key || 'avatar_1',
          is_current_user: m.user_id === user.id,
        };
      });

      setGroup(groupData);
      setMembers(assembledMembers);
      setIsNotMember(false);
      setFetchError(null);
      setHasLoaded(true);
    } catch (err: unknown) {
      if (requestId === requestIdRef.current && isMountedRef.current) {
        const msg =
          err instanceof Error ? err.message : 'An unexpected error occurred.';
        setFetchError(msg);
        setHasLoaded(true);
      }
    } finally {
      if (requestId === requestIdRef.current && isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [groupId, user, isAuthLoading, isInvalidUuid, supabase]);

  useEffect(() => {
    isMountedRef.current = true;
    let isCancelled = false;

    const load = async () => {
      if (!isCancelled && !isInvalidUuid && !isAuthLoading && user) {
        await fetchLobbyData();
      }
    };
    void load();

    return () => {
      isMountedRef.current = false;
      isCancelled = true;
    };
  }, [fetchLobbyData, isInvalidUuid, isAuthLoading, user]);

  const refreshLobby = useCallback(async () => {
    setIsRefreshing(true);
    await fetchLobbyData();
  }, [fetchLobbyData]);

  const rotateToken = useCallback(async (): Promise<string | null> => {
    if (!currentGroupRef.current || !user) return null;

    if (currentGroupRef.current.creator_id !== user.id) {
      setRotateError('Only the room creator can rotate the invite token.');
      return null;
    }

    setIsRotatingToken(true);
    setRotateError(null);

    try {
      const { data, error: rpcErr } = await supabase.rpc(
        'rotate_group_invite_token',
        { p_group_id: groupId }
      );

      if (rpcErr) {
        throw new Error(rpcErr.message || 'Failed to rotate invite token.');
      }

      if (data && typeof data.new_invite_token === 'string') {
        const newToken = data.new_invite_token;
        if (isMountedRef.current) {
          setGroup((prev) =>
            prev ? { ...prev, invite_token: newToken } : null
          );
        }
        return newToken;
      }

      throw new Error('Unexpected response received from server.');
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to rotate token.';
      if (isMountedRef.current) {
        setRotateError(msg);
      }
      return null;
    } finally {
      if (isMountedRef.current) {
        setIsRotatingToken(false);
      }
    }
  }, [groupId, user, supabase]);

  const leaveRoom = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    if (!user || !groupId) {
      const err = 'You must be authenticated to leave a room.';
      setLeaveError(err);
      return { success: false, error: err };
    }

    if (currentGroupRef.current && currentGroupRef.current.creator_id === user.id) {
      const err = 'The room creator cannot leave the room.';
      setLeaveError(err);
      return { success: false, error: err };
    }

    if (isLeaving) {
      return { success: false, error: 'A leave request is already in progress.' };
    }

    setIsLeaving(true);
    setLeaveError(null);

    try {
      // Narrowly scoped deletion: delete ONLY the current authenticated user's membership for this room
      const { error: deleteErr } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', user.id);

      if (deleteErr) {
        throw new Error(deleteErr.message || 'Failed to leave the room.');
      }

      if (isMountedRef.current) {
        setIsNotMember(true);
        setGroup(null);
        setMembers([]);
      }

      return { success: true };
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to leave the room. Please check your connection and try again.';
      if (isMountedRef.current) {
        setLeaveError(msg);
      }
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) {
        setIsLeaving(false);
      }
    }
  }, [user, groupId, isLeaving, supabase]);

  const isCreator = Boolean(group && user && group.creator_id === user.id);

  // Derived status calculation
  let status: LobbyStatus = 'loading';
  if (isInvalidUuid) {
    status = 'invalid_uuid';
  } else if (isAuthLoading) {
    status = 'loading';
  } else if (isUnauthenticated) {
    status = 'unauthenticated';
  } else if (!hasLoaded) {
    status = 'loading';
  } else if (fetchError) {
    status = 'error';
  } else if (isNotMember) {
    status = 'not_a_member';
  } else if (group && group.status !== 'active') {
    status = 'inactive';
  } else if (group && group.status === 'active') {
    status = 'active';
  }

  let realtimeStatus: RealtimeStatus = 'disconnected';
  if (status === 'active') {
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

  // Realtime subscription: scoped strictly to group_members for current room.
  // Employs Event-as-Signal pattern with debounced authoritative re-fetch.
  useEffect(() => {
    // Only subscribe when status is active, user is present, and groupId is valid
    if (status !== 'active' || !user || !groupId) {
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
          void fetchLobbyData();
        }
      }, 200);
    };

    const channel = supabase
      .channel(`room-lobby:${groupId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          // Event as signal: never merge raw payload; trigger debounced authoritative query
          scheduleDebouncedRefresh();
        }
      )
      .subscribe((subStatus) => {
        if (!isEffectActive) return;
        setRealtimeState({ groupId, status: subStatus });

        if (subStatus === 'SUBSCRIBED') {
          // Authoritative catch-up refresh on connection or reconnection
          void fetchLobbyData();
        }
      });

    return () => {
      isEffectActive = false;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      void supabase.removeChannel(channel);
    };
  }, [status, groupId, user, supabase, fetchLobbyData]);

  const isLoading = status === 'loading';

  return {
    status,
    realtimeStatus,
    group,
    members,
    isCreator,
    isLoading,
    isRefreshing,
    error: fetchError,
    refreshLobby,
    rotateToken,
    isRotatingToken,
    rotateError,
    leaveRoom,
    isLeaving,
    leaveError,
  };
}
