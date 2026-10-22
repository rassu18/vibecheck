'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/types';
import {
  validateDisplayName,
  validateAvatarKey,
} from '@/lib/validation/group';

export type Profile = Database['public']['Tables']['profiles']['Row'];

export interface UseProfileReturn {
  user: User | null;
  profile: Profile | null;
  isLoading: boolean;
  error: string | null;
  isReady: boolean;
  refreshProfile: () => Promise<Profile | null>;
  initializeGuest: (displayName: string, avatarKey: string) => Promise<Profile | null>;
  updateProfile: (displayName: string, avatarKey: string) => Promise<Profile | null>;
}

/**
 * Hook for managing current player session and Supabase profile state.
 *
 * Invariants:
 * - Does NOT create anonymous sessions automatically on mount.
 * - initializeGuest only calls signInAnonymously when no active session exists.
 * - Concurrency guard prevents duplicate anonymous user creation.
 * - Updates only permitted columns (display_name, avatar_key, updated_at).
 * - Preserves previous profile state and caller inputs on failures.
 */
export function useProfile(): UseProfileReturn {
  // Use a stable browser client instance for the component lifecycle
  const [supabase] = useState(() => createClient());

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Synchronous refs for lifecycle, race-condition mitigation, and concurrency locks
  const isMountedRef = useRef<boolean>(true);
  const userRef = useRef<User | null>(null);
  const profileRef = useRef<Profile | null>(null);
  const requestIdRef = useRef<number>(0);
  const activeInitRef = useRef<Promise<Profile | null> | null>(null);

  useEffect(() => {
    userRef.current = user;
    profileRef.current = profile;
  }, [user, profile]);

  /**
   * Internal helper to query public.profiles for a given user ID.
   * Handles request deduplication and guarantees stale requests cannot overwrite newer state.
   */
  const loadProfile = useCallback(
    async (userId: string): Promise<Profile | null> => {
      const requestId = ++requestIdRef.current;
      try {
        const { data, error: queryErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        if (queryErr) {
          throw new Error(`Failed to load profile: ${queryErr.message}`);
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
    },
    [supabase]
  );

  /**
   * Mount lifecycle:
   * 1. Check existing session without signing in anonymously.
   * 2. If session exists, load profile.
   * 3. Subscribe to onAuthStateChange to maintain synchronized state.
   * 4. Unsubscribe on cleanup.
   */
  useEffect(() => {
    isMountedRef.current = true;
    let isCancelled = false;

    const initSession = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const { data, error: sessionErr } = await supabase.auth.getSession();
        if (isCancelled || !isMountedRef.current) return;

        if (sessionErr) {
          setError(`Failed to retrieve session: ${sessionErr.message}`);
          setIsReady(true);
          setIsLoading(false);
          return;
        }

        const currentSessionUser = data.session?.user ?? null;
        setUser(currentSessionUser);
        userRef.current = currentSessionUser;

        if (currentSessionUser) {
          await loadProfile(currentSessionUser.id);
        } else {
          setProfile(null);
          profileRef.current = null;
        }
      } catch (err: unknown) {
        if (!isCancelled && isMountedRef.current) {
          const message = err instanceof Error ? err.message : 'Failed to initialize session.';
          setError(message);
        }
      } finally {
        if (!isCancelled && isMountedRef.current) {
          setIsLoading(false);
          setIsReady(true);
        }
      }
    };

    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (isCancelled || !isMountedRef.current) return;

      const authUser = session?.user ?? null;
      setUser(authUser);
      userRef.current = authUser;

      if (authUser) {
        if (profileRef.current?.id !== authUser.id) {
          await loadProfile(authUser.id);
        }
      } else {
        setProfile(null);
        profileRef.current = null;
      }
    });

    return () => {
      isCancelled = true;
      isMountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadProfile]);

  /**
   * Explicitly reloads the current user's profile from the database.
   */
  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    const currentUserId = userRef.current?.id;
    if (!currentUserId) {
      return null;
    }

    setIsLoading(true);
    try {
      return await loadProfile(currentUserId);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [loadProfile]);

  /**
   * Initializes a guest user session with the given display name and avatar key.
   *
   * Invariants:
   * 1. Validates inputs using validateDisplayName and validateAvatarKey.
   * 2. Reuses existing session & profile if already authenticated; does not create a duplicate user.
   * 3. If session exists but profile is missing, attempts to reload profile; if still missing, returns actionable error.
   * 4. Only calls signInAnonymously() when there is no active session.
   * 5. Locks concurrent calls so duplicate anonymous users cannot be created in parallel.
   */
  const initializeGuest = useCallback(
    async (displayName: string, avatarKey: string): Promise<Profile | null> => {
      // 1. Input validation
      const nameResult = validateDisplayName(displayName);
      if (!nameResult.isValid || !nameResult.value) {
        const err = nameResult.error || 'Invalid display name.';
        setError(err);
        return null;
      }

      const avatarResult = validateAvatarKey(avatarKey);
      if (!avatarResult.isValid || !avatarResult.value) {
        const err = avatarResult.error || 'Invalid avatar key.';
        setError(err);
        return null;
      }

      const validName = nameResult.value;
      const validAvatar = avatarResult.value;

      // Prevent concurrent guest initialization calls from creating duplicate anonymous users
      if (activeInitRef.current) {
        return activeInitRef.current;
      }

      const initPromise = (async (): Promise<Profile | null> => {
        setIsLoading(true);
        setError(null);

        try {
          // 2 & 3. Check for existing session
          const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
          if (sessionErr) {
            throw new Error(`Failed to check existing session: ${sessionErr.message}`);
          }

          const existingUser = sessionData.session?.user;

          if (existingUser) {
            // Already authenticated: reuse existing profile if loaded
            if (profileRef.current && userRef.current?.id === existingUser.id) {
              return profileRef.current;
            }

            // Attempt to reload profile for the existing authenticated user
            const existingProfile = await loadProfile(existingUser.id);
            if (existingProfile) {
              return existingProfile;
            }

            // Session exists, but profile could not be loaded: return actionable error, do not create duplicate user
            throw new Error(
              'An active session exists but your profile could not be loaded. Please refresh your browser or try again.'
            );
          }

          // 4. No session exists: create guest session via signInAnonymously with initial metadata
          const { data: authData, error: authErr } = await supabase.auth.signInAnonymously({
            options: {
              data: {
                display_name: validName,
                avatar_key: validAvatar,
              },
            },
          });

          if (authErr) {
            throw new Error(`Guest sign-in failed: ${authErr.message}`);
          }

          const newUser = authData.user;
          if (!newUser) {
            throw new Error('Guest sign-in succeeded but returned no user record.');
          }

          if (isMountedRef.current) {
            setUser(newUser);
            userRef.current = newUser;
          }

          // 5. Load the profile created by handle_new_user trigger
          const newProfile = await loadProfile(newUser.id);
          if (!newProfile) {
            throw new Error('Guest profile could not be loaded after sign-in. Please try again.');
          }

          return newProfile;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : 'An unexpected error occurred during guest initialization.';
          if (isMountedRef.current) {
            setError(message);
          }
          return null;
        } finally {
          activeInitRef.current = null;
          if (isMountedRef.current) {
            setIsLoading(false);
          }
        }
      })();

      activeInitRef.current = initPromise;
      return initPromise;
    },
    [supabase, loadProfile]
  );

  /**
   * Updates display_name and avatar_key for the current authenticated user.
   *
   * Invariants:
   * 1. Requires active authenticated user.
   * 2. Validates inputs using validateDisplayName and validateAvatarKey.
   * 3. Updates only permitted columns (display_name, avatar_key, updated_at).
   * 4. Relies on RLS (profiles_update_own) and column privileges.
   * 5. Preserves previous profile state if update fails.
   */
  const updateProfile = useCallback(
    async (displayName: string, avatarKey: string): Promise<Profile | null> => {
      const currentUser = userRef.current;
      if (!currentUser) {
        const err = 'Cannot update profile: no authenticated user session.';
        setError(err);
        return null;
      }

      // Input validation
      const nameResult = validateDisplayName(displayName);
      if (!nameResult.isValid || !nameResult.value) {
        const err = nameResult.error || 'Invalid display name.';
        setError(err);
        return null;
      }

      const avatarResult = validateAvatarKey(avatarKey);
      if (!avatarResult.isValid || !avatarResult.value) {
        const err = avatarResult.error || 'Invalid avatar key.';
        setError(err);
        return null;
      }

      const validName = nameResult.value;
      const validAvatar = avatarResult.value;

      setIsLoading(true);
      setError(null);

      try {
        const { data, error: updateErr } = await supabase
          .from('profiles')
          .update({
            display_name: validName,
            avatar_key: validAvatar,
            updated_at: new Date().toISOString(),
          })
          .eq('id', currentUser.id)
          .select()
          .single();

        if (updateErr) {
          throw new Error(`Failed to update profile: ${updateErr.message}`);
        }

        if (isMountedRef.current) {
          setProfile(data);
          profileRef.current = data;
          setError(null);
        }

        return data;
      } catch (err: unknown) {
        // Preserve previous profile state on failure
        const message = err instanceof Error ? err.message : 'Failed to update profile.';
        if (isMountedRef.current) {
          setError(message);
        }
        return null;
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [supabase]
  );

  return {
    user,
    profile,
    isLoading,
    error,
    isReady,
    refreshProfile,
    initializeGuest,
    updateProfile,
  };
}
