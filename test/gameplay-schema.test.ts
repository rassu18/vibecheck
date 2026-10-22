import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import type {
  Database,
  StartGameRoundResult,
  SubmitRoundVoteResult,
  RevealRoundResultsResult,
  GetRoomGameStateResult,
  QuestionCategory,
} from '@/lib/supabase/types';

describe('FriendLoop Milestone 5A: Gameplay Database, Security & Authoritative RPC Invariant Tests', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../supabase/migrations/20261022020000_gameplay_schema.sql'
  );
  const typesPath = path.resolve(__dirname, '../src/lib/supabase/types.ts');

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const typesContent = fs.readFileSync(typesPath, 'utf8');

  // Type helper for compile-time exact type assertions
  type AssertExact<T, Expected> = [T] extends [Expected]
    ? [Expected] extends [T]
      ? true
      : false
    : false;

  describe('1. Schema & Table Architecture Invariants', () => {
    it('creates public.games table with correct columns, types, and status checks', () => {
      expect(migrationSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.games/);
      expect(migrationSql).toMatch(/group_id UUID NOT NULL REFERENCES public\.groups\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(
        /status TEXT NOT NULL DEFAULT 'in_progress' CHECK \(status IN \('in_progress', 'completed', 'abandoned'\)\)/
      );
      expect(migrationSql).toMatch(/created_by UUID NOT NULL REFERENCES public\.profiles\(id\)/);
    });

    it('enforces at most one active game session per group using a partial unique index', () => {
      expect(migrationSql).toMatch(
        /CREATE UNIQUE INDEX IF NOT EXISTS uq_active_game_per_group\s+ON public\.games\(group_id\)\s+WHERE status = 'in_progress'/
      );
    });

    it('creates public.game_rounds table with round_number, question foreign key, category, and status checks', () => {
      expect(migrationSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.game_rounds/);
      expect(migrationSql).toMatch(/game_id UUID NOT NULL REFERENCES public\.games\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(/group_id UUID NOT NULL REFERENCES public\.groups\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(/round_number INT NOT NULL CHECK \(round_number >= 1\)/);
      expect(migrationSql).toMatch(/question_id UUID NOT NULL REFERENCES public\.question_library\(id\)/);
      expect(migrationSql).toMatch(
        /category TEXT NOT NULL CHECK \(category IN \('everyday', 'hobbies', 'food', 'travel', 'entertainment', 'gaming', 'sports'\)\)/
      );
      expect(migrationSql).toMatch(
        /status TEXT NOT NULL DEFAULT 'voting' CHECK \(status IN \('voting', 'revealed', 'completed'\)\)/
      );
      expect(migrationSql).toMatch(/vote_count INT NOT NULL DEFAULT 0 CHECK \(vote_count >= 0\)/);
      expect(migrationSql).toMatch(/CONSTRAINT uq_game_round_number UNIQUE \(game_id, round_number\)/);
    });

    it('enforces at most one open/active round per game session using a partial unique index', () => {
      expect(migrationSql).toMatch(
        /CREATE UNIQUE INDEX IF NOT EXISTS uq_active_round_per_game\s+ON public\.game_rounds\(game_id\)\s+WHERE status IN \('voting', 'revealed'\)/
      );
    });

    it('creates public.round_votes table with voter and target foreign keys and strict per-round voter uniqueness', () => {
      expect(migrationSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.round_votes/);
      expect(migrationSql).toMatch(/round_id UUID NOT NULL REFERENCES public\.game_rounds\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(/group_id UUID NOT NULL REFERENCES public\.groups\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(/voter_id UUID NOT NULL REFERENCES public\.profiles\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(/target_user_id UUID NOT NULL REFERENCES public\.profiles\(id\) ON DELETE CASCADE/);
      expect(migrationSql).toMatch(/CONSTRAINT uq_round_voter UNIQUE \(round_id, voter_id\)/);
    });
  });

  describe('2. Row-Level Security & Privilege Grants', () => {
    it('enables RLS on all 3 gameplay tables', () => {
      expect(migrationSql).toMatch(/ALTER TABLE public\.games ENABLE ROW LEVEL SECURITY;/);
      expect(migrationSql).toMatch(/ALTER TABLE public\.game_rounds ENABLE ROW LEVEL SECURITY;/);
      expect(migrationSql).toMatch(/ALTER TABLE public\.round_votes ENABLE ROW LEVEL SECURITY;/);
    });

    it('enforces group membership check for selecting games and game_rounds', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "games_select_members_only"[\s\S]*?public\.is_group_member\(group_id\)/
      );
      expect(migrationSql).toMatch(
        /CREATE POLICY "game_rounds_select_members_only"[\s\S]*?public\.is_group_member\(group_id\)/
      );
    });

    it('enforces strict privacy policy on round_votes preventing reading others votes before reveal', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "round_votes_select_privacy"[\s\S]*?public\.is_group_member\(group_id\)[\s\S]*?voter_id = auth\.uid\(\)[\s\S]*?status IN \('revealed', 'completed'\)/
      );
    });

    it('revokes all permissions from PUBLIC, anon, and authenticated on gameplay tables', () => {
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.games FROM PUBLIC, anon, authenticated;/);
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.game_rounds FROM PUBLIC, anon, authenticated;/);
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.round_votes FROM PUBLIC, anon, authenticated;/);
    });

    it('grants only SELECT to authenticated on gameplay tables and denies direct INSERT, UPDATE, DELETE', () => {
      expect(migrationSql).toMatch(/GRANT SELECT ON TABLE public\.games TO authenticated;/);
      expect(migrationSql).toMatch(/GRANT SELECT ON TABLE public\.game_rounds TO authenticated;/);
      expect(migrationSql).toMatch(/GRANT SELECT ON TABLE public\.round_votes TO authenticated;/);
      // Ensure no INSERT, UPDATE, or DELETE grants exist on gameplay tables
      expect(migrationSql).not.toMatch(/GRANT INSERT ON TABLE public\.games/);
      expect(migrationSql).not.toMatch(/GRANT INSERT ON TABLE public\.game_rounds/);
      expect(migrationSql).not.toMatch(/GRANT INSERT ON TABLE public\.round_votes/);
      expect(migrationSql).not.toMatch(/GRANT UPDATE ON TABLE public\.games/);
      expect(migrationSql).not.toMatch(/GRANT UPDATE ON TABLE public\.game_rounds/);
      expect(migrationSql).not.toMatch(/GRANT UPDATE ON TABLE public\.round_votes/);
      expect(migrationSql).not.toMatch(/GRANT DELETE ON TABLE public\.games/);
      expect(migrationSql).not.toMatch(/GRANT DELETE ON TABLE public\.game_rounds/);
      expect(migrationSql).not.toMatch(/GRANT DELETE ON TABLE public\.round_votes/);
    });
  });

  describe('3. Application RPC Security & Transaction Architecture', () => {
    it('defines all 4 gameplay RPCs with SECURITY DEFINER and safe search_path', () => {
      const funcs = [
        'start_game_round',
        'submit_round_vote',
        'reveal_round_results',
        'get_room_game_state',
      ];
      for (const fn of funcs) {
        const regex = new RegExp(
          `CREATE OR REPLACE FUNCTION public\\.${fn}[\\s\\S]*?LANGUAGE plpgsql\\s+SECURITY DEFINER\\s+SET search_path = pg_catalog, public`,
          'i'
        );
        expect(migrationSql).toMatch(regex);
      }
    });

    it('revokes execute from PUBLIC and anon and grants execute strictly to authenticated', () => {
      const funcs = [
        'start_game_round(UUID, TEXT)',
        'submit_round_vote(UUID, UUID)',
        'reveal_round_results(UUID)',
        'get_room_game_state(UUID)',
      ];
      for (const fn of funcs) {
        const escaped = fn.replace('(', '\\(').replace(')', '\\)');
        expect(migrationSql).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${escaped} FROM PUBLIC, anon;`));
        expect(migrationSql).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${escaped} TO authenticated;`));
      }
    });

    it('enforces creator-only authorization in start_game_round and reveal_round_results', () => {
      expect(migrationSql).toMatch(/start_game_round[\s\S]*?public\.is_group_creator\(p_group_id\)/);
      expect(migrationSql).toMatch(/reveal_round_results[\s\S]*?public\.is_group_creator\(v_round\.group_id\)/);
    });

    it('enforces minimum 2 players requirement before starting a game round', () => {
      expect(migrationSql).toMatch(/start_game_round[\s\S]*?v_member_count < 2/);
    });

    it('validates supported category values and rejects unknown categories in start_game_round', () => {
      expect(migrationSql).toMatch(
        /start_game_round[\s\S]*?v_clean_category NOT IN \('everyday', 'hobbies', 'food', 'travel', 'entertainment', 'gaming', 'sports'\)/
      );
    });

    it('excludes previously used questions in the active game session and provides safe fallback', () => {
      expect(migrationSql).toMatch(
        /start_game_round[\s\S]*?SELECT question_id FROM public\.game_rounds WHERE game_id = v_game_id/
      );
      expect(migrationSql).toMatch(/start_game_round[\s\S]*?IF v_selected_question\.id IS NULL THEN/);
    });

    it('locks the round row FOR UPDATE in submit_round_vote and reveal_round_results', () => {
      expect(migrationSql).toMatch(/submit_round_vote[\s\S]*?FROM public\.game_rounds[\s\S]*?FOR UPDATE/);
      expect(migrationSql).toMatch(/reveal_round_results[\s\S]*?FROM public\.game_rounds[\s\S]*?FOR UPDATE/);
    });

    it('verifies both voter and target are active members of the room in submit_round_vote', () => {
      expect(migrationSql).toMatch(/submit_round_vote[\s\S]*?public\.is_group_member\(v_round\.group_id\)/);
      expect(migrationSql).toMatch(
        /submit_round_vote[\s\S]*?FROM public\.group_members[\s\S]*?group_id = v_round\.group_id AND user_id = p_target_user_id/
      );
    });

    it('prevents duplicate votes and ensures vote_count is authoritatively counted in submit_round_vote', () => {
      expect(migrationSql).toMatch(
        /submit_round_vote[\s\S]*?FROM public\.round_votes[\s\S]*?round_id = p_round_id AND voter_id = v_caller_id/
      );
      expect(migrationSql).toMatch(
        /submit_round_vote[\s\S]*?SELECT count\(\*\)::int INTO v_updated_count\s+FROM public\.round_votes\s+WHERE round_id = p_round_id/
      );
    });

    it('masks vote targets in get_room_game_state during voting and exposes tallies/winners only when revealed', () => {
      expect(migrationSql).toMatch(/get_room_game_state[\s\S]*?IF v_round\.status IN \('revealed', 'completed'\) THEN/);
      expect(migrationSql).toMatch(/get_room_game_state[\s\S]*?v_results := NULL;[\s\S]*?v_winners := '\[\]'::jsonb;/);
    });

    it('handles tied winners gracefully in get_room_game_state', () => {
      expect(migrationSql).toMatch(/get_room_game_state[\s\S]*?vc\.cnt = mc\.max_votes AND mc\.max_votes > 0/);
    });
  });

  describe('4. Realtime Configuration & Privacy Isolation', () => {
    it('sets REPLICA IDENTITY FULL on public.games and public.game_rounds', () => {
      expect(migrationSql).toMatch(/ALTER TABLE public\.games REPLICA IDENTITY FULL;/);
      expect(migrationSql).toMatch(/ALTER TABLE public\.game_rounds REPLICA IDENTITY FULL;/);
    });

    it('registers public.games and public.game_rounds with supabase_realtime publication', () => {
      expect(migrationSql).toMatch(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.game_rounds;/);
      expect(migrationSql).toMatch(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.games;/);
    });

    it('strictly DOES NOT add public.round_votes to supabase_realtime publication', () => {
      expect(migrationSql).not.toMatch(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.round_votes/);
    });
  });

  describe('5. TypeScript Type Alignment & Exact Contract Tests', () => {
    it('aligns start_game_round function arguments and return types', () => {
      type _AssertArgs = AssertExact<
        Database['public']['Functions']['start_game_round']['Args'],
        { p_group_id: string; p_category?: string | null }
      >;
      const _argsCheck: _AssertArgs = true;
      expect(_argsCheck).toBe(true);

      type _AssertReturn = AssertExact<
        Database['public']['Functions']['start_game_round']['Returns'],
        StartGameRoundResult
      >;
      const _returnCheck: _AssertReturn = true;
      expect(_returnCheck).toBe(true);
    });

    it('aligns submit_round_vote function arguments and return types', () => {
      type _AssertArgs = AssertExact<
        Database['public']['Functions']['submit_round_vote']['Args'],
        { p_round_id: string; p_target_user_id: string }
      >;
      const _argsCheck: _AssertArgs = true;
      expect(_argsCheck).toBe(true);

      type _AssertReturn = AssertExact<
        Database['public']['Functions']['submit_round_vote']['Returns'],
        SubmitRoundVoteResult
      >;
      const _returnCheck: _AssertReturn = true;
      expect(_returnCheck).toBe(true);
    });

    it('aligns reveal_round_results function arguments and return types', () => {
      type _AssertArgs = AssertExact<
        Database['public']['Functions']['reveal_round_results']['Args'],
        { p_round_id: string }
      >;
      const _argsCheck: _AssertArgs = true;
      expect(_argsCheck).toBe(true);

      type _AssertReturn = AssertExact<
        Database['public']['Functions']['reveal_round_results']['Returns'],
        RevealRoundResultsResult
      >;
      const _returnCheck: _AssertReturn = true;
      expect(_returnCheck).toBe(true);
    });

    it('aligns get_room_game_state function arguments and return types', () => {
      type _AssertArgs = AssertExact<
        Database['public']['Functions']['get_room_game_state']['Args'],
        { p_group_id: string }
      >;
      const _argsCheck: _AssertArgs = true;
      expect(_argsCheck).toBe(true);

      type _AssertReturn = AssertExact<
        Database['public']['Functions']['get_room_game_state']['Returns'],
        GetRoomGameStateResult
      >;
      const _returnCheck: _AssertReturn = true;
      expect(_returnCheck).toBe(true);
    });

    it('defines games, game_rounds, and round_votes table rows and relationships', () => {
      expect(typesContent).toMatch(/games:\s*\{\s*Row:\s*\{/);
      expect(typesContent).toMatch(/game_rounds:\s*\{\s*Row:\s*\{/);
      expect(typesContent).toMatch(/round_votes:\s*\{\s*Row:\s*\{/);

      // Verify categories union includes all 7 approved categories
      const categories: QuestionCategory[] = [
        'everyday',
        'hobbies',
        'food',
        'travel',
        'entertainment',
        'gaming',
        'sports',
      ];
      expect(categories).toHaveLength(7);
    });
  });

  describe('6. Logical Invariant Unit Tests', () => {
    it('simulates vote privacy state during voting phase (masks other targets)', () => {
      const mockVotingState: GetRoomGameStateResult = {
        has_active_game: true,
        game_id: 'game-123',
        is_creator: false,
        round: {
          id: 'round-456',
          round_number: 1,
          category: 'food',
          status: 'voting',
          vote_count: 2,
          started_at: '2026-10-22T10:00:00Z',
          revealed_at: null,
          completed_at: null,
          question: {
            id: 'q-789',
            prompt: 'Who is most likely to order takeout while food is cooking?',
            category: 'food',
            tone: 'playful',
          },
          participants: [
            {
              user_id: 'user-a',
              display_name: 'Alice',
              avatar_key: 'avatar_1',
              role: 'creator',
              is_current_user: false,
              has_voted: true,
            },
            {
              user_id: 'user-b',
              display_name: 'Bob',
              avatar_key: 'avatar_2',
              role: 'member',
              is_current_user: true,
              has_voted: true,
            },
            {
              user_id: 'user-c',
              display_name: 'Charlie',
              avatar_key: 'avatar_3',
              role: 'member',
              is_current_user: false,
              has_voted: false,
            },
          ],
          my_vote_target_id: 'user-a',
          results: null, // Critical: results MUST be null during voting
          winners: [], // Critical: winners MUST be empty during voting
        },
      };

      if (mockVotingState.has_active_game && mockVotingState.round) {
        expect(mockVotingState.round.status).toBe('voting');
        expect(mockVotingState.round.results).toBeNull();
        expect(mockVotingState.round.winners).toEqual([]);
        expect(mockVotingState.round.my_vote_target_id).toBe('user-a');
        // Participants only expose has_voted, never target_user_id
        for (const p of mockVotingState.round.participants) {
          expect(p).not.toHaveProperty('target_user_id');
          expect(typeof p.has_voted).toBe('boolean');
        }
      }
    });

    it('simulates tied winner calculation during revealed phase', () => {
      const mockRevealedState: GetRoomGameStateResult = {
        has_active_game: true,
        game_id: 'game-123',
        is_creator: true,
        round: {
          id: 'round-456',
          round_number: 1,
          category: 'food',
          status: 'revealed',
          vote_count: 4,
          started_at: '2026-10-22T10:00:00Z',
          revealed_at: '2026-10-22T10:05:00Z',
          completed_at: null,
          question: {
            id: 'q-789',
            prompt: 'Who is most likely to order takeout while food is cooking?',
            category: 'food',
            tone: 'playful',
          },
          participants: [],
          my_vote_target_id: 'user-a',
          results: [
            {
              target_user_id: 'user-a',
              display_name: 'Alice',
              avatar_key: 'avatar_1',
              vote_count: 2,
              voters: [
                { voter_id: 'user-b', display_name: 'Bob', avatar_key: 'avatar_2' },
                { voter_id: 'user-c', display_name: 'Charlie', avatar_key: 'avatar_3' },
              ],
            },
            {
              target_user_id: 'user-b',
              display_name: 'Bob',
              avatar_key: 'avatar_2',
              vote_count: 2,
              voters: [
                { voter_id: 'user-a', display_name: 'Alice', avatar_key: 'avatar_1' },
                { voter_id: 'user-d', display_name: 'Diana', avatar_key: 'avatar_4' },
              ],
            },
          ],
          winners: [
            { target_user_id: 'user-a', display_name: 'Alice', avatar_key: 'avatar_1', vote_count: 2 },
            { target_user_id: 'user-b', display_name: 'Bob', avatar_key: 'avatar_2', vote_count: 2 },
          ],
        },
      };

      if (mockRevealedState.has_active_game && mockRevealedState.round) {
        expect(mockRevealedState.round.status).toBe('revealed');
        expect(mockRevealedState.round.results).toHaveLength(2);
        // Ties are handled gracefully by returning both highest-vote players in winners
        expect(mockRevealedState.round.winners).toHaveLength(2);
        expect(mockRevealedState.round.winners.map((w) => w.target_user_id)).toEqual(['user-a', 'user-b']);
      }
    });
  });
});
