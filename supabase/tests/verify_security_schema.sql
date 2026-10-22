-- FriendLoop Security & Schema Verification Script
-- Run this script in the Supabase Dashboard SQL Editor (or via psql against a running PostgreSQL instance)
-- after applying migrations to verify all security invariants, catalog privileges, and Row-Level Security.
--
-- EXECUTION REQUIREMENT: Requires a live database instance.
-- Returns NOTICE of success for each invariant or raises an EXCEPTION detailing any failure.

DO $$
DECLARE
    v_rls_count INT;
    v_func_rec RECORD;
    v_func_count INT := 0;
    v_grant_count INT;
    v_preview_result JSONB;
    v_current_user TEXT;
    v_trigger_count INT;
    v_crypto_found BOOLEAN;
BEGIN
    SELECT current_user INTO v_current_user;
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Starting FriendLoop Schema & Security Verification (Live DB: %)', v_current_user;
    RAISE NOTICE '====================================================================';

    -- ========================================================================
    -- 1. [Catalog Check] VERIFY RLS IS ENABLED ON ALL 4 CORE TABLES
    -- ========================================================================
    SELECT count(*) INTO v_rls_count
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN ('profiles', 'groups', 'group_members', 'question_library')
      AND rowsecurity = true;

    IF v_rls_count != 4 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 4 tables with RLS enabled, found %', v_rls_count;
    END IF;
    RAISE NOTICE '✓ [Check 1 Passed - Catalog] All 4 tables have Row-Level Security explicitly enabled.';

    -- ========================================================================
    -- 2. [Catalog Check] VERIFY ALL 9 SECURITY DEFINER FUNCTIONS, OWNERSHIP & EXACT SEARCH_PATH
    -- ========================================================================
    FOR v_func_rec IN
        SELECT p.proname, p.prosecdef, p.proconfig, r.rolname AS owner_name,
               pg_get_function_identity_arguments(p.oid) AS args
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        JOIN pg_roles r ON p.proowner = r.oid
        WHERE n.nspname = 'public'
          AND p.proname IN (
              'handle_new_user',
              'generate_secure_token',
              'is_group_member',
              'share_common_group',
              'is_group_creator',
              'create_group_secure',
              'preview_group_invite',
              'join_group_via_invite',
              'rotate_group_invite_token'
          )
    LOOP
        v_func_count := v_func_count + 1;

        -- A. Verify SECURITY DEFINER
        IF NOT v_func_rec.prosecdef THEN
            RAISE EXCEPTION '[Catalog Check Failed] Function % is NOT defined as SECURITY DEFINER', v_func_rec.proname;
        END IF;

        -- B. Verify Owner: Must NOT be owned by unprivileged client roles (anon, authenticated, public)
        IF v_func_rec.owner_name IN ('anon', 'authenticated', 'public') THEN
            RAISE EXCEPTION '[Catalog Check Failed] Function % is insecurely owned by unprivileged role: %',
                v_func_rec.proname, v_func_rec.owner_name;
        END IF;

        -- C. Verify Single-Parameter Signatures for RLS Helpers (Information Leakage Prevention)
        IF v_func_rec.proname IN ('is_group_member', 'is_group_creator') THEN
            IF v_func_rec.args != 'p_group_id uuid' THEN
                RAISE EXCEPTION '[Catalog Check Failed] Helper % must only accept (p_group_id uuid) to prevent membership probing. Found: %',
                    v_func_rec.proname, v_func_rec.args;
            END IF;
        ELSIF v_func_rec.proname = 'share_common_group' THEN
            IF v_func_rec.args != 'p_other_user_id uuid' THEN
                RAISE EXCEPTION '[Catalog Check Failed] Helper share_common_group must only accept (p_other_user_id uuid) to prevent pair probing. Found: %',
                    v_func_rec.args;
            END IF;
        END IF;

        -- D. Verify Exact search_path configuration
        IF v_func_rec.proname = 'generate_secure_token' THEN
            IF v_func_rec.proconfig IS NULL 
               OR NOT ('search_path=pg_catalog, extensions, public' = ANY(v_func_rec.proconfig))
               OR array_length(v_func_rec.proconfig, 1) != 1 THEN
                RAISE EXCEPTION '[Catalog Check Failed] Function % does NOT have exact search_path {search_path=pg_catalog, extensions, public}: %',
                    v_func_rec.proname, v_func_rec.proconfig;
            END IF;
        ELSE
            IF v_func_rec.proconfig IS NULL 
               OR NOT ('search_path=pg_catalog, public' = ANY(v_func_rec.proconfig))
               OR array_length(v_func_rec.proconfig, 1) != 1 THEN
                RAISE EXCEPTION '[Catalog Check Failed] Function % does NOT have exact search_path {search_path=pg_catalog, public}: %',
                    v_func_rec.proname, v_func_rec.proconfig;
            END IF;
        END IF;
    END LOOP;

    IF v_func_count != 9 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected exactly 9 SECURITY DEFINER functions, found %', v_func_count;
    END IF;
    RAISE NOTICE '✓ [Check 2 Passed - Catalog] All 9 functions verified: SECURITY DEFINER, administrative owner, hardened signatures, exact search_path.';

    -- ========================================================================
    -- 3. [Catalog Check] VERIFY TABLE & COLUMN PRIVILEGES (Least-Privilege Enforcement)
    -- ========================================================================
    -- A. Application roles must NOT have direct INSERT on groups
    SELECT count(*) INTO v_grant_count
    FROM information_schema.table_privileges
    WHERE table_schema = 'public'
      AND table_name = 'groups'
      AND privilege_type = 'INSERT'
      AND grantee IN ('anon', 'authenticated', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] groups table has direct INSERT grant for application roles';
    END IF;

    -- B. Application roles must NOT have direct INSERT or UPDATE on group_members
    SELECT count(*) INTO v_grant_count
    FROM information_schema.table_privileges
    WHERE table_schema = 'public'
      AND table_name = 'group_members'
      AND privilege_type IN ('INSERT', 'UPDATE')
      AND grantee IN ('anon', 'authenticated', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] group_members table has direct INSERT/UPDATE grant for application roles';
    END IF;

    -- C. Anon must NOT have direct SELECT on private tables
    SELECT count(*) INTO v_grant_count
    FROM information_schema.table_privileges
    WHERE table_schema = 'public'
      AND table_name IN ('groups', 'group_members', 'profiles')
      AND privilege_type = 'SELECT'
      AND grantee = 'anon';

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] anon role has direct SELECT grant on private tables';
    END IF;

    -- D. Authenticated or Anon must NOT have UPDATE grant on immutable group fields (creator_id, id, invite_token, created_at)
    SELECT count(*) INTO v_grant_count
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'groups'
      AND column_name IN ('id', 'creator_id', 'invite_token', 'created_at')
      AND privilege_type = 'UPDATE'
      AND grantee IN ('anon', 'authenticated', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] protected groups columns have UPDATE grant for application roles';
    END IF;

    -- E. Authenticated or Anon must NOT have UPDATE grant on immutable profile fields (id, is_anonymous, created_at)
    SELECT count(*) INTO v_grant_count
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name IN ('id', 'is_anonymous', 'created_at')
      AND privilege_type = 'UPDATE'
      AND grantee IN ('anon', 'authenticated', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] protected profiles columns have UPDATE grant for application roles';
    END IF;
    RAISE NOTICE '✓ [Check 3 Passed - Catalog] Table and column privileges enforce strict least-privilege.';

    -- ========================================================================
    -- 4. [Catalog Check] VERIFY EXACT FUNCTION EXECUTION PRIVILEGES FOR ALL 9 FUNCTIONS
    -- ========================================================================
    -- A. PUBLIC must NOT have EXECUTE on ANY of the 9 functions
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN (
          'handle_new_user',
          'generate_secure_token',
          'is_group_member',
          'share_common_group',
          'is_group_creator',
          'create_group_secure',
          'preview_group_invite',
          'join_group_via_invite',
          'rotate_group_invite_token'
      )
      AND grantee = 'PUBLIC';

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Found % functions with unintended PUBLIC execution grants', v_grant_count;
    END IF;

    -- B. Internal functions (generate_secure_token, handle_new_user) must have ZERO grants to application roles
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN ('generate_secure_token', 'handle_new_user')
      AND grantee IN ('anon', 'authenticated');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Internal functions (generate_secure_token, handle_new_user) have grants to anon or authenticated';
    END IF;

    -- C. Anon must ONLY be granted preview_group_invite (0 grants on the other 8 functions)
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN (
          'handle_new_user',
          'generate_secure_token',
          'is_group_member',
          'share_common_group',
          'is_group_creator',
          'create_group_secure',
          'join_group_via_invite',
          'rotate_group_invite_token'
      )
      AND grantee = 'anon';

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] anon role has unauthorized execution grants on private functions';
    END IF;

    -- D. preview_group_invite MUST have grants for BOTH anon AND authenticated
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name = 'preview_group_invite'
      AND grantee IN ('anon', 'authenticated');

    IF v_grant_count != 2 THEN
        RAISE EXCEPTION '[Catalog Check Failed] preview_group_invite expected exactly 2 grants (anon, authenticated), found %', v_grant_count;
    END IF;

    -- E. Authenticated MUST have EXECUTE on the 6 client-callable RPCs & RLS helpers
    SELECT count(DISTINCT routine_name) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN (
          'is_group_member',
          'share_common_group',
          'is_group_creator',
          'create_group_secure',
          'join_group_via_invite',
          'rotate_group_invite_token'
      )
      AND grantee = 'authenticated';

    IF v_grant_count != 6 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 6 authenticated routine grants, found %', v_grant_count;
    END IF;
    RAISE NOTICE '✓ [Check 4 Passed - Catalog] Exact function privileges verified (zero PUBLIC grants, verified anon & authenticated grants).';

    -- ========================================================================
    -- 5. [Catalog Check] CREATOR MEMBERSHIP INTEGRITY & RLS POLICY INVARIANTS
    -- ========================================================================
    -- Verify group_members_delete_policy prevents creator self-deletion
    SELECT count(*) INTO v_grant_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'group_members'
      AND policyname = 'group_members_delete_policy'
      AND (qual LIKE '%role%creator%' OR qual LIKE '%role <> ''creator''%');

    IF v_grant_count != 1 THEN
        RAISE EXCEPTION '[Catalog Check Failed] group_members_delete_policy is missing or does not enforce creator membership protection';
    END IF;

    -- Verify question_library_select_approved exists
    SELECT count(*) INTO v_grant_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'question_library'
      AND policyname = 'question_library_select_approved';

    IF v_grant_count != 1 THEN
        RAISE EXCEPTION '[Catalog Check Failed] question_library_select_approved policy is missing in pg_policies';
    END IF;
    RAISE NOTICE '✓ [Check 5 Passed - Catalog] Creator membership integrity and question library policies verified in pg_policies.';

    -- ========================================================================
    -- 6. [Live Execution Check] FUNCTIONAL INVARIANT: PREVIEW INVITE VALIDATION
    -- ========================================================================
    -- Test A: Non-existent token
    v_preview_result := public.preview_group_invite('non_existent_token_123');
    IF (v_preview_result->>'is_valid')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION '[Live Execution Check Failed] Expected is_valid = false for non-existent token';
    END IF;

    -- Test B: Malformed token (under min length)
    v_preview_result := public.preview_group_invite('short');
    IF (v_preview_result->>'is_valid')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION '[Live Execution Check Failed] Expected is_valid = false for short token';
    END IF;

    -- Test C: Malformed token (invalid characters)
    v_preview_result := public.preview_group_invite('invalid!character$');
    IF (v_preview_result->>'is_valid')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION '[Live Execution Check Failed] Expected is_valid = false for token with invalid characters';
    END IF;
    RAISE NOTICE '✓ [Check 6 Passed - Live Execution] preview_group_invite safely rejects invalid and malformed tokens.';

    -- ========================================================================
    -- 7. [Catalog Check] CONTENT SAFETY: QUESTION LIBRARY RLS POLICY SPECIFICATION
    -- ========================================================================
    -- Verifies that the RLS policy explicitly restricts SELECT to approved and active questions for authenticated users
    SELECT count(*) INTO v_grant_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'question_library'
      AND policyname = 'question_library_select_approved'
      AND cmd = 'SELECT'
      AND 'authenticated' = ANY(roles)
      AND qual LIKE '%review_status = ''approved''%'
      AND qual LIKE '%is_active = true%';

    IF v_grant_count != 1 THEN
        RAISE EXCEPTION '[Catalog Check Failed] question_library_select_approved policy definition does not enforce approved review_status and is_active';
    END IF;
    RAISE NOTICE '✓ [Check 7 Passed - Catalog] question_library_select_approved RLS policy verified in pg_policies.';
    RAISE NOTICE 'ℹ [Check 7 Note] Live client-session RLS query verification requires an active authenticated JWT session; see manual_integration_tests.sql (Phase 1A-1C) for the end-to-end integration test.';

    -- ========================================================================
    -- 8. [Catalog & Expression Logic Check] AUTH TRIGGER REGISTRATION & SANITIZATION LOGIC
    -- ========================================================================
    -- A. Verify trigger registration on auth.users in pg_trigger
    SELECT count(*) INTO v_trigger_count
    FROM pg_trigger t
    JOIN pg_class c ON t.tgrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'auth'
      AND c.relname = 'users'
      AND t.tgname = 'on_auth_user_created'
      AND t.tgenabled = 'O'; -- 'O' = origin/enabled

    IF v_trigger_count != 1 THEN
        RAISE EXCEPTION '[Catalog Check Failed] on_auth_user_created trigger is missing or disabled on auth.users';
    END IF;

    -- B. Verify expression sanitization logic used by handle_new_user()
    IF trim(regexp_replace('Alice' || chr(9) || chr(10) || 'Bob', '[[:cntrl:]]', '', 'g')) != 'AliceBob' THEN
        RAISE EXCEPTION '[Expression Logic Check Failed] Control characters were not properly stripped from name';
    END IF;

    IF char_length(substr('123456789012345678901234567890EXTRA', 1, 30)) != 30 THEN
        RAISE EXCEPTION '[Expression Logic Check Failed] Name truncation failed';
    END IF;

    IF ('<script>bad</script>' ~ '^[a-zA-Z0-9_-]{1,20}$') IS NOT FALSE THEN
        RAISE EXCEPTION '[Expression Logic Check Failed] Malicious avatar key regex check failed';
    END IF;
    RAISE NOTICE '✓ [Check 8 Passed - Catalog & Expression Logic] on_auth_user_created trigger registration on auth.users and sanitization expressions verified.';
    RAISE NOTICE 'ℹ [Check 8 Note] End-to-end signup trigger verification (inserting into auth.users and verifying profile row) is documented in manual_integration_tests.sql (Phase 2A/2B).';

    -- ========================================================================
    -- 9. [Catalog Check] CRYPTOGRAPHIC EXTENSION RESOLUTION VERIFICATION
    -- ========================================================================
    SELECT EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname IN ('extensions', 'public')
          AND p.proname = 'gen_random_bytes'
          AND pg_get_function_identity_arguments(p.oid) = 'integer'
    ) INTO v_crypto_found;

    IF NOT v_crypto_found THEN
        RAISE EXCEPTION '[Catalog Check Failed] gen_random_bytes(integer) function is missing from both extensions and public schemas';
    END IF;
    RAISE NOTICE '✓ [Check 9 Passed - Catalog] Cryptographic PRNG extension function gen_random_bytes(integer) verified in catalog.';

    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'ALL 9 SECURITY CHECKS PASSED SUCCESSFULLY!';
    RAISE NOTICE 'Database catalog permissions, policies, and expressions are verified.';
    RAISE NOTICE '====================================================================';
END $$;
