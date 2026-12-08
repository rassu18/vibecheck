'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { AuthUser } from '@/lib/firebase/types';
import {
  getSquadLobby,
  leaveSquad,
  rotateSquadInvite,
  subscribeSquadLobby,
} from '@/lib/firebase/service';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SQUAD_ID_REGEX =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Za-z0-9]{16,32})$/i;

export function isValidSquadId(id: string): boolean {
  return Boolean(id && SQUAD_ID_REGEX.test(id));
}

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

export function useRoomLobby(
  groupId: string,
  user: AuthUser | null,
  isAuthLoading: boolean
): UseRoomLobbyReturn {
  const isInvalidUuid = !isValidSquadId(groupId);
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
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>('disconnected');

  const [prevGroupId, setPrevGroupId] = useState(groupId);
  if (prevGroupId !== groupId) {
    setPrevGroupId(groupId);
    setGroup(null);
    setMembers([]);
    setFetchError(null);
    setIsNotMember(false);
    setHasLoaded(false);
    setRotateError(null);
    setLeaveError(null);
  }

  const isMountedRef = useRef(true);
  const requestIdRef = useRef(0);

  const fetchLobby = useCallback(async () => {
    if (isInvalidUuid || isAuthLoading || !user) return;
    const reqId = ++requestIdRef.current;

    try {
      const result = await getSquadLobby(user.uid, groupId);
      if (reqId !== requestIdRef.current || !isMountedRef.current) return;

      if (!result || result.notMember) {
        setIsNotMember(true);
        setGroup(null);
        setMembers([]);
        setFetchError(null);
        setHasLoaded(true);
        return;
      }

      setIsNotMember(false);
      setGroup(result.group);
      setMembers(result.members);
      setFetchError(null);
      setHasLoaded(true);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current || !isMountedRef.current) return;
      setFetchError(err instanceof Error ? err.message : 'Failed to load room lobby.');
      setHasLoaded(true);
    }
  }, [groupId, user, isAuthLoading, isInvalidUuid]);

  useEffect(() => {
    isMountedRef.current = true;
    if (!isInvalidUuid && !isAuthLoading && user) {
      void Promise.resolve().then(() => {
        if (isMountedRef.current) void fetchLobby();
      });
    }
    return () => {
      isMountedRef.current = false;
    };
  }, [isInvalidUuid, isAuthLoading, user, fetchLobby]);

  useEffect(() => {
    if (isInvalidUuid || isAuthLoading || !user || !hasLoaded || isNotMember) {
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    void Promise.resolve().then(() => {
      if (isMountedRef.current) setRealtimeStatus('connected');
    });

    const unsubscribe = subscribeSquadLobby(groupId, () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (isMountedRef.current) void fetchLobby();
      }, 250);
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
      if (isMountedRef.current) setRealtimeStatus('disconnected');
    };
  }, [groupId, user, isAuthLoading, isInvalidUuid, hasLoaded, isNotMember, fetchLobby]);

  const refreshLobby = useCallback(async () => {
    setIsRefreshing(true);
    await fetchLobby();
    if (isMountedRef.current) setIsRefreshing(false);
  }, [fetchLobby]);

  const rotateToken = useCallback(async (): Promise<string | null> => {
    if (!user || isInvalidUuid || isRotatingToken) return null;
    setIsRotatingToken(true);
    setRotateError(null);

    try {
      const res = await rotateSquadInvite(user.uid, groupId);
      await fetchLobby();
      return res.new_invite_token;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to rotate invite link.';
      if (isMountedRef.current) setRotateError(msg);
      return null;
    } finally {
      if (isMountedRef.current) setIsRotatingToken(false);
    }
  }, [user, groupId, isInvalidUuid, isRotatingToken, fetchLobby]);

  const leaveRoom = useCallback(async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    if (!user || isInvalidUuid || isLeaving) {
      return { success: false, error: 'Cannot leave room right now.' };
    }
    setIsLeaving(true);
    setLeaveError(null);

    try {
      await leaveSquad(user.uid, groupId);
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to leave room.';
      if (isMountedRef.current) setLeaveError(msg);
      return { success: false, error: msg };
    } finally {
      if (isMountedRef.current) setIsLeaving(false);
    }
  }, [user, groupId, isInvalidUuid, isLeaving]);

  let status: LobbyStatus = 'loading';
  if (isInvalidUuid) {
    status = 'invalid_uuid';
  } else if (isUnauthenticated) {
    status = 'unauthenticated';
  } else if (isAuthLoading || !hasLoaded) {
    status = 'loading';
  } else if (fetchError) {
    status = 'error';
  } else if (isNotMember || !group) {
    status = 'not_a_member';
  } else if (group.status !== 'active') {
    status = 'inactive';
  } else {
    status = 'active';
  }

  const isCreator = Boolean(user && group && group.creator_id === user.uid);

  return {
    status,
    realtimeStatus,
    group,
    members,
    isCreator,
    isLoading: status === 'loading',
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
