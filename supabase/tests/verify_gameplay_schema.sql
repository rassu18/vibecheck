-- FriendLoop Milestone 5A: Gameplay Security & Schema Verification Script
-- Run this script in the Supabase Dashboard SQL Editor (or via psql against a running PostgreSQL instance)
-- after applying migration 20261022020000_gameplay_schema.sql to verify all invariants.

DO $$
DECLARE
    v_rls_count INT;
    v_func_rec RECORD;
    v_func_count INT := 0;
    v_grant_count INT;
    v_current_user TEXT;
    v_realtime_rounds BOOLEAN;
    v_realtime_games BOOLEAN;
    v_realtime_votes BOOLEAN;
BEGIN
    SELECT current_user INTO v_current_user;
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Starting Milestone 5A Gameplay Schema & Security Verification (User: %)', v_current_user;
    RAISE NOTICE '====================================================================';

    -- 1. [Catalog Check] VERIFY RLS IS ENABLED ON ALL 3 GAMEPLAY TABLES
    SELECT count(*) INTO v_rls_count
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN ('games', 'game_rounds', 'round_votes')
      AND rowsecurity = true;

    IF v_rls_count != 3 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 3 gameplay tables with RLS enabled, found %', v_rls_count;
    END IF;
    RAISE NOTICE '✓ [Check 1 Passed] All 3 gameplay tables have Row-Level Security enabled.';

    -- 2. [Catalog Check] VERIFY ALL 4 GAMEPLAY RPCS ARE SECURITY DEFINER WITH EXACT SEARCH_PATH
    FOR v_func_rec IN
        SELECT p.proname, p.prosecdef, p.proconfig, r.rolname AS owner_name
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        JOIN pg_roles r ON p.proowner = r.oid
        WHERE n.nspname = 'public'
          AND p.proname IN (
              'start_game_round',
              'submit_round_vote',
              'reveal_round_results',
              'get_room_game_state'
          )
    LOOP
        v_func_count := v_func_count + 1;

        IF NOT v_func_rec.prosecdef THEN
            RAISE EXCEPTION '[Catalog Check Failed] Function % is NOT SECURITY DEFINER', v_func_rec.proname;
        END IF;

        IF v_func_rec.owner_name IN ('anon', 'authenticated', 'public') THEN
            RAISE EXCEPTION '[Catalog Check Failed] Function % is owned by unprivileged role: %',
                v_func_rec.proname, v_func_rec.owner_name;
        END IF;

        IF v_func_rec.proconfig IS NULL 
           OR NOT ('search_path=pg_catalog, public' = ANY(v_func_rec.proconfig))
           OR array_length(v_func_rec.proconfig, 1) != 1 THEN
            RAISE EXCEPTION '[Catalog Check Failed] Function % does NOT have exact search_path {search_path=pg_catalog, public}: %',
                v_func_rec.proname, v_func_rec.proconfig;
        END IF;
    END LOOP;

    IF v_func_count != 4 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 4 gameplay functions, found %', v_func_count;
    END IF;
    RAISE NOTICE '✓ [Check 2 Passed] All 4 gameplay functions are verified SECURITY DEFINER with hardened search_path.';

    -- 3. [Catalog Check] VERIFY NO DIRECT WRITE GRANTS ON GAMEPLAY TABLES
    SELECT count(*) INTO v_grant_count
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN ('games', 'game_rounds', 'round_votes')
      AND grantee IN ('anon', 'authenticated', 'PUBLIC')
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Found % illegal direct write grants on gameplay tables for unprivileged roles', v_grant_count;
    END IF;
    RAISE NOTICE '✓ [Check 3 Passed] Direct INSERT, UPDATE, DELETE grants are completely revoked from gameplay tables.';

    -- 4. [Catalog Check] VERIFY REALTIME PUBLICATION ISOLATION
    SELECT EXISTS (
        SELECT 1 FROM pg_catalog.pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'game_rounds'
    ) INTO v_realtime_rounds;

    SELECT EXISTS (
        SELECT 1 FROM pg_catalog.pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'games'
    ) INTO v_realtime_games;

    SELECT EXISTS (
        SELECT 1 FROM pg_catalog.pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'round_votes'
    ) INTO v_realtime_votes;

    IF NOT v_realtime_rounds OR NOT v_realtime_games THEN
        RAISE NOTICE 'Note: game_rounds and games should be in supabase_realtime in live hosted environments.';
    END IF;

    IF v_realtime_votes THEN
        RAISE EXCEPTION '[Security Violation] round_votes must NEVER be published to supabase_realtime!';
    END IF;
    RAISE NOTICE '✓ [Check 4 Passed] Realtime isolation verified: round_votes is NOT published.';

    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'All Milestone 5A Gameplay Security Checks Passed Successfully.';
    RAISE NOTICE '====================================================================';
END;
$$;
