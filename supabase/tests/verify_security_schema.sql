-- FriendLoop Security & Schema Verification Script
-- Run this script in the Supabase Dashboard SQL Editor (or via psql against a running PostgreSQL instance)
-- after applying migrations to verify all security invariants and Row-Level Security configurations.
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
    v_policy_count INT;
BEGIN
    RAISE NOTICE '=========================================================';
    RAISE NOTICE 'Starting FriendLoop Schema & Security Verification (Live DB)';
    RAISE NOTICE '=========================================================';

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
    -- 2. [Catalog Check] VERIFY ALL 9 SECURITY DEFINER FUNCTIONS & EXACT SEARCH PATH
    -- ========================================================================
    FOR v_func_rec IN
        SELECT p.proname, p.prosecdef, p.proconfig
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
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

        -- Check SECURITY DEFINER flag
        IF NOT v_func_rec.prosecdef THEN
            RAISE EXCEPTION '[Catalog Check Failed] Function % is NOT defined as SECURITY DEFINER', v_func_rec.proname;
        END IF;

        -- Check exact search_path matches expected configuration
        IF v_func_rec.proname = 'generate_secure_token' THEN
            -- Cryptographic generator requires extensions schema for pgcrypto
            IF v_func_rec.proconfig IS NULL 
               OR NOT ('search_path=pg_catalog, extensions, public' = ANY(v_func_rec.proconfig))
               OR array_length(v_func_rec.proconfig, 1) != 1 THEN
                RAISE EXCEPTION '[Catalog Check Failed] Function % does NOT have exact search_path {search_path=pg_catalog, extensions, public}: %',
                    v_func_rec.proname, v_func_rec.proconfig;
            END IF;
        ELSE
            -- All other 8 helpers, RPCs, and triggers must be strictly locked to pg_catalog, public
            IF v_func_rec.proconfig IS NULL 
               OR NOT ('search_path=pg_catalog, public' = ANY(v_func_rec.proconfig))
               OR array_length(v_func_rec.proconfig, 1) != 1 THEN
                RAISE EXCEPTION '[Catalog Check Failed] Function % does NOT have exact search_path {search_path=pg_catalog, public}: %',
                    v_func_rec.proname, v_func_rec.proconfig;
            END IF;
        END IF;
    END LOOP;

    IF v_func_count != 9 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 9 SECURITY DEFINER functions, found %', v_func_count;
    END IF;
    RAISE NOTICE '✓ [Check 2 Passed - Catalog] All 9 functions verified: SECURITY DEFINER with exact expected search_path.';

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

    -- D. Authenticated must NOT have UPDATE grant on immutable group fields (creator_id, id, invite_token, created_at)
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

    -- E. Authenticated must NOT have UPDATE grant on immutable profile fields (id, is_anonymous, created_at)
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
    RAISE NOTICE '✓ [Check 3 Passed - Catalog] Table and column privileges enforce strict least-privilege (no direct group/member INSERT, no protected column UPDATE).';

    -- ========================================================================
    -- 4. [Catalog Check] VERIFY FUNCTION EXECUTION PRIVILEGES
    -- ========================================================================
    -- A. generate_secure_token & handle_new_user must NOT be executable by application roles
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN ('generate_secure_token', 'handle_new_user')
      AND grantee IN ('anon', 'authenticated', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Internal functions (generate_secure_token, handle_new_user) are accessible to application roles';
    END IF;

    -- B. Group creation, join, and token rotation must NOT be executable by anon or PUBLIC
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN ('create_group_secure', 'join_group_via_invite', 'rotate_group_invite_token')
      AND grantee IN ('anon', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Authenticated RPCs are executable by anon or PUBLIC';
    END IF;

    -- C. preview_group_invite MUST be granted to anon and authenticated
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name = 'preview_group_invite'
      AND grantee IN ('anon', 'authenticated');

    IF v_grant_count < 2 THEN
        RAISE EXCEPTION '[Catalog Check Failed] preview_group_invite is missing grants for anon or authenticated';
    END IF;
    RAISE NOTICE '✓ [Check 4 Passed - Catalog] Function privileges strictly restrict internal functions and enforce authentication.';

    -- ========================================================================
    -- 5. [Live Execution Check] FUNCTIONAL INVARIANT TEST: PREVIEW INVITE VALIDATION
    -- ========================================================================
    -- Test 1: Non-existent token
    v_preview_result := public.preview_group_invite('non_existent_token_123');
    IF (v_preview_result->>'is_valid')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION '[Live Execution Check Failed] Expected is_valid = false for non-existent token';
    END IF;

    -- Test 2: Malformed token (under min length)
    v_preview_result := public.preview_group_invite('short');
    IF (v_preview_result->>'is_valid')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION '[Live Execution Check Failed] Expected is_valid = false for short token';
    END IF;

    -- Test 3: Malformed token (invalid characters)
    v_preview_result := public.preview_group_invite('invalid!character$');
    IF (v_preview_result->>'is_valid')::boolean IS NOT FALSE THEN
        RAISE EXCEPTION '[Live Execution Check Failed] Expected is_valid = false for token with invalid characters';
    END IF;
    RAISE NOTICE '✓ [Check 5 Passed - Live Execution] preview_group_invite safely rejects invalid and malformed tokens.';

    -- ========================================================================
    -- 6. [Catalog Check] QUESTION LIBRARY CONTENT SAFETY POLICY VERIFICATION
    -- ========================================================================
    SELECT count(*) INTO v_policy_count
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'question_library'
      AND policyname = 'question_library_select_approved';

    IF v_policy_count != 1 THEN
        RAISE EXCEPTION '[Catalog Check Failed] question_library_select_approved policy is missing in pg_policies';
    END IF;
    RAISE NOTICE '✓ [Check 6 Passed - Catalog] Question library content safety policy verified in pg_policies.';

    RAISE NOTICE '=========================================================';
    RAISE NOTICE 'ALL 6 LIVE SECURITY CHECKS PASSED SUCCESSFULLY!';
    RAISE NOTICE 'The database schema and RLS policies are verified.';
    RAISE NOTICE '=========================================================';
END $$;
