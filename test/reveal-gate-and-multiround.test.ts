import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGameRound } from '@/lib/hooks/useGameRound';
import * as firebaseService from '@/lib/firebase/service';
import type { AuthUser, GetRoomGameStateResult } from '@/lib/firebase/types';

vi.mock('@/lib/firebase/service');

describe('Reveal Gate & Multi-Round Voting Hook Tests', () => {
  const validGroupId = '11111111-1111-1111-1111-111111111111';
  const hostUserId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const playerTwoId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  const mockHostUser: AuthUser = { uid: hostUserId, isAnonymous: true };

  const round1VotingIncomplete: GetRoomGameStateResult = {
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
          user_id: hostUserId,
          display_name: 'Host',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: true,
        },
        {
          user_id: playerTwoId,
          display_name: 'Friend',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: false,
        },
      ],
      my_vote_target_id: playerTwoId,
      results: null,
      winners: [],
    },
  };

  const round1VotingComplete: GetRoomGameStateResult = {
    ...round1VotingIncomplete,
    round: {
      ...round1VotingIncomplete.round!,
      vote_count: 2,
      participants: round1VotingIncomplete.round!.participants.map((p) => ({
        ...p,
        has_voted: true,
      })),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(firebaseService.subscribeRoomGame).mockReturnValue(vi.fn());
  });

  it('tracks isVotingComplete and unvotedCount accurately before and after all players vote', async () => {
    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(round1VotingIncomplete);
    const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.isVotingComplete).toBe(false);
    expect(result.current.unvotedCount).toBe(1);

    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(round1VotingComplete);
    await act(async () => {
      await result.current.refreshGameState();
    });

    expect(result.current.isVotingComplete).toBe(true);
    expect(result.current.unvotedCount).toBe(0);
  });

  it('surfaces revealClassicRound error when not all players have voted', async () => {
    vi.mocked(firebaseService.getRoomGameState).mockResolvedValue(round1VotingIncomplete);
    vi.mocked(firebaseService.revealClassicRound).mockRejectedValue(
      new Error('All players must vote before revealing results.')
    );

    const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));
    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      const res = await result.current.revealResults();
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/all players must vote/i);
    });
  });
});
