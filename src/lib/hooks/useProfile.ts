'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { AuthUser } from '@/lib/firebase/types';
import {
  claimDailyLoginBonus,
  getUserProfile,
  signInAnon,
  subscribeAuthState,
  updateUserAvatar,
  upsertUserProfile,
  type Profile,
} from '@/lib/firebase/service';
import {
  validateDisplayName,
  validateAvatarKey,
} from '@/lib/validation/group';

export type { Profile };

export interface UseProfileReturn {
  user: AuthUser | null;
  profile: Profile | null;
  isLoading: boolean;
  error: string | null;
  isReady: boolean;
  dailyBonusToast?: string | null;
  dismissDailyBonusToast?: () => void;
  refreshProfile: () => Promise<Profile | null>;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateAvatar?: (avatarEmoji: string, avatarColor: string) => Promise<Profile | null>;
}

export function useProfile(): UseProfileReturn {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [dailyBonusToast, setDailyBonusToast] = useState<string | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const userRef = useRef<AuthUser | null>(null);
  const profileRef = useRef<Profile | null>(null);
  const requestIdRef = useRef<number>(0);
  const activeInitRef = useRef<Promise<Profile | null> | null>(null);

  useEffect(() => {
    userRef.current = user;
    profileRef.current = profile;
  }, [user, profile]);

  const loadProfile = useCallback(async (uid: string): Promise<Profile | null> => {
    const requestId = ++requestIdRef.current;
    try {
      let data = await getUserProfile(uid);
      if (data && typeof claimDailyLoginBonus === 'function') {
        try {
          const bonus = await claimDailyLoginBonus(uid);
          if (bonus?.awarded) {
            data = {
              ...data,
              coins: bonus.newCoins,
              total_points: bonus.newTotalPoints,
              last_login_date: bonus.lastLoginDate,
            };
            if (isMountedRef.current) {
              setDailyBonusToast('🎁 Daily Check-In: +10 Coins & +50 Points!');
            }
          }
        } catch {
          // Non-fatal if daily bonus check fails offline
        }
      }
      if (requestId === requestIdRef.current && isMountedRef.current) {
        setProfile(data);
        profileRef.current = data;
        setError(null);
      }
      return data;
    } catch (err: unknown) {
      if (requestId === requestIdRef.current && isMountedRef.current) {
        const message = err instanceof Error ? err.message : 'Failed to load profile.';
        setError(message);
      }
      return null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    const unsubscribe = subscribeAuthState((authUser) => {
      if (!isMountedRef.current) return;
      setUser(authUser);
      userRef.current = authUser;

      if (authUser) {
        void loadProfile(authUser.uid).finally(() => {
          if (isMountedRef.current) {
            setIsLoading(false);
            setIsReady(true);
          }
        });
      } else {
        setProfile(null);
        profileRef.current = null;
        setIsLoading(false);
        setIsReady(true);
      }
    });

    return () => {
      isMountedRef.current = false;
      unsubscribe();
    };
  }, [loadProfile]);

  const dismissDailyBonusToast = useCallback(() => {
    setDailyBonusToast(null);
  }, []);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    if (!userRef.current) {
      return null;
    }
    return loadProfile(userRef.current.uid);
  }, [loadProfile]);

  const initializeGuest = useCallback(
    async (displayName: string, avatarKey: string): Promise<Profile | null> => {
      if (activeInitRef.current) {
        return activeInitRef.current;
      }

      const nameCheck = validateDisplayName(displayName);
      if (!nameCheck.isValid || !nameCheck.value) {
        const msg = nameCheck.error || 'Invalid display name.';
        if (isMountedRef.current) setError(msg);
        throw new Error(msg);
      }

      const avatarCheck = validateAvatarKey(avatarKey);
      if (!avatarCheck.isValid || !avatarCheck.value) {
        const msg = avatarCheck.error || 'Invalid avatar selection.';
        if (isMountedRef.current) setError(msg);
        throw new Error(msg);
      }

      const run = (async () => {
        if (isMountedRef.current) {
          setIsLoading(true);
          setError(null);
        }
        try {
          const authUser = userRef.current || (await signInAnon());
          if (isMountedRef.current) {
            setUser(authUser);
            userRef.current = authUser;
          }

          const saved = await upsertUserProfile(
            authUser.uid,
            nameCheck.value!,
            avatarCheck.value!,
            true
          );

          if (isMountedRef.current) {
            setProfile(saved);
            profileRef.current = saved;
            setError(null);
          }
          return saved;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Failed to initialize guest profile.';
          if (isMountedRef.current) setError(msg);
          throw err;
        } finally {
          if (isMountedRef.current) setIsLoading(false);
          activeInitRef.current = null;
        }
      })();

      activeInitRef.current = run;
      return run;
    },
    []
  );

  const updateProfile = useCallback(
    async (displayName: string, avatarKey: string): Promise<Profile | null> => {
      const nameCheck = validateDisplayName(displayName);
      if (!nameCheck.isValid || !nameCheck.value) {
        const msg = nameCheck.error || 'Invalid display name.';
        if (isMountedRef.current) setError(msg);
        throw new Error(msg);
      }

      const avatarCheck = validateAvatarKey(avatarKey);
      if (!avatarCheck.isValid || !avatarCheck.value) {
        const msg = avatarCheck.error || 'Invalid avatar selection.';
        if (isMountedRef.current) setError(msg);
        throw new Error(msg);
      }

      const currentUser = userRef.current;
      if (!currentUser) {
        const msg = 'You must be signed in to update your profile.';
        if (isMountedRef.current) setError(msg);
        throw new Error(msg);
      }

      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }

      try {
        const updated = await upsertUserProfile(
          currentUser.uid,
          nameCheck.value,
          avatarCheck.value,
          false
        );

        if (isMountedRef.current) {
          setProfile(updated);
          profileRef.current = updated;
          setError(null);
        }
        return updated;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to update profile.';
        if (isMountedRef.current) setError(msg);
        throw err;
      } finally {
        if (isMountedRef.current) setIsLoading(false);
      }
    },
    []
  );

  const updateAvatar = useCallback(
    async (avatarEmoji: string, avatarColor: string): Promise<Profile | null> => {
      const currentUser = userRef.current;
      if (!currentUser) {
        throw new Error('You must be signed in to update your avatar.');
      }
      const updated = await updateUserAvatar(currentUser.uid, avatarEmoji, avatarColor);
      if (isMountedRef.current) {
        setProfile(updated);
        profileRef.current = updated;
      }
      return updated;
    },
    []
  );

  return {
    user,
    profile,
    isLoading,
    error,
    isReady,
    dailyBonusToast,
    dismissDailyBonusToast,
    refreshProfile,
    initializeGuest,
    updateProfile,
    updateAvatar,
  };
}
