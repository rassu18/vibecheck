import { vi, describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProfile, type Profile } from '@/lib/hooks/useProfile';
import * as firebaseService from '@/lib/firebase/service';
import type { AuthUser } from '@/lib/firebase/types';

vi.mock('@/lib/firebase/service');

describe('useProfile Hook', () => {
  let authCallback: ((user: AuthUser | null) => void) | null = null;
  let mockUnsubscribe: ReturnType<typeof vi.fn<() => void>>;

  const mockUser: AuthUser = {
    uid: '11111111-1111-1111-1111-111111111111',
    isAnonymous: true,
  };

  const mockProfile: Profile = {
    id: '11111111-1111-1111-1111-111111111111',
    display_name: 'Alex',
    avatar_key: 'avatar_1',
    is_anonymous: true,
    coins: 100,
    current_streak: 1,
    longest_streak: 1,
    created_at: '2026-10-22T00:00:00.000Z',
    updated_at: '2026-10-22T00:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    authCallback = null;
    mockUnsubscribe = vi.fn();

    vi.mocked(firebaseService.subscribeAuthState).mockImplementation((cb) => {
      authCallback = cb;
      cb(null);
      return () => {
        mockUnsubscribe();
      };
    });
    vi.mocked(firebaseService.signInAnon).mockResolvedValue(mockUser);
    vi.mocked(firebaseService.getUserProfile).mockResolvedValue(null);
    vi.mocked(firebaseService.upsertUserProfile).mockResolvedValue(mockProfile);
  });

  it('does NOT sign in anonymously on mount when no session exists', () => {
    const { result } = renderHook(() => useProfile());
    expect(firebaseService.signInAnon).not.toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
    expect(result.current.isReady).toBe(true);
  });

  it('loads profile automatically when auth state emits a signed-in user', async () => {
    vi.mocked(firebaseService.getUserProfile).mockResolvedValue(mockProfile);
    const { result } = renderHook(() => useProfile());

    await act(async () => {
      authCallback?.(mockUser);
    });

    expect(firebaseService.getUserProfile).toHaveBeenCalledWith(mockUser.uid);
    expect(result.current.user).toEqual(mockUser);
    expect(result.current.profile).toEqual(mockProfile);
  });

  it('initializeGuest signs in anonymously once and creates profile', async () => {
    const { result } = renderHook(() => useProfile());

    let created: Profile | null = null;
    await act(async () => {
      created = await result.current.initializeGuest('Alex', 'avatar_1');
    });

    expect(firebaseService.signInAnon).toHaveBeenCalledTimes(1);
    expect(firebaseService.upsertUserProfile).toHaveBeenCalledWith(
      mockUser.uid,
      'Alex',
      'avatar_1',
      true
    );
    expect(created).toEqual(mockProfile);
    expect(result.current.profile).toEqual(mockProfile);
  });

  it('initializeGuest rejects invalid display names without calling Firebase', async () => {
    const { result } = renderHook(() => useProfile());

    await expect(
      act(async () => {
        await result.current.initializeGuest('A', 'avatar_1');
      })
    ).rejects.toThrow();

    expect(firebaseService.signInAnon).not.toHaveBeenCalled();
    expect(firebaseService.upsertUserProfile).not.toHaveBeenCalled();
  });

  it('updateProfile updates existing user profile without creating a new anon user', async () => {
    const updatedProfile = { ...mockProfile, display_name: 'AlexUpdated' };
    vi.mocked(firebaseService.getUserProfile).mockResolvedValue(mockProfile);
    vi.mocked(firebaseService.upsertUserProfile).mockResolvedValue(updatedProfile);

    const { result } = renderHook(() => useProfile());
    await act(async () => {
      authCallback?.(mockUser);
    });

    await act(async () => {
      await result.current.updateProfile('AlexUpdated', 'avatar_1');
    });

    expect(firebaseService.signInAnon).not.toHaveBeenCalled();
    expect(firebaseService.upsertUserProfile).toHaveBeenCalledWith(
      mockUser.uid,
      'AlexUpdated',
      'avatar_1',
      false
    );
    expect(result.current.profile?.display_name).toBe('AlexUpdated');
  });

  it('unsubscribes from auth listener on unmount', () => {
    const { unmount } = renderHook(() => useProfile());
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });
});
