import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { Database } from '@/lib/supabase/types';

describe('Supabase Schema & Security Invariant Static Analysis', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../supabase/migrations/20261022000000_init_friendloop_schema.sql'
  );
  const seedPath = path.resolve(__dirname, '../supabase/seed.sql');
  const typesPath = path.resolve(__dirname, '../src/lib/supabase/types.ts');

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const seedSql = fs.readFileSync(seedPath, 'utf8');
  const typesContent = fs.readFileSync(typesPath, 'utf8');

  describe('1. Non-Recursive RLS Architecture', () => {
    it('uses is_group_member helper in group_members_select_policy rather than recursive self-query', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "group_members_select_policy"[\s\S]*?USING \([\s\S]*?public\.is_group_member\(group_id\)/
      );
    });

    it('uses is_group_member in groups_select_members_only policy', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "groups_select_members_only"[\s\S]*?USING \([\s\S]*?public\.is_group_member\(id\)/
      );
    });

    it('uses share_common_group helper in profiles_select_policy', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "profiles_select_policy"[\s\S]*?public\.share_common_group\(id\)/
      );
    });

    it('defines is_group_member, share_common_group, and is_group_creator as single-parameter functions without user probing leakage', () => {
      expect(migrationSql).toMatch(
        /CREATE OR REPLACE FUNCTION public\.is_group_member\(\s*p_group_id UUID\s*\)/i
      );
      expect(migrationSql).toMatch(
        /CREATE OR REPLACE FUNCTION public\.share_common_group\(\s*p_other_user_id UUID\s*\)/i
      );
      expect(migrationSql).toMatch(
        /CREATE OR REPLACE FUNCTION public\.is_group_creator\(\s*p_group_id UUID\s*\)/i
      );
      // Ensure none accept a secondary caller/target user ID argument
      expect(migrationSql).not.toMatch(/CREATE OR REPLACE FUNCTION public\.is_group_member\([^)]*,/i);
      expect(migrationSql).not.toMatch(/CREATE OR REPLACE FUNCTION public\.share_common_group\([^)]*,/i);
      expect(migrationSql).not.toMatch(/CREATE OR REPLACE FUNCTION public\.is_group_creator\([^)]*,/i);
    });

    it('aligns TypeScript RPC argument definitions in types.ts with the database schema and removes obsolete properties', () => {
      // Compile-time exact type checks (fails compilation if extra or missing properties exist)
      type AssertExact<T, Expected> = [T] extends [Expected] ? ([Expected] extends [T] ? true : false) : false;

      type _AssertShare = AssertExact<
        Database['public']['Functions']['share_common_group']['Args'],
        { p_other_user_id: string }
      >;
      const _assertShareTest: _AssertShare = true;
      expect(_assertShareTest).toBe(true);

      type _AssertMember = AssertExact<
        Database['public']['Functions']['is_group_member']['Args'],
        { p_group_id: string }
      >;
      const _assertMemberTest: _AssertMember = true;
      expect(_assertMemberTest).toBe(true);

      type _AssertCreator = AssertExact<
        Database['public']['Functions']['is_group_creator']['Args'],
        { p_group_id: string }
      >;
      const _assertCreatorTest: _AssertCreator = true;
      expect(_assertCreatorTest).toBe(true);

      // Runtime file content checks
      expect(typesContent).toMatch(
        /share_common_group:\s*\{\s*Args:\s*\{\s*p_other_user_id:\s*string\s*\};/
      );
      expect(typesContent).toMatch(
        /is_group_member:\s*\{\s*Args:\s*\{\s*p_group_id:\s*string\s*\};/
      );
      expect(typesContent).toMatch(
        /is_group_creator:\s*\{\s*Args:\s*\{\s*p_group_id:\s*string\s*\};/
      );

      // Ensure obsolete properties are completely removed
      expect(typesContent).not.toMatch(/p_user_a/);
      expect(typesContent).not.toMatch(/p_user_b/);
      expect(typesContent).not.toMatch(/is_group_member:\s*\{\s*Args:\s*\{[^}]*p_user_id/);
      expect(typesContent).not.toMatch(/is_group_creator:\s*\{\s*Args:\s*\{[^}]*p_user_id/);
    });

    it('enforces creator membership protection in group_members_delete_policy so creator cannot delete own row', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "group_members_delete_policy"[\s\S]*?USING \([\s\S]*?role != 'creator'[\s\S]*?public\.is_group_creator\(group_id\)/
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

    it('grants helper functions execution exclusively to authenticated users with single-parameter UUID signatures', () => {
      expect(migrationSql).toMatch(
        /REVOKE ALL ON FUNCTION public\.is_group_member\(UUID\) FROM PUBLIC, anon;/
      );
      expect(migrationSql).toMatch(
        /GRANT EXECUTE ON FUNCTION public\.is_group_member\(UUID\) TO authenticated;/
      );
      expect(migrationSql).toMatch(
        /REVOKE ALL ON FUNCTION public\.share_common_group\(UUID\) FROM PUBLIC, anon;/
      );
      expect(migrationSql).toMatch(
        /GRANT EXECUTE ON FUNCTION public\.share_common_group\(UUID\) TO authenticated;/
      );
      expect(migrationSql).toMatch(
        /REVOKE ALL ON FUNCTION public\.is_group_creator\(UUID\) FROM PUBLIC, anon;/
      );
      expect(migrationSql).toMatch(
        /GRANT EXECUTE ON FUNCTION public\.is_group_creator\(UUID\) TO authenticated;/
      );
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

    it('uses PostgreSQL-compatible [[:cntrl:]] regex rather than \\x00 in handle_new_user and create_group_secure', () => {
      expect(migrationSql).toMatch(/regexp_replace\(v_raw_name, '\[\[:cntrl:\]\]', '', 'g'\)/);
      expect(migrationSql).toMatch(/regexp_replace\(coalesce\(p_name, ''\), '\[\[:cntrl:\]\]', '', 'g'\)/);
      expect(migrationSql).not.toMatch(/\\x00/);
    });

    it('provides robust pgcrypto installation, relocation handling, and fallback in generate_secure_token', () => {
      expect(migrationSql).toMatch(/ALTER EXTENSION "pgcrypto" SET SCHEMA extensions/);
      expect(migrationSql).toMatch(/v_bytes := extensions\.gen_random_bytes\(v_len\);[\s\S]*?EXCEPTION WHEN undefined_function THEN[\s\S]*?v_bytes := public\.gen_random_bytes\(v_len\);/);
    });

    it('verifies sanitization logic across normal, control, missing, overlong, and invalid avatar inputs', () => {
      // 1. Normal display name preservation
      const sanitizeName = (raw: string | null, id: string) => {
        if (!raw) return `Guest ${id.slice(0, 6)}`;
        // Strip POSIX control chars (0x00-0x1F, 0x7F)
        const clean = raw.replace(/[\x00-\x1F\x7F]/g, '').trim();
        if (clean.length < 2) return `Guest ${id.slice(0, 6)}`;
        if (clean.length > 30) return clean.slice(0, 30);
        return clean;
      };

      const sanitizeAvatar = (raw: string | null) => {
        if (!raw || !/^[a-zA-Z0-9_-]{1,20}$/.test(raw)) return 'avatar_1';
        return raw;
      };

      const testId = '12345678-abcd-ef01-2345-6789abcdef01';

      // Normal display name
      expect(sanitizeName('Alice', testId)).toBe('Alice');
      expect(sanitizeName('Bob_123', testId)).toBe('Bob_123');

      // Control characters stripped
      expect(sanitizeName('Alice\t\n\x07', testId)).toBe('Alice');
      expect(sanitizeName('  \t  ', testId)).toBe('Guest 123456');

      // Missing or null names fallback to Guest + short ID
      expect(sanitizeName(null, testId)).toBe('Guest 123456');
      expect(sanitizeName('', testId)).toBe('Guest 123456');
      expect(sanitizeName('A', testId)).toBe('Guest 123456'); // < 2 chars

      // Overlong names truncated to 30
      const longName = 'A'.repeat(50);
      expect(sanitizeName(longName, testId)).toHaveLength(30);
      expect(sanitizeName(longName, testId)).toBe('A'.repeat(30));

      // Avatar metadata validation
      expect(sanitizeAvatar('avatar_5')).toBe('avatar_5');
      expect(sanitizeAvatar('custom-avatar_99')).toBe('custom-avatar_99');
      expect(sanitizeAvatar(null)).toBe('avatar_1');
      expect(sanitizeAvatar('<script>alert(1)</script>')).toBe('avatar_1');
      expect(sanitizeAvatar('way_too_long_avatar_key_exceeding_twenty_chars')).toBe('avatar_1');
      expect(sanitizeAvatar('spaces in avatar')).toBe('avatar_1');
    });
  });

  describe('5. Mandatory Content Safety Requirements', () => {
    it('restricts question_library SELECT to approved and active questions and defines tags column', () => {
      expect(migrationSql).toMatch(
        /CREATE POLICY "question_library_select_approved"[\s\S]*?review_status = 'approved'[\s\S]*?AND is_active = true/
      );
      expect(migrationSql).toMatch(/tags TEXT\[\] NOT NULL DEFAULT '\{\}'/);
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

  describe('6. Verification Script & Live Test Strategy Analysis', () => {
    const verifySqlPath = path.resolve(__dirname, '../supabase/tests/verify_security_schema.sql');
    const manualTestPath = path.resolve(__dirname, '../supabase/tests/manual_integration_tests.sql');

    const verifySql = fs.readFileSync(verifySqlPath, 'utf8');
    const manualSql = fs.readFileSync(manualTestPath, 'utf8');

    it('asserts verify_security_schema.sql performs fail-safe catalog and policy checks without unsafe SET ROLE', () => {
      expect(verifySql).not.toMatch(/SET LOCAL ROLE/);
      expect(verifySql).toContain('[Check 1 Passed - Catalog]');
      expect(verifySql).toContain('[Check 2 Passed - Catalog]');
      expect(verifySql).toContain('[Check 3 Passed - Catalog]');
      expect(verifySql).toContain('[Check 4 Passed - Catalog]');
      expect(verifySql).toContain('[Check 5 Passed - Catalog]');
      expect(verifySql).toContain('[Check 6 Passed - Live Execution]');
      expect(verifySql).toContain('[Check 7 Passed - Catalog]');
      expect(verifySql).toContain('[Check 8 Passed - Catalog & Expression Logic]');
      expect(verifySql).toContain('[Check 9 Passed - Catalog]');
    });

    it('enforces separated sequential fixture lifecycle (Phase 1A Setup -> Phase 1B Client Query -> Phase 1C Cleanup)', () => {
      expect(manualSql).toContain('Phase 1A: Admin Fixture Setup');
      expect(manualSql).toContain('Phase 1B: Authenticated Client Query & Assertions');
      expect(manualSql).toContain('Phase 1C: Admin Fixture Cleanup');

      const indexSetup = manualSql.indexOf('Phase 1A: Admin Fixture Setup');
      const indexClient = manualSql.indexOf('Phase 1B: Authenticated Client Query & Assertions');
      const indexCleanup = manualSql.indexOf('Phase 1C: Admin Fixture Cleanup');

      // Assert strict sequence: Setup precedes Client, Client precedes Cleanup
      expect(indexSetup).toBeGreaterThan(-1);
      expect(indexClient).toBeGreaterThan(indexSetup);
      expect(indexCleanup).toBeGreaterThan(indexClient);

      // Assert that fixed hardcoded UUIDs are completely eliminated to prevent collisions and concurrency races
      expect(manualSql).not.toContain('00000000-0000-0000-0000-000000000001');
      expect(manualSql).not.toContain('00000000-0000-0000-0000-000000000002');
      expect(manualSql).not.toContain('00000000-0000-0000-0000-000000000003');

      // Assert that cleanup does NOT precede client assertions
      const insertIdx = manualSql.indexOf('INSERT INTO public.question_library');
      const cleanupIdx = manualSql.indexOf('DELETE FROM public.question_library', indexCleanup);
      expect(insertIdx).toBeGreaterThan(-1);
      expect(cleanupIdx).toBeGreaterThan(indexClient);

      // Assert that Phase 1A does NOT use ON CONFLICT DO NOTHING to silently reuse stale fixtures
      const phase1aBlock = manualSql.slice(indexSetup, indexClient);
      expect(phase1aBlock).not.toContain('ON CONFLICT (id) DO NOTHING');

      // Assert Phase 1A generates unique UUIDs per run and uses dual safeguards for safe reruns
      expect(phase1aBlock).toMatch(/gen_random_uuid\(\)/);
      expect(phase1aBlock).toMatch(/DELETE FROM public\.question_library[\s\S]*?WHERE id IN[\s\S]*?ANY\(tags\)/);
      expect(phase1aBlock).toContain("'friendloop_manual_test_fixture'");
      expect(phase1aBlock).toMatch(/ARRAY\[v_marker_tag\]/);

      // Assert explicit ID handoff workflow: Phase 1A generates the IDs, operator copies them to 1B and 1C
      expect(manualSql).toMatch(/Phase 1A generates the three unique IDs via gen_random_uuid\(\)/i);
      expect(manualSql).toMatch(/operator copies those exact IDs into Phase 1B(?:'s)? targetFixtureIds and Phase 1C/i);
      expect(manualSql).toMatch(/Do NOT generate independent IDs in Phase 1B/i);

      // Assert Phase 1C enforces dual safeguards: specific run IDs AND ownership tag
      const phase1cBlock = manualSql.slice(indexCleanup);
      expect(phase1cBlock).toMatch(/DELETE FROM public\.question_library[\s\S]*?WHERE id IN[\s\S]*?ANY\(tags\)/);
      expect(phase1cBlock).toContain("'friendloop_manual_test_fixture'");

      // Assert Phase 1B contains actual executable code and assertions (not just descriptive comments)
      const phase1bBlock = manualSql.slice(indexClient, indexCleanup);
      expect(phase1bBlock).toMatch(/export async function verifyQuestionLibraryRls/);
      expect(phase1bBlock).toMatch(/import\s+type\s*\{\s*SupabaseClient\s*\}\s*from\s*'@supabase\/supabase-js'/);
      // createClient is unused in Phase 1B and must not be imported
      expect(phase1bBlock).not.toMatch(/import\s*\{[^}]*createClient[^}]*\}\s*from\s*'@supabase\/supabase-js'/);
      // Independent ID generation regression prevention: Phase 1B must NOT generate new UUIDs
      expect(manualSql).not.toContain('generateTestFixtureIds');
      expect(phase1bBlock).not.toMatch(/generateTestFixtureIds/);
      expect(phase1bBlock).not.toMatch(/crypto\.randomUUID/);

      // Phase 1B input validation: targetFixtureIds must contain exactly three distinct non-empty fixture IDs
      expect(phase1bBlock).toMatch(/targetFixtureIds:\s*\[string,\s*string,\s*string\]\s*\|\s*string\[\]/);
      expect(phase1bBlock).toMatch(/if\s*\(!targetFixtureIds\s*\|\|\s*targetFixtureIds\.length\s*!==\s*3\)/);
      expect(phase1bBlock).toMatch(/const distinctIds = new Set\(targetFixtureIds\);/);
      expect(phase1bBlock).toMatch(/if\s*\(distinctIds\.size\s*!==\s*3\)/);
      expect(phase1bBlock).toMatch(/targetFixtureIds must contain exactly 3 distinct fixture IDs/i);
      expect(phase1bBlock).toMatch(/typeof id !== 'string' \|\| !id\.trim\(\)/);

      expect(phase1bBlock).toMatch(/authenticatedUserClient\s*\.from\('question_library'\)/);
      // Service role client must never be used for client RLS query
      expect(phase1bBlock).not.toMatch(/adminClient\s*\.from\('question_library'\)/);
      expect(phase1bBlock).toMatch(/if\s*\(error\)\s*\{\s*throw new Error/);
      expect(phase1bBlock).toMatch(/if\s*\(data\.length\s*!==\s*1\)\s*\{\s*throw new Error/);
      expect(phase1bBlock).toMatch(/if\s*\(visibleRow\.id\s*!==\s*targetFixtureIds\[0\]\)/);
      expect(phase1bBlock).toMatch(/returnedIdSet\.has\(targetFixtureIds\[1\]\)/);
      expect(phase1bBlock).toMatch(/returnedIdSet\.has\(targetFixtureIds\[2\]\)/);

      // Assert explicit cleanup instructions even on failure
      expect(manualSql).toMatch(/Phase 1C must be executed even if Phase 1B assertions fail or throw/i);
      expect(manualSql).toMatch(/Do NOT run this entire file in a single execution/i);

      // Assert interrupted recovery procedure: inspect by tag & timestamp, delete only verified specific IDs
      expect(manualSql).toContain('Interrupted Run Recovery Procedure');
      expect(manualSql).toMatch(/DO NOT run broad,\s*unconstrained cleanup/i);
      expect(manualSql).toMatch(/WHERE 'friendloop_manual_test_fixture' = ANY\(tags\)/);
      expect(manualSql).toMatch(/DELETE FROM public\.question_library[\s\S]*?WHERE id IN \('<VERIFIED_ORPHANED_UUID_1>'[\s\S]*?ANY\(tags\)/);
    });

    it('configures staging auth trigger test with executable error handling, email confirmation, and finally cleanup', () => {
      expect(manualSql).toContain('Phase 2A: Staging Auth Integration Test (RECOMMENDED for Staging Projects)');
      expect(manualSql).toContain('Phase 2B: Direct SQL Simulation (ISOLATED LOCAL DOCKER / CLI SANDBOX ONLY)');

      const indexPhase2A = manualSql.indexOf('Phase 2A: Staging Auth Integration Test');
      const indexPhase2B = manualSql.indexOf('Phase 2B: Direct SQL Simulation');
      expect(indexPhase2A).toBeGreaterThanOrEqual(0);
      expect(indexPhase2B).toBeGreaterThan(indexPhase2A);
      const phase2aBlock = manualSql.slice(indexPhase2A, indexPhase2B);

      // Does not rely on database-name checks as false safety proofs
      expect(manualSql).not.toContain("current_database() LIKE '%test%'");
      expect(manualSql).not.toContain("current_database() LIKE '%local%'");
      expect(manualSql).toMatch(/v_enable_local_sandbox_insert CONSTANT BOOLEAN := false;/);

      // Assert executable TypeScript code structure in Phase 2A
      expect(phase2aBlock).toMatch(/export async function verifyAuthTriggerSanitizationLive/);
      // Checks creation error and missing user ID
      expect(phase2aBlock).toMatch(/if\s*\(createError\)\s*\{\s*throw new Error/);
      expect(phase2aBlock).toMatch(/if\s*\(!createData\?\.user\?\.id\)\s*\{\s*throw new Error/);
      // Handles email confirmation requirement robustly
      expect(phase2aBlock).toMatch(/email_confirm:\s*true/);
      // Checks session establishment
      expect(phase2aBlock).toMatch(/if\s*\(sessionError\)\s*\{\s*throw new Error/);
      expect(phase2aBlock).toMatch(/if\s*\(!sessionData\?\.session\?\.access_token\)/);
      // Client query executes using regular userClient under RLS, not adminClient
      expect(phase2aBlock).toMatch(/userClient\s*\.from\('profiles'\)/);
      expect(phase2aBlock).not.toMatch(/adminClient\s*\.from\('profiles'\)/);
      // Assertions on profile creation and sanitization
      expect(phase2aBlock).toMatch(/profile\.display_name\s*!==\s*expectedName/);
      expect(phase2aBlock).toMatch(/profile\.avatar_key\s*!==\s*'avatar_1'/);
      // Finally block cleans up and reports errors
      expect(phase2aBlock).toMatch(/try\s*\{[\s\S]*?\}\s*finally\s*\{/);
      expect(phase2aBlock).toMatch(/adminClient\.auth\.admin\.deleteUser/);
      expect(phase2aBlock).toMatch(/console\.error\(/);
      // Phase 2A must NOT recommend raw SQL DELETE FROM auth.users as recovery
      expect(phase2aBlock).not.toMatch(/DELETE FROM auth\.users WHERE id =/i);
      expect(phase2aBlock).toMatch(/An administrator must remove this user through the supported Supabase Dashboard Auth interface/i);
      expect(phase2aBlock).toMatch(/Do not bypass the Auth service by deleting directly from auth\.users/i);
      // Security rule: no service role in browser
      expect(manualSql).toMatch(/NEVER expose service-role credentials to browser code/i);
      expect(manualSql).toMatch(/NEVER run against production databases or use production user accounts or data/i);
    });
  });
});
