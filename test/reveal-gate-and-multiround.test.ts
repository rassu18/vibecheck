import { describe, it, expect, vi, beforeEach } from 'vitest';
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

describe('FriendLoop Milestone 5E: Reveal Gate & Multi-Round Voting Hook Tests', () => {
  let mockRpc: ReturnType<typeof vi.fn>;
  let mockChannel: ReturnType<typeof vi.fn>;
  let mockRemoveChannel: ReturnType<typeof vi.fn>;
  let mockChannelOn: ReturnType<typeof vi.fn>;
  let mockChannelSubscribe: ReturnType<typeof vi.fn>;

  const validGroupId = '11111111-1111-1111-1111-111111111111';
  const hostUserId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const playerTwoId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  const mockHostUser: User = {
    id: hostUserId,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-10-22T00:00:00.000Z',
  } as User;

  // Round 1 States
  const round1VotingNoVotes: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-101',
      round_number: 1,
      category: 'food',
      status: 'voting',
      vote_count: 0,
      started_at: '2026-10-23T10:00:00Z',
      revealed_at: null,
      completed_at: null,
      question: {
        id: 'q-1',
        prompt: 'Who is most likely to order takeout while food is cooking in the oven?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: hostUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: false,
        },
        {
          user_id: playerTwoId,
          display_name: 'FriendAlex',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: false,
        },
      ],
      my_vote_target_id: null,
      results: null,
      winners: [],
    },
  };

  const round1VotingHostVoted: GetRoomGameStateResult = {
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
        id: 'q-1',
        prompt: 'Who is most likely to order takeout while food is cooking in the oven?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: hostUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: true,
        },
        {
          user_id: playerTwoId,
          display_name: 'FriendAlex',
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

  const round1VotingAllVoted: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-101',
      round_number: 1,
      category: 'food',
      status: 'voting',
      vote_count: 2,
      started_at: '2026-10-23T10:00:00Z',
      revealed_at: null,
      completed_at: null,
      question: {
        id: 'q-1',
        prompt: 'Who is most likely to order takeout while food is cooking in the oven?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: hostUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: true,
        },
        {
          user_id: playerTwoId,
          display_name: 'FriendAlex',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: true,
        },
      ],
      my_vote_target_id: playerTwoId,
      results: null,
      winners: [],
    },
  };

  const round1Revealed: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-101',
      round_number: 1,
      category: 'food',
      status: 'revealed',
      vote_count: 2,
      started_at: '2026-10-23T10:00:00Z',
      revealed_at: '2026-10-23T10:03:00Z',
      completed_at: null,
      question: {
        id: 'q-1',
        prompt: 'Who is most likely to order takeout while food is cooking in the oven?',
        category: 'food',
        tone: 'playful',
      },
      participants: [
        {
          user_id: hostUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: true,
        },
        {
          user_id: playerTwoId,
          display_name: 'FriendAlex',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: true,
        },
      ],
      my_vote_target_id: playerTwoId,
      results: [
        {
          target_user_id: playerTwoId,
          display_name: 'FriendAlex',
          avatar_key: 'avatar_2',
          vote_count: 2,
          voters: [
            { voter_id: hostUserId, display_name: 'HostPlayer', avatar_key: 'avatar_1' },
            { voter_id: playerTwoId, display_name: 'FriendAlex', avatar_key: 'avatar_2' },
          ],
        },
      ],
      winners: [
        {
          target_user_id: playerTwoId,
          display_name: 'FriendAlex',
          avatar_key: 'avatar_2',
          vote_count: 2,
        },
      ],
    },
  };

  // Round 2 States
  const round2VotingClean: GetRoomGameStateResult = {
    has_active_game: true,
    game_id: 'game-101',
    is_creator: true,
    round: {
      id: 'round-202', // Brand new round ID
      round_number: 2,
      category: 'travel',
      status: 'voting',
      vote_count: 0,
      started_at: '2026-10-23T10:05:00Z',
      revealed_at: null,
      completed_at: null,
      question: {
        id: 'q-2',
        prompt: 'Who is most likely to pack three suitcases for a weekend trip?',
        category: 'travel',
        tone: 'playful',
      },
      participants: [
        {
          user_id: hostUserId,
          display_name: 'HostPlayer',
          avatar_key: 'avatar_1',
          role: 'creator',
          is_current_user: true,
          has_voted: false, // Clean state for Round 2
        },
        {
          user_id: playerTwoId,
          display_name: 'FriendAlex',
          avatar_key: 'avatar_2',
          role: 'member',
          is_current_user: false,
          has_voted: false, // Clean state for Round 2
        },
      ],
      my_vote_target_id: null, // Clean state for Round 2
      results: null,
      winners: [],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockRpc = vi.fn();
    mockChannelOn = vi.fn().mockReturnThis();
    mockChannelSubscribe = vi.fn().mockImplementation((cb?: (status: string) => void) => {
      if (cb) cb('SUBSCRIBED');
      return { unsubscribe: vi.fn() };
    });
    mockRemoveChannel = vi.fn().mockResolvedValue('ok');

    mockChannel = vi.fn().mockReturnValue({
      on: mockChannelOn,
      subscribe: mockChannelSubscribe,
    });

    vi.mocked(createClient).mockReturnValue({
      rpc: mockRpc,
      channel: mockChannel,
      removeChannel: mockRemoveChannel,
    } as unknown as ReturnType<typeof createClient>);
  });

  describe('1. Reveal Gate Invariants', () => {
    it('reports isVotingComplete = false and unvotedCount = 2 when zero votes are recorded', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: round1VotingNoVotes, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));
      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.isVotingComplete).toBe(false);
      expect(result.current.unvotedCount).toBe(2);
      expect(result.current.voteCount).toBe(0);
    });

    it('rejects reveal attempt on the server when not all eligible players have voted', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: round1VotingHostVoted, error: null });
        }
        if (fn === 'reveal_round_results') {
          return Promise.resolve({
            data: null,
            error: {
              message: 'Cannot reveal results until all 2 eligible players have voted (1 remaining)',
              code: '22000',
            },
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));
      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.isVotingComplete).toBe(false);
      expect(result.current.unvotedCount).toBe(1);

      let revealRes: { success: boolean; error?: string } = { success: true };
      await act(async () => {
        revealRes = await result.current.revealResults();
      });

      expect(revealRes.success).toBe(false);
      expect(revealRes.error).toContain('1 remaining');
      expect(result.current.actionError).toContain('1 remaining');
      expect(result.current.roundStatus).toBe('voting');
      expect(result.current.results).toBeNull();
    });

    it('allows reveal when all eligible players have voted and transitions to revealed', async () => {
      let currentState = round1VotingAllVoted;
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: currentState, error: null });
        }
        if (fn === 'reveal_round_results') {
          currentState = round1Revealed;
          const res: RevealRoundResultsResult = {
            success: true,
            round_id: 'round-101',
            status: 'revealed',
            already_revealed: false,
            vote_count: 2,
            eligible_voters: 2,
          };
          return Promise.resolve({ data: res, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));
      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.isVotingComplete).toBe(true);
      expect(result.current.unvotedCount).toBe(0);

      let revealRes: { success: boolean; error?: string } = { success: false };
      await act(async () => {
        revealRes = await result.current.revealResults();
      });

      expect(revealRes.success).toBe(true);
      expect(result.current.roundStatus).toBe('revealed');
      expect(result.current.results).toHaveLength(1);
      expect(result.current.winners).toHaveLength(1);
    });
  });

  describe('2. Multi-Round Voting Lifecycle Invariants (Bug 2 Fix)', () => {
    it('cleans up vote lock and resets hasVoted to false when round advances from Round 1 to Round 2', async () => {
      let currentState: GetRoomGameStateResult = round1VotingNoVotes;

      mockRpc.mockImplementation((fn: string, args: Record<string, unknown>) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: currentState, error: null });
        }
        if (fn === 'submit_round_vote') {
          const res: SubmitRoundVoteResult = {
            success: true,
            round_id: args.p_round_id as string,
            target_user_id: args.p_target_user_id as string,
          };
          // Server updates host's vote
          if (args.p_round_id === 'round-101') {
            currentState = round1VotingHostVoted;
          }
          return Promise.resolve({ data: res, error: null });
        }
        if (fn === 'start_game_round') {
          currentState = round2VotingClean;
          const res: StartGameRoundResult = {
            game_id: 'game-101',
            round_id: 'round-202',
            round_number: 2,
            category: 'travel',
            status: 'voting',
            question: round2VotingClean.round!.question,
          };
          return Promise.resolve({ data: res, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));
      await act(async () => {
        await Promise.resolve();
      });

      // 1. Initial Round 1 state: clean, not voted
      expect(result.current.round?.id).toBe('round-101');
      expect(result.current.hasVoted).toBe(false);
      expect(result.current.myVoteTargetId).toBeNull();

      // 2. Host submits vote in Round 1
      await act(async () => {
        const voteRes = await result.current.submitVote(playerTwoId);
        expect(voteRes.success).toBe(true);
      });

      // Round 1 vote is now locked
      expect(result.current.hasVoted).toBe(true);
      expect(result.current.myVoteTargetId).toBe(playerTwoId);

      // 3. Second vote in Round 1 is blocked
      await act(async () => {
        const secondVoteRes = await result.current.submitVote(hostUserId);
        expect(secondVoteRes.success).toBe(false);
        expect(secondVoteRes.error).toContain('already voted');
      });

      // 4. Host advances to Round 2
      await act(async () => {
        const advanceRes = await result.current.startRound('travel');
        expect(advanceRes.success).toBe(true);
      });

      // 5. CRITICAL VERIFICATION: Round 2 starts completely clean!
      expect(result.current.round?.id).toBe('round-202');
      expect(result.current.round?.round_number).toBe(2);
      expect(result.current.roundStatus).toBe('voting');
      expect(result.current.hasVoted).toBe(false); // MUST be false in Round 2!
      expect(result.current.myVoteTargetId).toBeNull(); // MUST be null in Round 2!
      expect(result.current.actionError).toBeNull();

      // 6. Player can now successfully submit a new vote in Round 2
      let round2VoteRes: { success: boolean; error?: string } = { success: false };
      await act(async () => {
        round2VoteRes = await result.current.submitVote(hostUserId); // Voting for self in Round 2
      });

      expect(round2VoteRes.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith('submit_round_vote', {
        p_round_id: 'round-202', // Scoped to Round 2 ID
        p_target_user_id: hostUserId,
      });

      // Round 2 vote is now locked
      expect(result.current.hasVoted).toBe(true);
      expect(result.current.myVoteTargetId).toBe(hostUserId);

      // Second vote in Round 2 is blocked
      await act(async () => {
        const dupVoteRes = await result.current.submitVote(playerTwoId);
        expect(dupVoteRes.success).toBe(false);
        expect(dupVoteRes.error).toContain('already voted');
      });
    });

    it('does not lock vote if vote submission RPC fails with an error', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          return Promise.resolve({ data: round2VotingClean, error: null });
        }
        if (fn === 'submit_round_vote') {
          return Promise.resolve({
            data: null,
            error: { message: 'Database connection timeout' },
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));
      await act(async () => {
        await Promise.resolve();
      });

      expect(result.current.hasVoted).toBe(false);

      await act(async () => {
        const res = await result.current.submitVote(playerTwoId);
        expect(res.success).toBe(false);
        expect(res.error).toBe('Database connection timeout');
      });

      // Must remain unlocked so the player can retry
      expect(result.current.hasVoted).toBe(false);
      expect(result.current.myVoteTargetId).toBeNull();
      expect(result.current.actionError).toBe('Database connection timeout');
    });

    it('discards delayed out-of-order Round 1 responses when Round 2 has already loaded', async () => {
      let resolveRound1Fetch: ((val: unknown) => void) | null = null;
      let callCount = 0;

      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_room_game_state') {
          callCount++;
          if (callCount === 1) {
            // First call will be slow/delayed
            return new Promise((resolve) => {
              resolveRound1Fetch = resolve;
            });
          }
          // Subsequent calls resolve immediately with Round 2 state
          return Promise.resolve({ data: round2VotingClean, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      const { result } = renderHook(() => useGameRound(validGroupId, mockHostUser, false));

      // Trigger second fetch (e.g. Round 2 transition or explicit refresh)
      await act(async () => {
        void result.current.refreshGameState();
      });

      expect(result.current.round?.id).toBe('round-202');

      // Now slowly resolve the first call with Round 1 state
      await act(async () => {
        if (resolveRound1Fetch) {
          resolveRound1Fetch({ data: round1VotingHostVoted, error: null });
        }
        await Promise.resolve();
      });

      // Stale Round 1 response MUST NOT overwrite fresh Round 2 state
      expect(result.current.round?.id).toBe('round-202');
      expect(result.current.hasVoted).toBe(false);
    });
  });
});
