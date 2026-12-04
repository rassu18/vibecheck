import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('VibeCheck: Squad Polls — Migration, Seed & Security Invariants', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../supabase/migrations/20261127000000_vibecheck_daily_loop.sql'
  );
  const seedPath = path.resolve(__dirname, '../supabase/seed.sql');
  const verifyPath = path.resolve(
    __dirname,
    '../supabase/tests/verify_vibecheck_daily_loop.sql'
  );

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const seedSql = fs.readFileSync(seedPath, 'utf8');
  const verifySql = fs.readFileSync(verifyPath, 'utf8');

  describe('1. Forward Migration Schema & Economy Guards', () => {
    it('adds coins, streaks, and last_voted_date to profiles with coins >= 0 check', () => {
      expect(migrationSql).toMatch(/coins INTEGER NOT NULL DEFAULT 100/);
      expect(migrationSql).toMatch(/current_streak INTEGER NOT NULL DEFAULT 1/);
      expect(migrationSql).toMatch(/longest_streak INTEGER NOT NULL DEFAULT 1/);
      expect(migrationSql).toMatch(/CHECK \(coins >= 0\)/);
    });

    it('adds 5-char unambiguous uppercase invite_code and group_streak to groups', () => {
      expect(migrationSql).toMatch(/23456789ABCDEFGHJKLMNPQRSTUVWXYZ/);
      expect(migrationSql).toMatch(/group_streak INTEGER NOT NULL DEFAULT 0/);
      expect(migrationSql).toMatch(/last_nudged_at TIMESTAMPTZ/);
    });

    it('creates vote_reveals with strict target_user_id = auth.uid() RLS and revokes writes', () => {
      expect(migrationSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.vote_reveals/);
      expect(migrationSql).toMatch(/ENABLE ROW LEVEL SECURITY/);
      expect(migrationSql).toMatch(/target_user_id = auth\.uid\(\)/);
      expect(migrationSql).toMatch(
        /REVOKE ALL ON TABLE public\.vote_reveals FROM PUBLIC, anon, authenticated;/
      );
      expect(migrationSql).toMatch(/GRANT SELECT ON TABLE public\.vote_reveals TO authenticated;/);
    });

    it('never publishes round_votes or vote_reveals to supabase_realtime', () => {
      expect(migrationSql).not.toMatch(/ADD TABLE public\.round_votes/);
      expect(migrationSql).not.toMatch(/ADD TABLE public\.vote_reveals/);
    });
  });

  describe('2. SECURITY DEFINER RPCs & Leak-Proof Reveals', () => {
    it('defines all 6 VibeCheck RPCs with SECURITY DEFINER and hardened search_path', () => {
      const rpcs = [
        'get_or_create_daily_drop',
        'submit_daily_vote',
        'reveal_my_voter',
        'get_squad_leaderboard',
        'nudge_squad_member',
        'simulate_new_day',
      ];
      for (const rpc of rpcs) {
        expect(migrationSql).toMatch(
          new RegExp(`CREATE OR REPLACE FUNCTION public\\.${rpc}\\(`)
        );
        expect(migrationSql).toMatch(
          new RegExp(`REVOKE ALL ON FUNCTION public\\.${rpc}\\([^)]*\\) FROM PUBLIC, anon;`)
        );
        expect(migrationSql).toMatch(
          new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${rpc}\\([^)]*\\) TO authenticated;`)
        );
      }
      expect(migrationSql).toMatch(/SET search_path = pg_catalog, public/);
    });

    it('reveal_my_voter atomically checks coins >= 50 before deducting 50 coins', () => {
      expect(migrationSql).toMatch(/IF coalesce\(v_profile\.coins, 0\) < 50 THEN/);
      expect(migrationSql).toMatch(/v_new_coins := v_profile\.coins - 50;/);
      expect(migrationSql).toMatch(/INSERT INTO public\.vote_reveals/);
    });

    it('submit_daily_vote awards +15 coins and updates streak upon completing the drop', () => {
      expect(migrationSql).toMatch(/v_coins_awarded := 15;/);
      expect(migrationSql).toMatch(/v_new_coins := v_new_coins \+ 15;/);
    });
  });

  describe('3. Curated 65-Question Seed & Content Safety (AGENTS.md)', () => {
    it('contains exactly 65 approved questions in supabase/seed.sql', () => {
      const approvedMatches = seedSql.match(/'approved',\s*now\(\)/g);
      expect(approvedMatches).not.toBeNull();
      expect(approvedMatches).toHaveLength(65);
    });

    it('contains zero prohibited religious, political, or abusive keywords', () => {
      const sqlWithoutComments = seedSql.replace(/--.*$/gm, '').toLowerCase();
      const prohibited = [
        'religion',
        'church',
        'mosque',
        'temple',
        'politics',
        'election',
        'democrat',
        'republican',
        'ugly',
        'stupid',
        'fat',
        'hate',
      ];
      for (const word of prohibited) {
        expect(sqlWithoutComments).not.toContain(word);
      }
    });
  });

  describe('4. SQL Verification Script Assertions', () => {
    it('checks all 6 RPCs, coins >= 0, vote_reveals RLS, and realtime isolation', () => {
      expect(verifySql).toMatch(/chk_profiles_coins_non_negative/);
      expect(verifySql).toMatch(/vote_reveals_select_target_only/);
      expect(verifySql).toMatch(/target_user_id = auth\.uid\(\)/);
      expect(verifySql).toMatch(/tablename IN \('round_votes', 'vote_reveals'\)/);
    });
  });

  describe('5. Active Round Index Fix Migration (20261127010000)', () => {
    it('drops legacy uq_active_round_per_game and creates uq_round_per_game_question_idx', () => {
      const fixMigrationPath = path.resolve(
        __dirname,
        '../supabase/migrations/20261127010000_fix_daily_drop_active_round_index.sql'
      );
      const fixSql = fs.readFileSync(fixMigrationPath, 'utf8');
      expect(fixSql).toMatch(/DROP INDEX IF EXISTS public\.uq_active_round_per_game;/);
      expect(fixSql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS uq_round_per_game_question_idx/);
      expect(fixSql).toMatch(/ON public\.game_rounds \(game_id, COALESCE\(question_index, 0\)\)/);
      expect(fixSql).toMatch(/WHERE status IN \('voting', 'revealed'\);/);
    });
  });
});
