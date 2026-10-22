import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProfile, type Profile } from '@/lib/hooks/useProfile';
import { createClient } from '@/lib/supabase/client';
import type { User, Session } from '@supabase/supabase-js';

vi.mock('@/lib/supabase/client');

describe('useProfile Hook', () => {
  let mockUnsubscribe: ReturnType<typeof vi.fn>;
  let mockAuthStateChangeCallback: ((event: string, session: Session | null) => void) | null;
  let mockGetSession: ReturnType<typeof vi.fn>;
  let mockSignInAnonymously: ReturnType<typeof vi.fn>;
  let mockSelectMaybeSingle: ReturnType<typeof vi.fn>;
  let mockUpdateSingle: ReturnType<typeof vi.fn>;
  let mockProfilesSelect: ReturnType<typeof vi.fn>;
  let mockProfilesUpdate: ReturnType<typeof vi.fn>;
  let mockEqSelect: ReturnType<typeof vi.fn>;
  let mockEqUpdate: ReturnType<typeof vi.fn>;

  const mockUser: User = {
    id: '11111111-1111-1111-1111-111111111111',
    app_metadata: {},
    user_metadata: { display_name: 'Alex', avatar_key: 'avatar_1' },
    aud: 'authenticated',
    created_at: '2026-10-22T00:00:00.000Z',
    is_anonymous: true,
  } as unknown as User;

  const mockProfile: Profile = {
    id: '11111111-1111-1111-1111-111111111111',
    display_name: 'Alex',
    avatar_key: 'avatar_1',
    is_anonymous: true,
    created_at: '2026-10-22T00:00:00.000Z',
    updated_at: '2026-10-22T00:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockUnsubscribe = vi.fn();
    mockAuthStateChangeCallback = null;

    mockGetSession = vi.fn().mockResolvedValue({
      data: { session: null },
      error: null,
    });

    mockSignInAnonymously = vi.fn().mockResolvedValue({
      data: { user: mockUser },
      error: null,
    });

    mockSelectMaybeSingle = vi.fn().mockResolvedValue({
      data: mockProfile,
      error: null,
    });

    mockEqSelect = vi.fn().mockReturnValue({
      maybeSingle: mockSelectMaybeSingle,
    });

    mockProfilesSelect = vi.fn().mockReturnValue({
      eq: mockEqSelect,
    });

    mockUpdateSingle = vi.fn().mockResolvedValue({
      data: { ...mockProfile, display_name: 'Alex Updated', avatar_key: 'avatar_2' },
      error: null,
    });

    mockEqUpdate = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: mockUpdateSingle,
      }),
    });

    mockProfilesUpdate = vi.fn().mockReturnValue({
      eq: mockEqUpdate,
    });

    const mockSupabase = {
      auth: {
        getSession: mockGetSession,
        signInAnonymously: mockSignInAnonymously,
        onAuthStateChange: vi.fn((callback) => {
          mockAuthStateChangeCallback = callback;
          return {
            data: {
              subscription: {
                unsubscribe: mockUnsubscribe,
              },
            },
          };
        }),
      },
      from: vi.fn((table: string) => {
        if (table === 'profiles') {
          return {
            select: mockProfilesSelect,
            update: mockProfilesUpdate,
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    };

    vi.mocked(createClient).mockReturnValue(mockSupabase as unknown as ReturnType<typeof createClient>);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('initializes without creating a guest user when no session exists on mount', async () => {
    const { result } = renderHook(() => useProfile());

    // Initially loading
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isReady).toBe(false);

    // Wait for initialization to complete
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.isReady).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
    expect(result.current.error).toBeNull();

    // Critical invariant: signInAnonymously must NEVER be called automatically on mount
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
    expect(mockGetSession).toHaveBeenCalledTimes(1);
  });

  it('loads the current user and profile when an existing session is present', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValueOnce({
      data: { session },
      error: null,
    });
    mockSelectMaybeSingle.mockResolvedValueOnce({
      data: mockProfile,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.isReady).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toEqual(mockUser);
    expect(result.current.profile).toEqual(mockProfile);
    expect(result.current.error).toBeNull();

    expect(mockProfilesSelect).toHaveBeenCalledWith('*');
    expect(mockEqSelect).toHaveBeenCalledWith('id', mockUser.id);
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });

  it('does not create another user if session exists but profile query fails or returns missing', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValue({
      data: { session },
      error: null,
    });
    // Profile is missing from database
    mockSelectMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    // Calling initializeGuest on an existing session with missing profile
    let initResult: Profile | null = null;
    await act(async () => {
      initResult = await result.current.initializeGuest('Maya', 'avatar_3');
    });

    expect(initResult).toBeNull();
    expect(result.current.error).toMatch(/active session exists but your profile could not be loaded/i);
    // Crucial: Must NEVER create a second anonymous user when a session is already present
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });

  it('calls signInAnonymously with validated metadata when guest initialization is invoked', async () => {
    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    let createdProfile: Profile | null = null;
    await act(async () => {
      createdProfile = await result.current.initializeGuest('Taylor', 'avatar_4');
    });

    expect(mockSignInAnonymously).toHaveBeenCalledTimes(1);
    expect(mockSignInAnonymously).toHaveBeenCalledWith({
      options: {
        data: {
          display_name: 'Taylor',
          avatar_key: 'avatar_4',
        },
      },
    });

    expect(createdProfile).toEqual(mockProfile);
    expect(result.current.profile).toEqual(mockProfile);
    expect(result.current.user).toEqual(mockUser);
    expect(result.current.error).toBeNull();
  });

  it('rejects invalid display names and avatar keys without calling signInAnonymously', async () => {
    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    // Too short display name
    await act(async () => {
      const res = await result.current.initializeGuest('A', 'avatar_1');
      expect(res).toBeNull();
    });
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/at least 2 characters/i);

    // Unsupported avatar key
    await act(async () => {
      const res = await result.current.initializeGuest('ValidName', 'avatar_7');
      expect(res).toBeNull();
    });
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/one of the supported presets/i);

    // Malformed avatar key
    await act(async () => {
      const res = await result.current.initializeGuest('ValidName', '<script>');
      expect(res).toBeNull();
    });
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });

  it('reuses existing authenticated profile without creating duplicate users', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValue({
      data: { session },
      error: null,
    });
    mockSelectMaybeSingle.mockResolvedValue({
      data: mockProfile,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.profile).toEqual(mockProfile);

    // Call initializeGuest while already authenticated with profile
    let reusedProfile: Profile | null = null;
    await act(async () => {
      reusedProfile = await result.current.initializeGuest('Sam', 'avatar_2');
    });

    expect(reusedProfile).toEqual(mockProfile);
    expect(mockSignInAnonymously).not.toHaveBeenCalled();
  });

  it('prevents concurrent guest initializations from creating duplicate users', async () => {
    let resolveSignIn!: (val: unknown) => void;
    const signInPromise = new Promise((resolve) => {
      resolveSignIn = resolve;
    });
    mockSignInAnonymously.mockReturnValue(signInPromise);

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    // Launch two concurrent initialization requests wrapped in act
    let p1!: Promise<Profile | null>;
    let p2!: Promise<Profile | null>;
    act(() => {
      p1 = result.current.initializeGuest('FirstCall', 'avatar_1');
      p2 = result.current.initializeGuest('SecondCall', 'avatar_2');
    });

    // Allow microtasks (getSession) to execute and reach signInAnonymously
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      resolveSignIn({
        data: { user: mockUser },
        error: null,
      });
      await Promise.all([p1, p2]);
    });

    // signInAnonymously must only be called ONCE
    expect(mockSignInAnonymously).toHaveBeenCalledTimes(1);
    expect(await p1).toEqual(mockProfile);
    expect(await p2).toEqual(mockProfile);
  });

  it('updates profile modifying only permitted columns for the authenticated user', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValue({
      data: { session },
      error: null,
    });
    mockSelectMaybeSingle.mockResolvedValue({
      data: mockProfile,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    const updatedProfileData = {
      ...mockProfile,
      display_name: 'Morgan',
      avatar_key: 'avatar_5',
    };
    mockUpdateSingle.mockResolvedValueOnce({
      data: updatedProfileData,
      error: null,
    });

    let updatedResult: Profile | null = null;
    await act(async () => {
      updatedResult = await result.current.updateProfile('Morgan', 'avatar_5');
    });

    expect(mockProfilesUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        display_name: 'Morgan',
        avatar_key: 'avatar_5',
        updated_at: expect.any(String),
      })
    );

    // Verify protected columns (id, is_anonymous) were NEVER passed to update
    const updateArg = mockProfilesUpdate.mock.calls[0][0];
    expect(updateArg).not.toHaveProperty('id');
    expect(updateArg).not.toHaveProperty('is_anonymous');
    expect(updateArg).not.toHaveProperty('created_at');

    expect(mockEqUpdate).toHaveBeenCalledWith('id', mockUser.id);
    expect(updatedResult).toEqual(updatedProfileData);
    expect(result.current.profile).toEqual(updatedProfileData);
    expect(result.current.error).toBeNull();
  });

  it('fails safely when updateProfile is called without an authenticated session', async () => {
    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.user).toBeNull();

    let res: Profile | null = null;
    await act(async () => {
      res = await result.current.updateProfile('Solo', 'avatar_3');
    });

    expect(res).toBeNull();
    expect(result.current.error).toMatch(/no authenticated user session/i);
    expect(mockProfilesUpdate).not.toHaveBeenCalled();
  });

  it('clears loading state and preserves previous profile when update fails', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValue({
      data: { session },
      error: null,
    });
    mockSelectMaybeSingle.mockResolvedValue({
      data: mockProfile,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    mockUpdateSingle.mockResolvedValueOnce({
      data: null,
      error: { message: 'Database connection dropped.' },
    });

    let updateRes: Profile | null = null;
    await act(async () => {
      updateRes = await result.current.updateProfile('FailedName', 'avatar_6');
    });

    expect(updateRes).toBeNull();
    expect(result.current.error).toMatch(/Database connection dropped/i);
    expect(result.current.isLoading).toBe(false);
    // Preserves previous profile state
    expect(result.current.profile).toEqual(mockProfile);
  });

  it('clears loading state and exposes recoverable error on sign-in failure', async () => {
    mockSignInAnonymously.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'Anonymous auth disabled on server.' },
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    let initRes: Profile | null = null;
    await act(async () => {
      initRes = await result.current.initializeGuest('Casey', 'avatar_2');
    });

    expect(initRes).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toMatch(/Anonymous auth disabled on server/i);
    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
  });

  it('cleans up auth subscription on unmount', async () => {
    const { unmount } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockUnsubscribe).not.toHaveBeenCalled();

    unmount();

    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it('reloads profile when refreshProfile is called', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValue({
      data: { session },
      error: null,
    });
    mockSelectMaybeSingle.mockResolvedValue({
      data: mockProfile,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    const freshProfile = { ...mockProfile, display_name: 'Refreshed Alex' };
    mockSelectMaybeSingle.mockResolvedValueOnce({
      data: freshProfile,
      error: null,
    });

    let refreshed: Profile | null = null;
    await act(async () => {
      refreshed = await result.current.refreshProfile();
    });

    expect(refreshed).toEqual(freshProfile);
    expect(result.current.profile).toEqual(freshProfile);
    expect(result.current.isLoading).toBe(false);
  });

  it('updates state when onAuthStateChange fires SIGNED_OUT', async () => {
    const session = { user: mockUser } as Session;
    mockGetSession.mockResolvedValue({
      data: { session },
      error: null,
    });
    mockSelectMaybeSingle.mockResolvedValue({
      data: mockProfile,
      error: null,
    });

    const { result } = renderHook(() => useProfile());

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.user).toEqual(mockUser);
    expect(result.current.profile).toEqual(mockProfile);

    // Trigger SIGNED_OUT auth state event
    await act(async () => {
      mockAuthStateChangeCallback!('SIGNED_OUT', null);
      await Promise.resolve();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.profile).toBeNull();
  });
});
