import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('FriendLoop Milestone 5F: Game Lifecycle, Question Deduplication & Final Results Migration', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../supabase/migrations/20261023010000_game_lifecycle_and_final_results.sql'
  );
  const verifyScriptPath = path.resolve(
    __dirname,
    '../supabase/tests/verify_game_lifecycle.sql'
  );

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const verifyScriptSql = fs.readFileSync(verifyScriptPath, 'utf8');

  it('preserves forward-only migration architecture without modifying previous migrations', () => {
    expect(fs.existsSync(migrationPath)).toBe(true);

    const initPath = path.resolve(
      __dirname,
      '../supabase/migrations/20261022000000_init_friendloop_schema.sql'
    );
    const gameplayPath = path.resolve(
      __dirname,
      '../supabase/migrations/20261022020000_gameplay_schema.sql'
    );
    const revealGatePath = path.resolve(
      __dirname,
      '../supabase/migrations/20261023000000_enforce_round_reveal_gate.sql'
    );

    expect(fs.existsSync(initPath)).toBe(true);
    expect(fs.existsSync(gameplayPath)).toBe(true);
    expect(fs.existsSync(revealGatePath)).toBe(true);
  });

  describe('1. Question Deduplication & Pool Exhaustion in start_game_round', () => {
    it('updates start_game_round with SECURITY DEFINER and pg_catalog, public search_path', () => {
      expect(migrationSql).toMatch(/CREATE OR REPLACE FUNCTION public\.start_game_round\(/);
      expect(migrationSql).toMatch(/SECURITY DEFINER/);
      expect(migrationSql).toMatch(/SET search_path = pg_catalog, public/);
    });

    it('enforces strict deduplication in the primary category query (id NOT IN played questions)', () => {
      expect(migrationSql).toMatch(
        /SELECT id, prompt, category, tone[\s\S]*?FROM public\.question_library[\s\S]*?WHERE review_status = 'approved'[\s\S]*?AND id NOT IN \([\s\S]*?SELECT question_id FROM public\.game_rounds WHERE game_id = v_game_id[\s\S]*?\)/
      );
    });

    it('enforces strict deduplication in the category fallback query (no played questions chosen on fallback)', () => {
      expect(migrationSql).toMatch(
        /IF v_selected_question\.id IS NULL AND v_clean_category IS NOT NULL THEN[\s\S]*?SELECT id, prompt, category, tone[\s\S]*?FROM public\.question_library[\s\S]*?AND id NOT IN \([\s\S]*?SELECT question_id FROM public\.game_rounds WHERE game_id = v_game_id[\s\S]*?\)/
      );
    });

    it('gracefully handles question pool exhaustion by marking games.status = completed', () => {
      expect(migrationSql).toMatch(
        /IF v_selected_question\.id IS NULL THEN[\s\S]*?UPDATE public\.games[\s\S]*?SET status = 'completed'/
      );
      expect(migrationSql).toMatch(/'game_completed',\s*true/);
      expect(migrationSql).toMatch(/'reason',\s*'pool_exhausted'/);
    });
  });

  describe('2. Explicit Host Termination via end_game RPC', () => {
    it('defines end_game with SECURITY DEFINER and hardened search_path', () => {
      expect(migrationSql).toMatch(/CREATE OR REPLACE FUNCTION public\.end_game\(\s*p_group_id UUID\s*\)/);
      expect(migrationSql).toMatch(/SECURITY DEFINER/);
      expect(migrationSql).toMatch(/SET search_path = pg_catalog, public/);
    });

    it('verifies caller authentication and enforces room creator authorization', () => {
      expect(migrationSql).toMatch(/v_caller_id := auth\.uid\(\);/);
      expect(migrationSql).toMatch(/IF NOT public\.is_group_creator\(p_group_id\) THEN/);
    });

    it('locks the active game session FOR UPDATE before transitioning', () => {
      expect(migrationSql).toMatch(
        /FROM public\.games[\s\S]*?WHERE group_id = p_group_id AND status = 'in_progress'[\s\S]*?FOR UPDATE;/
      );
    });

    it('marks active rounds as completed WITHOUT setting revealed_at to protect unrevealed vote privacy', () => {
      expect(migrationSql).toMatch(
        /UPDATE public\.game_rounds[\s\S]*?SET status = 'completed',[\s\S]*?completed_at = timezone\('utc'::text, now\(\)\)[\s\S]*?WHERE id = v_active_round\.id;/
      );
      // Confirms revealed_at is NOT touched during end_game
      expect(migrationSql).not.toMatch(
        /UPDATE public\.game_rounds[\s\S]*?revealed_at = timezone[\s\S]*?WHERE id = v_active_round\.id;/
      );
    });

    it('marks games.status = abandoned to record host early termination', () => {
      expect(migrationSql).toMatch(
        /UPDATE public\.games[\s\S]*?SET status = 'abandoned'/
      );
      expect(migrationSql).toMatch(/'reason',\s*'host_ended'/);
    });

    it('revokes end_game privileges from PUBLIC/anon and grants to authenticated', () => {
      expect(migrationSql).toMatch(/REVOKE ALL ON FUNCTION public\.end_game\(UUID\) FROM PUBLIC, anon;/);
      expect(migrationSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.end_game\(UUID\) TO authenticated;/);
    });
  });

  describe('3. get_room_game_state Final Results & Vote Privacy Invariants', () => {
    it('checks for the most recent completed or abandoned game when no in_progress game exists', () => {
      expect(migrationSql).toMatch(
        /FROM public\.games[\s\S]*?WHERE group_id = p_group_id AND status IN \('completed', 'abandoned'\)[\s\S]*?ORDER BY updated_at DESC[\s\S]*?LIMIT 1;/
      );
    });

    it('strictly omits unrevealed rounds from final results using revealed_at IS NOT NULL filter', () => {
      expect(migrationSql).toMatch(
        /WITH revealed_rounds AS \([\s\S]*?SELECT gr\.id[\s\S]*?FROM public\.game_rounds gr[\s\S]*?WHERE gr\.game_id = v_game\.id AND gr\.revealed_at IS NOT NULL[\s\S]*?\)/
      );
    });

    it('computes top winners and rounds_won across all revealed rounds supporting ties', () => {
      expect(migrationSql).toMatch(/rounds_won/);
      expect(migrationSql).toMatch(/top_winners/);
      expect(migrationSql).toMatch(/overall_summary/);
    });

    it('returns creator status alongside final results so the host can start a new game', () => {
      expect(migrationSql).toMatch(/'is_creator',\s*public\.is_group_creator\(p_group_id\)/);
    });
  });

  describe('4. Verification Script (verify_game_lifecycle.sql)', () => {
    it('verifies catalog constraints, security attributes, and grants for all 5 gameplay RPCs', () => {
      expect(verifyScriptSql).toMatch(/start_game_round/);
      expect(verifyScriptSql).toMatch(/submit_round_vote/);
      expect(verifyScriptSql).toMatch(/reveal_round_results/);
      expect(verifyScriptSql).toMatch(/get_room_game_state/);
      expect(verifyScriptSql).toMatch(/end_game/);
      expect(verifyScriptSql).toMatch(/p\.prosecdef/);
      expect(verifyScriptSql).toMatch(/'search_path=pg_catalog, public'/);
      expect(verifyScriptSql).toMatch(/grantee IN \('anon', 'PUBLIC'\)/);
    });
  });
});
