import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Supabase Schema & Security Invariant Static Analysis', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../supabase/migrations/20261022000000_init_friendloop_schema.sql'
  );
  const seedPath = path.resolve(__dirname, '../supabase/seed.sql');

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const seedSql = fs.readFileSync(seedPath, 'utf8');

  describe('1. Non-Recursive RLS Architecture', () => {
    it('uses is_group_member helper in group_members_select_policy rather than recursive self-query', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "group_members_select_policy"[\s\S]*?USING \([\s\S]*?public\.is_group_member\(group_id, auth\.uid\(\)\)/
      );
    });

    it('uses is_group_member in groups_select_members_only policy', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "groups_select_members_only"[\s\S]*?USING \([\s\S]*?public\.is_group_member\(id, auth\.uid\(\)\)/
      );
    });

    it('uses share_common_group helper in profiles_select_policy', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "profiles_select_policy"[\s\S]*?public\.share_common_group\(id, auth\.uid\(\)\)/
      );
    });

    it('defines is_group_member, share_common_group, and is_group_creator as SECURITY DEFINER with fixed search_path', () => {
      const helpers = ['is_group_member', 'share_common_group', 'is_group_creator'];
      for (const fn of helpers) {
        expect(migrationSql).toContain(`CREATE OR REPLACE FUNCTION public.${fn}`);
        expect(migrationSql).toMatch(
          new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}[\\s\\S]*?SECURITY DEFINER[\\s\\S]*?SET search_path = pg_catalog`, 'i')
        );
      }
    });
  });

  describe('2. Table Grants & Least-Privilege Access Control', () => {
    it('revokes all permissions on tables from PUBLIC, anon, and authenticated by default', () => {
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.profiles FROM PUBLIC, anon, authenticated;/);
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.groups FROM PUBLIC, anon, authenticated;/);
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.group_members FROM PUBLIC, anon, authenticated;/);
      expect(migrationSql).toMatch(/REVOKE ALL ON TABLE public\.question_library FROM PUBLIC, anon, authenticated;/);
    });

    it('denies direct INSERT access on public.groups for application roles (forces atomic RPC)', () => {
      expect(migrationSql).not.toMatch(/GRANT INSERT ON TABLE public\.groups TO/i);
      expect(migrationSql).not.toMatch(/CREATE POLICY "groups_insert/i);
    });

    it('denies direct INSERT and UPDATE on public.group_members (forces atomic RPC & immutable roles)', () => {
      expect(migrationSql).not.toMatch(/GRANT INSERT ON TABLE public\.group_members TO/i);
      expect(migrationSql).not.toMatch(/GRANT UPDATE.*ON TABLE public\.group_members TO/i);
    });

    it('denies anon role any direct SELECT access on private rooms or members', () => {
      expect(migrationSql).not.toMatch(/GRANT SELECT ON TABLE public\.groups TO anon/i);
      expect(migrationSql).not.toMatch(/GRANT SELECT ON TABLE public\.group_members TO anon/i);
      expect(migrationSql).not.toMatch(/GRANT SELECT ON TABLE public\.profiles TO anon/i);
    });
  });

  describe('3. Function Privileges & Execution Management', () => {
    it('revokes generate_secure_token from PUBLIC, anon, and authenticated', () => {
      expect(migrationSql).toMatch(
        /REVOKE ALL ON FUNCTION public\.generate_secure_token\(INT\) FROM PUBLIC, anon, authenticated;/
      );
    });

    it('restricts create_group_secure to authenticated users only', () => {
      expect(migrationSql).toMatch(/REVOKE ALL ON FUNCTION public\.create_group_secure\(TEXT\) FROM PUBLIC, anon;/);
      expect(migrationSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.create_group_secure\(TEXT\) TO authenticated;/);
    });

    it('restricts join_group_via_invite to authenticated users only', () => {
      expect(migrationSql).toMatch(/REVOKE ALL ON FUNCTION public\.join_group_via_invite\(TEXT\) FROM PUBLIC, anon;/);
      expect(migrationSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.join_group_via_invite\(TEXT\) TO authenticated;/);
    });

    it('restricts rotate_group_invite_token to authenticated users only', () => {
      expect(migrationSql).toMatch(/REVOKE ALL ON FUNCTION public\.rotate_group_invite_token\(UUID\) FROM PUBLIC, anon;/);
      expect(migrationSql).toMatch(/GRANT EXECUTE ON FUNCTION public\.rotate_group_invite_token\(UUID\) TO authenticated;/);
    });

    it('grants preview_group_invite to both anon and authenticated', () => {
      expect(migrationSql).toMatch(
        /GRANT EXECUTE ON FUNCTION public\.preview_group_invite\(TEXT\) TO anon, authenticated;/
      );
    });

    it('ensures all SECURITY DEFINER functions declare fixed search_path starting with pg_catalog', () => {
      const securityDefinerFns = [
        'handle_new_user',
        'generate_secure_token',
        'is_group_member',
        'share_common_group',
        'is_group_creator',
        'create_group_secure',
        'preview_group_invite',
        'join_group_via_invite',
        'rotate_group_invite_token',
      ];

      for (const fn of securityDefinerFns) {
        const fnBlockRegex = new RegExp(
          `CREATE OR REPLACE FUNCTION public\\.${fn}[\\s\\S]*?AS \\$\\$`,
          'i'
        );
        const match = migrationSql.match(fnBlockRegex);
        expect(match, `Function ${fn} should exist`).not.toBeNull();
        expect(match![0]).toContain('SECURITY DEFINER');
        
        if (fn === 'generate_secure_token') {
          expect(match![0]).toMatch(/SET search_path = pg_catalog, extensions, public/);
        } else {
          expect(match![0]).toMatch(/SET search_path = pg_catalog, public/);
        }
      }
    });

    it('restricts UPDATE grants to safe columns only for profiles and groups', () => {
      expect(migrationSql).toMatch(
        /GRANT UPDATE \(display_name, avatar_key, updated_at\) ON TABLE public\.profiles TO authenticated;/
      );
      expect(migrationSql).toMatch(
        /GRANT UPDATE \(name, status, invite_enabled, updated_at\), DELETE ON TABLE public\.groups TO authenticated;/
      );
      // Disallow updating immutable fields
      expect(migrationSql).not.toMatch(/GRANT UPDATE.*\(.*creator_id.*\).*ON TABLE public\.groups/i);
      expect(migrationSql).not.toMatch(/GRANT UPDATE.*\(.*invite_token.*\).*ON TABLE public\.groups/i);
      expect(migrationSql).not.toMatch(/GRANT UPDATE.*\(.*is_anonymous.*\).*ON TABLE public\.profiles/i);
    });
  });

  describe('4. Input Validation & Bounds Enforcement', () => {
    it('bounds generate_secure_token length between 8 and 64', () => {
      expect(migrationSql).toMatch(/IF p_length IS NULL OR p_length < 8 THEN[\s\S]*?v_len := 8;/);
      expect(migrationSql).toMatch(/ELSIF p_length > 64 THEN[\s\S]*?v_len := 64;/);
    });

    it('enforces table check constraints on lengths and token patterns', () => {
      expect(migrationSql).toMatch(/CONSTRAINT chk_display_name_length CHECK \(char_length\(trim\(display_name\)\) >= 2 AND char_length\(trim\(display_name\)\) <= 30\)/);
      expect(migrationSql).toMatch(/CONSTRAINT chk_group_name_length CHECK \(char_length\(trim\(name\)\) >= 2 AND char_length\(trim\(name\)\) <= 50\)/);
      expect(migrationSql).toMatch(/CONSTRAINT chk_invite_token_format CHECK \(invite_token ~ '\^\[a-zA-Z0-9_-\]\{8,64\}\$'\)/);
      expect(migrationSql).toMatch(/CONSTRAINT chk_avatar_key_format CHECK \(avatar_key ~ '\^\[a-zA-Z0-9_-\]\{1,20\}\$'\)/);
    });

    it('validates avatar_key in handle_new_user trigger to prevent arbitrary metadata breakage', () => {
      expect(migrationSql).toMatch(/IF v_avatar_key IS NULL OR NOT \(v_avatar_key ~ '\^\[a-zA-Z0-9_-\]\{1,20\}\$'\) THEN[\s\S]*?v_avatar_key := 'avatar_1';/);
    });
  });

  describe('5. Mandatory Content Safety Requirements', () => {
    it('restricts question_library SELECT to approved and active questions', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "question_library_select_approved"[\s\S]*?review_status = 'approved'[\s\S]*?AND is_active = true/
      );
    });

    it('contains reviewed, safe questions in seed data without prohibited content', () => {
      expect(seedSql).toContain("'approved'");
      // Extract prompt values specifically and verify none contain prohibited themes
      const promptMatches = Array.from(seedSql.matchAll(/'Who is most likely to ([^']*)'/gi));
      expect(promptMatches.length).toBeGreaterThanOrEqual(8);
      for (const p of promptMatches) {
        expect(p[1]).not.toMatch(/religion|religious|god|church|political|politics|president|minister/i);
      }
    });
  });
});
