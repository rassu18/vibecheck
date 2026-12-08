import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGameRound } from '@/lib/hooks/useGameRound';
import * as firebaseService from '@/lib/firebase/service';
import type { AuthUser, GetRoomGameStateResult } from '@/lib/firebase/types';

vi.mock('@/lib/firebase/service');

describe('useGameRound Hook (Firebase Service Layer)', () => {
  const validGroupId = '11111111-1111-1111-1111-111111111111';
  const otherGroupId = '22222222-2222-2222-2222-222222222222';
  const mockUserId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const targetUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  const mockUser: AuthUser = { uid: mockUserId, isAnonymous: true };

  const mockNoActiveGameState: GetRoomGameStateResult = {
    has_active_game: false,
    group_id: validGroupId,
    is_creator: true,
    final_results: null,
  };

  const mockVotingGameState: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-101',
      round_number: 1,
      category: 'food',
      status: 'voting',
      vote_count: 1,
      started_at: '2026-10-23T10:00:00Z',
      revealed_at: null,
      completed_at: null,
      question: {
        id: 'q_1',
        prompt: 'Who orders takeout while cooking?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: mockUserId,
          display_name: 'Host',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: false,
        },
        {
          user_id: targetUserId,
          display_name: 'Friend',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: true,
        },
      ],
      my_vote_target_id: null,
      results: null,
      winners: [],
    },
  };

  let snapshotCallback: (() => void) | null = null;
  let mockUnsubscribe: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    vi.clearAllMocks();
    snapshotCallback = null;
    mockUnsubscribe = vi.fn();

    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(mockNoActiveGameState);
    vi.mocked(firebaseService.subscribeRoomGame).mockImplementation((_id, cb) => {
      snapshotCallback = cb;
      return () => {
        mockUnsubscribe();
      };
    });
    vi.mocked(firebaseService.startGameRound).mockResolvedValue({
      game_id: 'game-101',
      round_id: 'round-101',
      round_number: 1,
      category: 'food',
      status: 'voting',
      question: mockVotingGameState.has_active_game && mockVotingGameState.round
        ? mockVotingGameState.round.question
        : { id: 'q_1', prompt: 'P', category: 'food', tone: 'playful' },
    });
    vi.mocked(firebaseService.submitClassicVote).mockResolvedValue({
      success: true,
      round_id: 'round-101',
      target_user_id: targetUserId,
    });
    vi.mocked(firebaseService.revealClassicRound).mockResolvedValue({
      success: true,
      round_id: 'round-101',
      status: 'revealed',
      already_revealed: false,
    });
    vi.mocked(firebaseService.endClassicGame).mockResolvedValue({
      success: true,
      game_id: 'game-101',
      status: 'completed',
      reason: 'host_ended',
    });
  });

  it('does not query Firestore when unauthenticated or groupId is invalid', () => {
    renderHook(() => useGameRound('invalid-id', mockUser, false));
    renderHook(() => useGameRound(validGroupId, null, false));
    expect(firebaseService.getRoomGameState).not.toHaveBeenCalled();
  });

  it('fetches game state on mount and subscribes to real-time updates', async () => {
    const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

    await act(async () => {
      await Promise.resolve();
    });

    expect(firebaseService.getRoomGameState).toHaveBeenCalledWith(mockUserId, validGroupId);
    expect(result.current.hasActiveGame).toBe(false);
    expect(result.current.isCreator).toBe(true);
    expect(firebaseService.subscribeRoomGame).toHaveBeenCalledWith(validGroupId, expect.any(Function));
  });

  it('startRound calls startGameRound and refreshes state', async () => {
    const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));
    await act(async () => {
      await Promise.resolve();
    });

    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(mockVotingGameState);

    await act(async () => {
      const res = await result.current.startRound('food');
      expect(res.success).toBe(true);
    });

    expect(firebaseService.startGameRound).toHaveBeenCalledWith(mockUserId, validGroupId, 'food');
    expect(result.current.hasActiveGame).toBe(true);
    expect(result.current.roundStatus).toBe('voting');
  });

  it('submitVote calls submitClassicVote and refreshes state', async () => {
    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(mockVotingGameState);
    const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));
    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      const res = await result.current.submitVote(targetUserId);
      expect(res.success).toBe(true);
    });

    expect(firebaseService.submitClassicVote).toHaveBeenCalledWith(
      mockUserId,
      validGroupId,
      'game-101',
      'round-101',
      targetUserId
    );
  });

  it('revealResults and endGame invoke the corresponding Firebase service methods', async () => {
    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(mockVotingGameState);
    const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));
    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      await result.current.revealResults();
    });
    expect(firebaseService.revealClassicRound).toHaveBeenCalledWith(
      mockUserId,
      validGroupId,
      'game-101',
      'round-101'
    );

    await act(async () => {
      await result.current.endGame();
    });
    expect(firebaseService.endClassicGame).toHaveBeenCalledWith(
      mockUserId,
      validGroupId,
      'game-101'
    );
  });

  it('clears stale state immediately when groupId changes and unsubscribes on unmount', async () => {
    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(mockVotingGameState);
    const { result, rerender, unmount } = renderHook(
      ({ gid }) => useGameRound(gid, mockUser, false),
      { initialProps: { gid: validGroupId } }
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.hasActiveGame).toBe(true);

    rerender({ gid: otherGroupId });
    expect(result.current.hasActiveGame).toBe(false);

    snapshotCallback?.();
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });
});
