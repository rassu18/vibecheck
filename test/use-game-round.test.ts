import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { User } from '@supabase/supabase-js';
import { useGameRound } from '@/lib/hooks/useGameRound';
import { createClient } from '@/lib/supabase/client';
import type {
  GetRoomGameStateResult,
  StartGameRoundResult,
  SubmitRoundVoteResult,
  RevealRoundResultsResult,
} from '@/lib/supabase/types';

vi.mock('@/lib/supabase/client');

describe('useGameRound Hook (Milestone 5B)', () => {
  let mockRpc: ReturnType<typeof vi.fn>;
  let mockFrom: ReturnType<typeof vi.fn>;
  let mockChannel: ReturnType<typeof vi.fn>;
  let mockRemoveChannel: ReturnType<typeof vi.fn>;
  let mockChannelOn: ReturnType<typeof vi.fn>;
  let mockChannelSubscribe: ReturnType<typeof vi.fn>;
  let channelListeners: Map<string, (payload: unknown) => void>;
  let activeStatusCallback: ((status: string) => void) | null = null;

  const validGroupId = '11111111-1111-1111-1111-111111111111';
  const otherGroupId = '22222222-2222-2222-2222-222222222222';
  const mockUserId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const targetUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  const mockUser: User = {
    id: mockUserId,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-10-22T00:00:00.000Z',
  } as User;

  const mockNoActiveGameState: GetRoomGameStateResult = {
    has_active_game: false,
    group_id: validGroupId,
    is_creator: false,
  };

  const mockVotingGameState: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-202',
      round_number: 1,
      category: 'food',
      status: 'voting',
      vote_count: 1,
      started_at: '2026-10-22T10:00:00Z',
      revealed_at: null,
      completed_at: null,
      question: {
        id: 'q-303',
        prompt: 'Who is most likely to order takeout while food is cooking?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: mockUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: false,
        },
        {
          user_id: targetUserId,
          display_name: 'FriendPlayer',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: true,
        },
      ],
      my_vote_target_id: null,
      results: null, // Strictly null during voting
      winners: [], // Strictly empty during voting
    },
  };

  const mockRevealedGameState: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-202',
      round_number: 1,
      category: 'food',
      status: 'revealed',
      vote_count: 2,
      started_at: '2026-10-22T10:00:00Z',
      revealed_at: '2026-10-22T10:05:00Z',
      completed_at: null,
      question: {
        id: 'q-303',
        prompt: 'Who is most likely to order takeout while food is cooking?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: mockUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: true,
        },
        {
          user_id: targetUserId,
          display_name: 'FriendPlayer',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: true,
        },
      ],
      my_vote_target_id: targetUserId,
      results: [
        {
          target_user_id: targetUserId,
          display_name: 'FriendPlayer',
          avatar_key: 'avatar_2',
          vote_count: 2,
          voters: [
            { voter_id: mockUserId, display_name: 'HostPlayer', avatar_key: 'avatar_1' },
            { voter_id: targetUserId, display_name: 'FriendPlayer', avatar_key: 'avatar_2' },
          ],
        },
      ],
      winners: [
        {
          target_user_id: targetUserId,
          display_name: 'FriendPlayer',
          avatar_key: 'avatar_2',
          vote_count: 2,
        },
      ],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();

    channelListeners = new Map();
    activeStatusCallback = null;

    mockRpc = vi.fn().mockImplementation((fnName: string) => {
      if (fnName === 'get_room_game_state') {
        return Promise.resolve({ data: mockNoActiveGameState, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    mockFrom = vi.fn();

    mockChannelOn = vi.fn().mockImplementation(
      (type: string, filterConfig: { table: string }, callback: (payload: unknown) => void) => {
        channelListeners.set(filterConfig.table, callback);
        return mockChannelObj;
      }
    );

    mockChannelSubscribe = vi.fn().mockImplementation((callback: (status: string) => void) => {
      activeStatusCallback = callback;
      if (typeof callback === 'function') {
        callback('SUBSCRIBED');
      }
      return mockChannelObj;
    });

    const mockChannelObj = {
      on: mockChannelOn,
      subscribe: mockChannelSubscribe,
    };

    mockChannel = vi.fn().mockReturnValue(mockChannelObj);
    mockRemoveChannel = vi.fn().mockResolvedValue('ok');

    vi.mocked(createClient).mockReturnValue({
      rpc: mockRpc,
      from: mockFrom,
      channel: mockChannel,
      removeChannel: mockRemoveChannel,
    } as unknown as ReturnType<typeof createClient>);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('1. Parameter Validation & Access Guards', () => {
    it('does not issue queries if groupId is invalid UUID format', async () => {
      const { result } = renderHook(() => useGameRound('invalid-uuid', mockUser, false));

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result.current.isLoading).toBe(false);
      expect(result.current.hasActiveGame).toBe(false);
      expect(result.current.realtimeStatus).toBe('disconnected');
    });

    it('does not issue queries while auth is loading', async () => {
      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, true));

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result.current.hasActiveGame).toBe(false);
    });

    it('does not issue queries if user is unauthenticated (null)', async () => {
      const { result } = renderHook(() => useGameRound(validGroupId, null, false));

      expect(mockRpc).not.toHaveBeenCalled();
      expect(result.current.isLoading).toBe(false);
      expect(result.current.realtimeStatus).toBe('disconnected');
    });
  });

  describe('2. State Loading & Authoritative Representation', () => {
    it('loads and represents no-active-game state', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockNoActiveGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(mockRpc).toHaveBeenCalledWith('get_room_game_state', { p_group_id: validGroupId });
      expect(result.current.hasActiveGame).toBe(false);
      expect(result.current.gameId).toBeNull();
      expect(result.current.round).toBeNull();
      expect(result.current.roundStatus).toBe('idle');
      expect(result.current.question).toBeNull();
      expect(result.current.participants).toEqual([]);
      expect(result.current.myVoteTargetId).toBeNull();
      expect(result.current.hasVoted).toBe(false);
      expect(result.current.results).toBeNull();
      expect(result.current.winners).toEqual([]);
      expect(result.current.voteCount).toBe(0);
      expect(result.current.isCreator).toBe(false);
    });

    it('correctly sets isCreator to true in no-active-game response when user is room creator', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({
            data: {
              has_active_game: false,
              group_id: validGroupId,
              is_creator: true,
              final_results: null,
            },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.hasActiveGame).toBe(false);
      expect(result.current.isCreator).toBe(true);
    });

    it('loads active voting round and masks foreign vote targets', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.hasActiveGame).toBe(true);
      expect(result.current.gameId).toBe('game-101');
      expect(result.current.isCreator).toBe(true);
      expect(result.current.roundStatus).toBe('voting');
      expect(result.current.question?.prompt).toBe(
        'Who is most likely to order takeout while food is cooking?'
      );
      expect(result.current.participants).toHaveLength(2);
      expect(result.current.voteCount).toBe(1);
      expect(result.current.totalEligibleVoters).toBe(2);
      expect(result.current.hasVoted).toBe(false);

      // Privacy verification: results null and winners empty
      expect(result.current.results).toBeNull();
      expect(result.current.winners).toEqual([]);

      // Participants expose has_voted boolean, never target identities
      for (const p of result.current.participants) {
        expect(p).not.toHaveProperty('target_user_id');
        expect(typeof p.has_voted).toBe('boolean');
      }
    });

    it('handles get_room_game_state RPC error gracefully', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: null, error: { message: 'Database connection failed' } });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.error).toBe('Database connection failed');
      expect(result.current.hasActiveGame).toBe(false);
    });
  });

  describe('3. startRound RPC Action', () => {
    it('successfully starts a round with category selection', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'start_game_round') {
          const res: StartGameRoundResult = {
            game_id: 'game-101',
            round_id: 'round-202',
            round_number: 1,
            category: 'food',
            status: 'voting',
            question: {
              id: 'q-303',
              prompt: 'Who is most likely to order takeout?',
              category: 'food',
              tone: 'playful',
            },
          };
          return Promise.resolve({ data: res, error: null });
        }
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      let callResult: { success: boolean; error?: string } = { success: false };
      await act(async () => {
        callResult = await result.current.startRound('food');
      });

      expect(callResult.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith('start_game_round', {
        p_group_id: validGroupId,
        p_category: 'food',
      });
      expect(result.current.isStartingRound).toBe(false);
      expect(result.current.actionError).toBeNull();
      expect(result.current.hasActiveGame).toBe(true);
    });

    it('passes null category when "all" or omitted is provided', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'start_game_round') {
          return Promise.resolve({ data: {}, error: null });
        }
        return Promise.resolve({ data: mockVotingGameState, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      await act(async () => {
        await result.current.startRound('all');
      });

      expect(mockRpc).toHaveBeenCalledWith('start_game_round', {
        p_group_id: validGroupId,
        p_category: null,
      });
    });

    it('captures RPC permission failure in actionError and allows dismissing', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'start_game_round') {
          return Promise.resolve({
            data: null,
            error: { message: 'Only the room creator can start a game or round' },
          });
        }
        return Promise.resolve({ data: mockNoActiveGameState, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      let callResult: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        callResult = await result.current.startRound('food');
      });

      expect(callResult.success).toBe(false);
      expect(callResult.error).toBe('Only the room creator can start a game or round');
      expect(result.current.actionError).toBe('Only the room creator can start a game or round');

      // Dismiss action error
      act(() => {
        result.current.clearActionError();
      });
      expect(result.current.actionError).toBeNull();
    });

    it('prevents concurrent startRound calls while inflight', async () => {
      let resolveStart: (val: unknown) => void = () => {};
      const startPromise = new Promise((res) => {
        resolveStart = res;
      });

      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'start_game_round') {
          return startPromise;
        }
        return Promise.resolve({ data: mockNoActiveGameState, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      let firstPromise: Promise<{ success: boolean; error?: string }>;
      act(() => {
        firstPromise = result.current.startRound('food');
      });

      expect(result.current.isStartingRound).toBe(true);

      // Concurrent invocation
      let secondResult: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        secondResult = await result.current.startRound('food');
      });

      expect(secondResult.success).toBe(false);
      expect(secondResult.error).toBe('A round start request is already in progress.');

      // Resolve first
      await act(async () => {
        resolveStart({ data: {}, error: null });
        await firstPromise;
      });

      expect(result.current.isStartingRound).toBe(false);
    });
  });

  describe('4. submitVote RPC Action & Duplicate Vote Prevention', () => {
    it('successfully submits a vote and updates local vote target state', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        if (fn === 'submit_round_vote') {
          const res: SubmitRoundVoteResult = {
            success: true,
            round_id: 'round-202',
            target_user_id: targetUserId,
          };
          return Promise.resolve({ data: res, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.hasVoted).toBe(false);

      let voteResult: { success: boolean; error?: string } = { success: false };
      await act(async () => {
        voteResult = await result.current.submitVote(targetUserId);
      });

      expect(voteResult.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith('submit_round_vote', {
        p_round_id: 'round-202',
        p_target_user_id: targetUserId,
      });
      expect(result.current.myVoteTargetId).toBe(targetUserId);
      expect(result.current.hasVoted).toBe(true);
      expect(result.current.isSubmittingVote).toBe(false);
    });

    it('prevents submitting vote if already voted', async () => {
      const alreadyVotedState: GetRoomGameStateResult = {
        ...mockVotingGameState,
        round: {
          ...mockVotingGameState.round!,
          my_vote_target_id: targetUserId,
        },
      };

      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: alreadyVotedState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.hasVoted).toBe(true);

      let voteResult: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        voteResult = await result.current.submitVote(targetUserId);
      });

      expect(voteResult.success).toBe(false);
      expect(voteResult.error).toBe('You have already voted in this round. Votes are final.');
      expect(mockRpc).not.toHaveBeenCalledWith('submit_round_vote', expect.anything());
    });

    it('rejects voting if voting is closed for the round', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockRevealedGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      let voteResult: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        voteResult = await result.current.submitVote(targetUserId);
      });

      expect(voteResult.success).toBe(false);
      expect(voteResult.error).toBe('Voting is closed for this round.');
    });

    it('handles RPC duplicate vote error from server (code 23505)', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        if (fn === 'submit_round_vote') {
          return Promise.resolve({
            data: null,
            error: { message: 'You have already voted in this round. Votes are final and cannot be changed.' },
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      let voteResult: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        voteResult = await result.current.submitVote(targetUserId);
      });

      expect(voteResult.success).toBe(false);
      expect(result.current.actionError).toBe(
        'You have already voted in this round. Votes are final and cannot be changed.'
      );
    });
  });

  describe('5. revealResults Action & Result State', () => {
    it('reveals round results and exposes full tallies and winners', async () => {
      let isRevealed = false;
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({
            data: isRevealed ? mockRevealedGameState : mockVotingGameState,
            error: null,
          });
        }
        if (fn === 'reveal_round_results') {
          isRevealed = true;
          const res: RevealRoundResultsResult = {
            success: true,
            round_id: 'round-202',
            status: 'revealed',
            already_revealed: false,
          };
          return Promise.resolve({ data: res, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.roundStatus).toBe('voting');
      expect(result.current.results).toBeNull();

      let revealResult: { success: boolean; error?: string } = { success: false };
      await act(async () => {
        revealResult = await result.current.revealResults();
      });

      expect(revealResult.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith('reveal_round_results', {
        p_round_id: 'round-202',
      });
      expect(result.current.roundStatus).toBe('revealed');
      expect(result.current.results).toHaveLength(1);
      expect(result.current.results?.[0].target_user_id).toBe(targetUserId);
      expect(result.current.results?.[0].vote_count).toBe(2);
      expect(result.current.winners).toHaveLength(1);
      expect(result.current.winners[0].target_user_id).toBe(targetUserId);
    });

    it('fails clearly if a non-creator attempts to reveal results', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        if (fn === 'reveal_round_results') {
          return Promise.resolve({
            data: null,
            error: { message: 'Only the room creator can reveal round results' },
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      let revealResult: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        revealResult = await result.current.revealResults();
      });

      expect(revealResult.success).toBe(false);
      expect(revealResult.error).toBe('Only the room creator can reveal round results');
      expect(result.current.actionError).toBe('Only the room creator can reveal round results');
    });
  });

  describe('6. Realtime Architecture, Event Debouncing & Privacy Isolation', () => {
    it('subscribes strictly to game_rounds and games; NEVER round_votes', async () => {
      renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      expect(mockChannel).toHaveBeenCalledWith(`room-game:${validGroupId}`);
      expect(channelListeners.has('game_rounds')).toBe(true);
      expect(channelListeners.has('games')).toBe(true);

      // CRITICAL PRIVACY INVARIANT: round_votes must never be registered in channel listeners
      expect(channelListeners.has('round_votes')).toBe(false);
    });

    it('triggers debounced authoritative refetch upon game_rounds change signal', async () => {
      let callCount = 0;
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          callCount++;
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      const initialCalls = callCount;

      // Simulate Realtime change event on game_rounds
      const gameRoundsCallback = channelListeners.get('game_rounds');
      expect(gameRoundsCallback).toBeDefined();

      act(() => {
        gameRoundsCallback!({ eventType: 'UPDATE' });
      });

      // Debounce window (200ms) has not passed yet
      expect(callCount).toBe(initialCalls);

      // Fast-forward debounce timer
      await act(async () => {
        vi.advanceTimersByTime(250);
        await Promise.resolve();
      });

      expect(callCount).toBe(initialCalls + 1);
    });

    it('debounces rapid bursts of Realtime events into a single authoritative refetch', async () => {
      let callCount = 0;
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          callCount++;
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      const initialCalls = callCount;
      const gameRoundsCallback = channelListeners.get('game_rounds');

      // Fire 4 rapid events within 100ms
      act(() => {
        gameRoundsCallback!({ eventType: 'UPDATE' });
        vi.advanceTimersByTime(50);
        gameRoundsCallback!({ eventType: 'UPDATE' });
        vi.advanceTimersByTime(50);
        gameRoundsCallback!({ eventType: 'UPDATE' });
        vi.advanceTimersByTime(50);
        gameRoundsCallback!({ eventType: 'UPDATE' });
      });

      // Complete the debounce period
      await act(async () => {
        vi.advanceTimersByTime(250);
        await Promise.resolve();
      });

      // Exactly 1 additional fetch occurred despite 4 events
      expect(callCount).toBe(initialCalls + 1);
    });

    it('reconnects authoritatively when Realtime status transitions to SUBSCRIBED', async () => {
      let callCount = 0;
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          callCount++;
          return Promise.resolve({ data: mockVotingGameState, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      const initialCalls = callCount;

      // Simulate channel connection drop to TIMED_OUT
      act(() => {
        if (activeStatusCallback) {
          activeStatusCallback('TIMED_OUT');
        }
      });

      expect(result.current.realtimeStatus).toBe('degraded');

      // Simulate reconnect back to SUBSCRIBED
      await act(async () => {
        if (activeStatusCallback) {
          activeStatusCallback('SUBSCRIBED');
        }
        await Promise.resolve();
      });

      expect(result.current.realtimeStatus).toBe('connected');
      expect(callCount).toBe(initialCalls + 1);
    });

    it('cleans up channel subscription on unmount', async () => {
      const { unmount } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      await act(async () => {
        await Promise.resolve();
      });

      unmount();

      expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
    });

    it('resets state and switches channel subscription when groupId changes', async () => {
      const { result, rerender } = renderHook(
        ({ gId }) => useGameRound(gId, mockUser, false),
        { initialProps: { gId: validGroupId } }
      );

      await act(async () => {
        await Promise.resolve();
      });

      expect(mockChannel).toHaveBeenCalledWith(`room-game:${validGroupId}`);

      // Change groupId
      await act(async () => {
        rerender({ gId: otherGroupId });
        await Promise.resolve();
      });

      expect(mockRemoveChannel).toHaveBeenCalled();
      expect(mockChannel).toHaveBeenCalledWith(`room-game:${otherGroupId}`);
      expect(result.current.hasActiveGame).toBe(false);
    });
  });

  describe('7. Stale Response & Race Condition Protection', () => {
    it('discards out-of-order stale responses', async () => {
      let resolveFirst: (val: unknown) => void = () => {};
      let resolveSecond: (val: unknown) => void = () => {};

      const firstPromise = new Promise((res) => {
        resolveFirst = res;
      });
      const secondPromise = new Promise((res) => {
        resolveSecond = res;
      });

      let reqCount = 0;
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          reqCount++;
          if (reqCount === 1) return firstPromise;
          if (reqCount === 2) return secondPromise;
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockUser, false));

      // Trigger request 1 (initial load)
      await act(async () => {
        await Promise.resolve();
      });

      // Trigger request 2 (manual refresh while 1 is still pending)
      act(() => {
        void result.current.refreshGameState();
      });

      // Request 2 completes first with revealed state
      await act(async () => {
        resolveSecond({ data: mockRevealedGameState, error: null });
        await Promise.resolve();
      });

      expect(result.current.roundStatus).toBe('revealed');

      // Request 1 completes later with older voting state
      await act(async () => {
        resolveFirst({ data: mockVotingGameState, error: null });
        await Promise.resolve();
      });

      // State remains revealed! Out-of-order voting response was discarded
      expect(result.current.roundStatus).toBe('revealed');
    });
  });
});
