-- FriendLoop Manual Live Integration Tests
-- File: supabase/tests/manual_integration_tests.sql
--
-- PURPOSE:
-- These procedures verify live database behaviors that require distinct client
-- authentication sessions or external auth system interactions.
--
-- EXECUTION NOTICE:
-- Do NOT run this entire file in a single execution.
-- The tests below are organized into separated sequential phases (Setup -> Client Assertions -> Cleanup).
-- Setup and cleanup SQL must be executed separately from the client assertions.
--
-- ENVIRONMENT WARNING:
-- Run these tests ONLY in a dedicated test or staging Supabase project, or in a local Supabase CLI sandbox.
-- NEVER run against production databases or use production user accounts or data.

-- ============================================================================
-- INTEGRATION TEST 1: Live Question Library RLS Enforcement
-- ============================================================================
-- Objective: Verify that an authenticated client querying via PostgREST / Supabase Client SDK
-- can only read approved and active questions, while pending_review and inactive
-- questions are filtered out by Row-Level Security.

--------------------------------------------------------------------------------
-- Phase 1A: Admin Fixture Setup (Execute in Supabase SQL Editor as Admin)
--------------------------------------------------------------------------------
-- 1. Ensure test fixture IDs do not already exist from a previous interrupted run.
--    We clean before insert rather than using ON CONFLICT DO NOTHING, to ensure
--    we never silently reuse stale or mismatched fixtures.
DELETE FROM public.question_library
WHERE id IN (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000003'
);

-- 2. Insert fresh test fixtures covering approved/active, pending_review, and inactive states:
INSERT INTO public.question_library (
    id, prompt, category, tone, language, locale, review_status, is_active
) VALUES 
(
    '00000000-0000-0000-0000-000000000001',
    'Who is most likely to win this approved and active integration test question?',
    'everyday', 'playful', 'en', 'en-US', 'approved', true
),
(
    '00000000-0000-0000-0000-000000000002',
    'Who is most likely to see this pending review question if RLS is broken?',
    'everyday', 'playful', 'en', 'en-US', 'pending_review', true
),
(
    '00000000-0000-0000-0000-000000000003',
    'Who is most likely to see this inactive question if RLS is broken?',
    'everyday', 'playful', 'en', 'en-US', 'approved', false
);

-- IMPORTANT: Stop here. Leave Phase 1A fixtures in place and proceed to Phase 1B.
-- DO NOT execute Phase 1C cleanup until Phase 1B client assertions have completed!

--------------------------------------------------------------------------------
-- Phase 1B: Authenticated Client Query & Assertions (Execute via Client SDK)
--------------------------------------------------------------------------------
-- Run this query from your client application or test script authenticated as a regular user:
/*
  const { data, error } = await supabase
    .from('question_library')
    .select('id, prompt, review_status, is_active')
    .in('id', [
      '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000002',
      '00000000-0000-0000-0000-000000000003'
    ]);

  // Expected Assertions:
  // 1. error must be null.
  // 2. data.length must be EXACTLY 1 (only the approved and active question is visible).
  // 3. data[0].id must equal '00000000-0000-0000-0000-000000000001'.
  // 4. Fixture '...0002' (pending_review) must be ABSENT from the result set.
  // 5. Fixture '...0003' (is_active = false) must be ABSENT from the result set.
*/

--------------------------------------------------------------------------------
-- Phase 1C: Admin Fixture Cleanup (Execute in SQL Editor AFTER Phase 1B Completes)
--------------------------------------------------------------------------------
-- Execute this cleanup block ONLY after the client assertions in Phase 1B have completed:
DELETE FROM public.question_library
WHERE id IN (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000003'
);


-- ============================================================================
-- INTEGRATION TEST 2: Live Auth Trigger Signup Metadata Sanitization
-- ============================================================================
-- Objective: Verify that handle_new_user() trigger properly intercepts auth user creation,
-- strips control characters, enforces 30-char name bounds, validates avatar_key format
-- (falling back to 'avatar_1'), and provisions the corresponding public.profiles row.

--------------------------------------------------------------------------------
-- Phase 2A: Client Signup Flow (RECOMMENDED for Staging / Development Projects)
--------------------------------------------------------------------------------
-- In a dedicated staging project, execute signup through the Supabase Auth client SDK
-- or Admin Auth API. Do not use production accounts.
/*
  // Step 2A.1: Register a disposable test user with malformed/untrusted metadata
  const testTimestamp = Date.now();
  const testEmail = `staging_test_user_${testTimestamp}@example.test`;

  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: testEmail,
    password: 'TemporaryTestPassword123!',
    options: {
      data: {
        // Name containing tabs and newlines, plus overlong padding to test bounds
        display_name: "Alice\t\nControlChars_WithExtraPaddingBeyondThirtyCharacters",
        // Invalid avatar format (fails ^[a-zA-Z0-9_-]{1,20}$ regex)
        avatar_key: "invalid<script>avatar_key!"
      }
    }
  });

  if (authError) throw authError;
  const testUserId = authData.user.id;

  // Step 2A.2: Query the provisioned public.profiles row
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_key, is_anonymous')
    .eq('id', testUserId)
    .single();

  if (profileError) throw profileError;

  // Expected Assertions:
  // 1. profile row was automatically created for testUserId.
  // 2. Control characters (\t, \n) were stripped from display_name.
  // 3. display_name length is at most 30 characters:
  //    profile.display_name === "AliceControlChars_WithExtraPad" (truncated to 30 chars).
  // 4. Invalid avatar_key fell back to default:
  //    profile.avatar_key === "avatar_1".

  // Step 2A.3: Safe Cleanup via Supabase Admin Auth API
  // Delete the test auth user (cascades automatically to public.profiles)
  await supabaseAdmin.auth.admin.deleteUser(testUserId);
*/

--------------------------------------------------------------------------------
-- Phase 2B: Direct SQL Simulation (LOCAL DOCKER / CLI SANDBOX ONLY)
--------------------------------------------------------------------------------
-- Direct insertion into auth.users bypasses Supabase GoTrue auth service validation
-- and is ONLY appropriate in isolated local sandboxes.
-- Note: A database name containing 'test' or 'local' does NOT prove that a database is safe.
-- This block requires an explicit manual opt-in flag (v_enable_local_sandbox_insert := true).

DO $$
DECLARE
    -- Set to true ONLY if you are running in a personal, isolated local Docker/CLI sandbox:
    v_enable_local_sandbox_insert CONSTANT BOOLEAN := false;

    v_test_user_id UUID := '22222222-2222-2222-2222-222222222222';
    v_profile RECORD;
BEGIN
    IF NOT v_enable_local_sandbox_insert THEN
        RAISE NOTICE 'ℹ [Phase 2B Skipped] Direct auth.users SQL insertion is disabled by default.';
        RAISE NOTICE 'ℹ For staging projects, use the recommended Client Signup Flow in Phase 2A.';
        RAISE NOTICE 'ℹ To run locally in a sandbox, edit v_enable_local_sandbox_insert := true.';
        RETURN;
    END IF;

    -- Clean existing test row if present
    DELETE FROM auth.users WHERE id = v_test_user_id;

    -- Insert simulated user into auth.users (fires on_auth_user_created trigger)
    INSERT INTO auth.users (
        id, email, raw_user_meta_data, created_at, updated_at
    ) VALUES (
        v_test_user_id,
        'local_sandbox_trigger_test@example.test',
        jsonb_build_object(
            'display_name', 'Test' || chr(9) || chr(10) || 'User_OverlongPaddingExceedingLimit',
            'avatar_key', 'malicious<script>bad'
        ),
        now(), now()
    );

    -- Query created profile
    SELECT display_name, avatar_key INTO v_profile
    FROM public.profiles
    WHERE id = v_test_user_id;

    -- Verify sanitization results
    IF v_profile.display_name != substr('TestUser_OverlongPaddingExceedingLimit', 1, 30) THEN
        RAISE EXCEPTION 'Trigger test failed: display_name not sanitized/truncated as expected. Got: %', v_profile.display_name;
    END IF;

    IF v_profile.avatar_key != 'avatar_1' THEN
        RAISE EXCEPTION 'Trigger test failed: avatar_key did not fall back to avatar_1. Got: %', v_profile.avatar_key;
    END IF;

    -- Cleanup test user and profile
    DELETE FROM auth.users WHERE id = v_test_user_id;
    DELETE FROM public.profiles WHERE id = v_test_user_id;

    RAISE NOTICE '✓ [Phase 2B Passed] Local sandbox auth trigger sanitized metadata and provisioned profile successfully.';
END $$;
