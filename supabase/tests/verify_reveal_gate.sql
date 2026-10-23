-- FriendLoop Milestone 5E: Reveal Gate Verification Script
-- Run this in Supabase Dashboard SQL Editor after applying migration 20261023000000_enforce_round_reveal_gate.sql

DO $$
DECLARE
    v_func_rec RECORD;
    v_grant_count INT;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Starting Milestone 5E Reveal Gate Security & Catalog Verification';
    RAISE NOTICE '====================================================================';

    -- 1. [Catalog Check] VERIFY reveal_round_results IS SECURITY DEFINER WITH EXACT SEARCH_PATH
    SELECT p.proname, p.prosecdef, p.proconfig, r.rolname AS owner_name
    INTO v_func_rec
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    JOIN pg_roles r ON p.proowner = r.oid
    WHERE n.nspname = 'public'
      AND p.proname = 'reveal_round_results';

    IF NOT FOUND THEN
        RAISE EXCEPTION '[Catalog Check Failed] reveal_round_results function not found';
    END IF;

    IF NOT v_func_rec.prosecdef THEN
        RAISE EXCEPTION '[Catalog Check Failed] Function reveal_round_results is NOT SECURITY DEFINER';
    END IF;

    IF v_func_rec.owner_name IN ('anon', 'authenticated', 'public') THEN
        RAISE EXCEPTION '[Catalog Check Failed] Function reveal_round_results is owned by unprivileged role: %',
            v_func_rec.owner_name;
    END IF;

    IF v_func_rec.proconfig IS NULL 
       OR NOT ('search_path=pg_catalog, public' = ANY(v_func_rec.proconfig))
       OR array_length(v_func_rec.proconfig, 1) != 1 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Function reveal_round_results does NOT have exact search_path {search_path=pg_catalog, public}: %',
            v_func_rec.proconfig;
    END IF;

    RAISE NOTICE '✓ [Check 1 Passed] reveal_round_results is verified SECURITY DEFINER with hardened search_path.';

    -- 2. [Catalog Check] VERIFY FUNCTION EXECUTE GRANTS
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name = 'reveal_round_results'
      AND grantee IN ('anon', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Found % illegal grants on reveal_round_results for unprivileged roles', v_grant_count;
    END IF;

    RAISE NOTICE '✓ [Check 2 Passed] Execution grants on reveal_round_results are strictly revoked from anon/PUBLIC.';
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Milestone 5E Reveal Gate Catalog Checks Passed Successfully.';
    RAISE NOTICE '====================================================================';
END;
$$;
