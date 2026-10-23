import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('FriendLoop Milestone 5E: Reveal Gate Migration & Security Invariants', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../supabase/migrations/20261023000000_enforce_round_reveal_gate.sql'
  );
  const verifyScriptPath = path.resolve(
    __dirname,
    '../supabase/tests/verify_reveal_gate.sql'
  );

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const verifyScriptSql = fs.readFileSync(verifyScriptPath, 'utf8');

  it('preserves forward-only migration architecture without modifying historical migrations', () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    // Historical gameplay migration must remain intact
    const historicalPath = path.resolve(
      __dirname,
      '../supabase/migrations/20261022020000_gameplay_schema.sql'
    );
    expect(fs.existsSync(historicalPath)).toBe(true);
  });

  it('updates reveal_round_results with SECURITY DEFINER and hardened search_path', () => {
    expect(migrationSql).toMatch(/CREATE OR REPLACE FUNCTION public\.reveal_round_results\(/);
    expect(migrationSql).toMatch(/SECURITY DEFINER/);
    expect(migrationSql).toMatch(/SET search_path = pg_catalog, public/);
  });

  it('enforces authentication and room creator authorization', () => {
    expect(migrationSql).toMatch(/v_caller_id := auth\.uid\(\);/);
    expect(migrationSql).toMatch(/IF v_caller_id IS NULL THEN/);
    expect(migrationSql).toMatch(/IF NOT public\.is_group_creator\(v_round\.group_id\) THEN/);
  });

  it('locks the game_rounds row FOR UPDATE before evaluating state and vote counts', () => {
    expect(migrationSql).toMatch(/FROM public\.game_rounds\s+WHERE id = p_round_id\s+FOR UPDATE;/);
  });

  it('preserves idempotent behavior when round is already revealed', () => {
    expect(migrationSql).toMatch(/IF v_round\.status = 'revealed' THEN/);
    expect(migrationSql).toMatch(/'already_revealed',\s*true/);
  });

  it('enforces minimum 2 active players requirement before allowing reveal', () => {
    expect(migrationSql).toMatch(/SELECT count\(\*\)::int INTO v_eligible_count\s+FROM public\.group_members/);
    expect(migrationSql).toMatch(/IF v_eligible_count < 2 THEN/);
    expect(migrationSql).toMatch(/A game requires at least 2 active players/);
  });

  it('strictly counts unvoted active group members and rejects reveal if any member has not voted', () => {
    expect(migrationSql).toMatch(
      /SELECT count\(\*\)::int INTO v_unvoted_count[\s\S]*?FROM public\.group_members gm[\s\S]*?WHERE gm\.group_id = v_round\.group_id[\s\S]*?AND NOT EXISTS \([\s\S]*?SELECT 1 FROM public\.round_votes rv[\s\S]*?WHERE rv\.round_id = p_round_id AND rv\.voter_id = gm\.user_id[\s\S]*?\);/
    );
    expect(migrationSql).toMatch(/IF v_unvoted_count > 0 THEN/);
    expect(migrationSql).toMatch(/Cannot reveal results until all % eligible players have voted/);
  });

  it('computes authoritative actual vote count and atomically transitions round to revealed', () => {
    expect(migrationSql).toMatch(/SELECT count\(\*\)::int INTO v_actual_vote_count\s+FROM public\.round_votes\s+WHERE round_id = p_round_id;/);
    expect(migrationSql).toMatch(
      /UPDATE public\.game_rounds\s+SET status = 'revealed',\s+vote_count = v_actual_vote_count,\s+revealed_at = timezone\('utc'::text, now\(\)\)\s+WHERE id = p_round_id;/
    );
  });

  it('strictly revokes privileges from PUBLIC/anon and grants EXECUTE to authenticated', () => {
    expect(migrationSql).toMatch(/REVOKE ALL ON FUNCTION public\.reveal_round_results\(UUID\) FROM PUBLIC, anon;/);
    expect(migrationSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.reveal_round_results\(UUID\) TO authenticated;/);
  });

  it('provides a catalog verification script that tests SECURITY DEFINER and execute grants', () => {
    expect(verifyScriptSql).toMatch(/reveal_round_results/);
    expect(verifyScriptSql).toMatch(/p\.prosecdef/);
    expect(verifyScriptSql).toMatch(/'search_path=pg_catalog, public'/);
    expect(verifyScriptSql).toMatch(/grantee IN \('anon', 'PUBLIC'\)/);
  });
});
