-- VibeCheck: Squad Polls — SQL Catalog & Security Verification Script
-- Run in Supabase Dashboard SQL Editor after applying 20261127000000_vibecheck_daily_loop.sql

DO $$
DECLARE
    v_func_rec RECORD;
    v_func_count INT := 0;
    v_grant_count INT;
    v_has_coins_check BOOLEAN;
    v_has_reveals_rls BOOLEAN;
    v_reveals_policy_qual TEXT;
    v_realtime_bad_count INT;
    v_direct_coin_update_count INT;
BEGIN
    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'Starting VibeCheck: Squad Polls Security & Catalog Verification';
    RAISE NOTICE '====================================================================';

    -- 1. Verify all 6 VibeCheck RPCs are SECURITY DEFINER with exact search_path
    FOR v_func_rec IN
        SELECT p.proname, p.prosecdef, p.proconfig, r.rolname AS owner_name
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        JOIN pg_roles r ON p.proowner = r.oid
        WHERE n.nspname = 'public'
          AND p.proname IN (
              'get_or_create_daily_drop',
              'submit_daily_vote',
              'reveal_my_voter',
              'get_squad_leaderboard',
              'nudge_squad_member',
              'simulate_new_day'
          )
    LOOP
        v_func_count := v_func_count + 1;

        IF NOT v_func_rec.prosecdef THEN
            RAISE EXCEPTION '[Security Check Failed] Function % is NOT SECURITY DEFINER', v_func_rec.proname;
        END IF;

        IF v_func_rec.proconfig IS NULL
           OR NOT ('search_path=pg_catalog, public' = ANY(v_func_rec.proconfig))
           OR array_length(v_func_rec.proconfig, 1) != 1 THEN
            RAISE EXCEPTION '[Security Check Failed] Function % missing hardened search_path: %',
                v_func_rec.proname, v_func_rec.proconfig;
        END IF;
    END LOOP;

    IF v_func_count != 6 THEN
        RAISE EXCEPTION '[Catalog Check Failed] Expected 6 VibeCheck RPCs, found %', v_func_count;
    END IF;
    RAISE NOTICE '✓ [Check 1 Passed] All 6 VibeCheck RPCs are SECURITY DEFINER with hardened search_path.';

    -- 2. Verify RPC grants are revoked from anon & PUBLIC
    SELECT count(*) INTO v_grant_count
    FROM information_schema.routine_privileges
    WHERE routine_schema = 'public'
      AND routine_name IN (
          'get_or_create_daily_drop',
          'submit_daily_vote',
          'reveal_my_voter',
          'get_squad_leaderboard',
          'nudge_squad_member',
          'simulate_new_day'
      )
      AND grantee IN ('anon', 'PUBLIC');

    IF v_grant_count > 0 THEN
        RAISE EXCEPTION '[Security Check Failed] Found % illegal grants for anon/PUBLIC on VibeCheck RPCs', v_grant_count;
    END IF;
    RAISE NOTICE '✓ [Check 2 Passed] VibeCheck RPCs strictly restricted to authenticated role.';

    -- 3. Verify profiles.coins cannot go below 0 and cannot be updated directly by clients
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_profiles_coins_non_negative'
          AND conrelid = 'public.profiles'::regclass
    ) INTO v_has_coins_check;

    IF NOT v_has_coins_check THEN
        RAISE EXCEPTION '[Schema Check Failed] Missing chk_profiles_coins_non_negative constraint on public.profiles';
    END IF;

    SELECT count(*) INTO v_direct_coin_update_count
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name IN ('coins', 'current_streak', 'longest_streak', 'last_voted_date')
      AND grantee IN ('anon', 'authenticated', 'PUBLIC')
      AND privilege_type = 'UPDATE';

    IF v_direct_coin_update_count > 0 THEN
        RAISE EXCEPTION '[Security Check Failed] Clients have direct UPDATE privilege on economy/streak columns';
    END IF;
    RAISE NOTICE '✓ [Check 3 Passed] Coins >= 0 enforced and direct economy column writes revoked.';

    -- 4. Verify vote_reveals RLS & target-only visibility (cannot read unrevealed or others' reveals)
    SELECT rowsecurity INTO v_has_reveals_rls
    FROM pg_tables
    WHERE schemaname = 'public' AND tablename = 'vote_reveals';

    IF NOT coalesce(v_has_reveals_rls, false) THEN
        RAISE EXCEPTION '[Security Check Failed] RLS is NOT enabled on public.vote_reveals';
    END IF;

    SELECT pg_get_expr(polqual, polrelid) INTO v_reveals_policy_qual
    FROM pg_policy
    WHERE polname = 'vote_reveals_select_target_only'
      AND polrelid = 'public.vote_reveals'::regclass;

    IF v_reveals_policy_qual IS NULL OR v_reveals_policy_qual NOT LIKE '%target_user_id = auth.uid()%' THEN
        RAISE EXCEPTION '[Security Check Failed] vote_reveals_select_target_only policy missing target_user_id = auth.uid()';
    END IF;
    RAISE NOTICE '✓ [Check 4 Passed] vote_reveals RLS strictly restricts reads to target_user_id = auth.uid().';

    -- 5. Verify round_votes and vote_reveals are excluded from supabase_realtime
    SELECT count(*) INTO v_realtime_bad_count
    FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename IN ('round_votes', 'vote_reveals');

    IF v_realtime_bad_count > 0 THEN
        RAISE EXCEPTION '[Security Violation] Private vote/reveal tables must NEVER be published to supabase_realtime!';
    END IF;
    RAISE NOTICE '✓ [Check 5 Passed] Realtime isolation verified for round_votes and vote_reveals.';

    RAISE NOTICE '====================================================================';
    RAISE NOTICE 'VibeCheck: Squad Polls Verification Completed Successfully.';
    RAISE NOTICE '====================================================================';
END;
$$;
