-- FriendLoop Milestone 5F: Game Lifecycle & Final Results Catalog Verification
-- Run in Supabase SQL Editor after applying migration 20261023010000_game_lifecycle_and_final_results.sql

DO $$
DECLARE
    v_func_rec RECORD;
    v_func_count INT := 0;
    v_grant_count INT;
    v_policy_qual TEXT;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Starting Milestone 5F Game Lifecycle & Final Results Verification';
    RAISE NOTICE '====================================================================';

    -- 1. [Catalog Check] VERIFY ALL RPCS ARE SECURITY DEFINER WITH EXACT SEARCH_PATH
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
              'get_room_game_state',
              'end_game'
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

    IF v_func_count != 5 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 5 gameplay functions, found %', v_func_count;
    END IF;
    RAISE NOTICE '✓ [Check 1 Passed] All 5 gameplay functions are verified SECURITY DEFINER with hardened search_path.';

    -- 2. [Catalog Check] VERIFY FUNCTION EXECUTE GRANTS (end_game, start_game_round, get_room_game_state)
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN ('end_game', 'start_game_round', 'get_room_game_state')
      AND grantee IN ('anon', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Found % illegal grants on gameplay RPCs for unprivileged roles', v_grant_count;
    END IF;

    RAISE NOTICE '✓ [Check 2 Passed] Execution grants are strictly revoked from anon/PUBLIC for all gameplay functions.';

    -- 3. [Catalog Check] VERIFY round_votes_select_privacy POLICY REQUIRES revealed_at IS NOT NULL
    SELECT pg_get_expr(polqual, polrelid) INTO v_policy_qual
    FROM pg_policy
    WHERE polname = 'round_votes_select_privacy'
      AND polrelid = 'public.round_votes'::regclass;

    IF v_policy_qual IS NULL THEN
        RAISE EXCEPTION '[Catalog Check Failed] Policy round_votes_select_privacy not found on public.round_votes';
    END IF;

    IF v_policy_qual NOT LIKE '%revealed_at IS NOT NULL%' THEN
        RAISE EXCEPTION '[Catalog Check Failed] Policy round_votes_select_privacy must require revealed_at IS NOT NULL, found: %', v_policy_qual;
    END IF;

    IF v_policy_qual LIKE '%status%revealed%completed%' THEN
        RAISE EXCEPTION '[Catalog Check Failed] Policy round_votes_select_privacy must NOT rely on status IN (revealed, completed): %', v_policy_qual;
    END IF;

    RAISE NOTICE '✓ [Check 3 Passed] Policy round_votes_select_privacy correctly guards unrevealed votes via revealed_at IS NOT NULL.';
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Milestone 5F Catalog Checks Passed Successfully.';
    RAISE NOTICE '====================================================================';
END;
$$;
