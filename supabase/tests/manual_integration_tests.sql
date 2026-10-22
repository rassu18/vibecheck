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
--
-- FIXTURE LIFECYCLE & CONCURRENCY ARCHITECTURE:
-- 1. Unique Per-Run UUIDs: Never use hardcoded or fixed UUIDs across test runs.
--    Hardcoded IDs can collide with existing records or cause race conditions in concurrent runs.
--    Each test run generates 3 unique UUIDs (for approved/active, pending_review, and inactive fixtures).
-- 2. Dual Safeguards: Setup, client assertions, and cleanup all target the exact same 3 run UUIDs,
--    while additionally requiring the ownership marker tag ('friendloop_manual_test_fixture' = ANY(tags)).
--    This dual check ensures that neither an ID mismatch nor a tag query alone can accidentally
--    delete or overwrite unrelated question rows.
-- 3. Execution Sequence & Explicit ID Handoff Workflow:
--    Phase 1A: Setup — Phase 1A generates the three unique IDs via gen_random_uuid() and outputs them.
--    The operator copies those exact IDs into Phase 1B's targetFixtureIds and Phase 1C's cleanup block.
--    Do NOT generate independent IDs in Phase 1B; only the IDs generated in Phase 1A exist in the database.
--    Phase 1B: Client Assertions — Regular authenticated user client queries and validates RLS filtering on those exact IDs.
--    Phase 1C: Cleanup — Admin SQL removes the exact run fixtures using those exact IDs + tag check.

--------------------------------------------------------------------------------
-- Phase 1A: Admin Fixture Setup (Execute in Supabase SQL Editor as Admin)
--------------------------------------------------------------------------------
-- RUN FIXTURE ID GENERATION & HANDOFF WORKFLOW:
-- Phase 1A generates the three IDs using PostgreSQL gen_random_uuid() and outputs
-- them via RAISE NOTICE.
-- The operator copies those exact three IDs directly into:
--   1. Phase 1B: targetFixtureIds parameter [approvedId, pendingId, inactiveId]
--   2. Phase 1C: cleanup block variables
-- Never generate independent UUIDs in Phase 1B, as they would not match the fixtures created in Phase 1A.

DO $$
DECLARE
    -- Unique IDs generated for this test run:
    v_run_fixture_approved_id UUID := gen_random_uuid();
    v_run_fixture_pending_id  UUID := gen_random_uuid();
    v_run_fixture_inactive_id UUID := gen_random_uuid();
    v_marker_tag CONSTANT TEXT := 'friendloop_manual_test_fixture';
BEGIN
    -- 1. Idempotent pre-cleanup for this specific run:
    -- If this test run is retried with the exact same IDs, clean up prior fixtures first.
    -- DUAL SAFEGUARD: Only rows matching BOTH this run's IDs AND the ownership tag are removed.
    -- Unrelated question rows are NEVER touched or overwritten.
    DELETE FROM public.question_library
    WHERE id IN (v_run_fixture_approved_id, v_run_fixture_pending_id, v_run_fixture_inactive_id)
      AND v_marker_tag = ANY(tags);

    -- 2. Insert fresh test fixtures for this test run:
    -- Column types & constraints verified against public.question_library schema:
    --   - id: UUID
    --   - prompt: TEXT (length 10..300)
    --   - game_type: 'most_likely_to' (default)
    --   - category: 'everyday' (valid check constraint)
    --   - tone: 'playful' (valid check constraint)
    --   - language: 'en', locale: 'en-US'
    --   - tags: TEXT[] NOT NULL DEFAULT '{}' -> ARRAY[v_marker_tag]
    --   - review_status: 'approved' | 'pending_review'
    --   - is_active: true | false
    INSERT INTO public.question_library (
        id, prompt, category, tone, language, locale, tags, review_status, is_active
    ) VALUES 
    (
        v_run_fixture_approved_id,
        'Who is most likely to win this approved and active integration test question?',
        'everyday', 'playful', 'en', 'en-US', ARRAY[v_marker_tag], 'approved', true
    ),
    (
        v_run_fixture_pending_id,
        'Who is most likely to see this pending review question if RLS is broken?',
        'everyday', 'playful', 'en', 'en-US', ARRAY[v_marker_tag], 'pending_review', true
    ),
    (
        v_run_fixture_inactive_id,
        'Who is most likely to see this inactive question if RLS is broken?',
        'everyday', 'playful', 'en', 'en-US', ARRAY[v_marker_tag], 'approved', false
    );

    RAISE NOTICE '================================================================';
    RAISE NOTICE 'Phase 1A Fixtures Created Successfully for this Run:';
    RAISE NOTICE '  Approved & Active ID: %', v_run_fixture_approved_id;
    RAISE NOTICE '  Pending Review ID:    %', v_run_fixture_pending_id;
    RAISE NOTICE '  Inactive ID:          %', v_run_fixture_inactive_id;
    RAISE NOTICE '  Ownership Tag:        %', v_marker_tag;
    RAISE NOTICE '================================================================';
    RAISE NOTICE 'HANDOFF: The operator copies those exact IDs into Phase 1B (client query)';
    RAISE NOTICE 'and Phase 1C (cleanup block).';
    RAISE NOTICE '================================================================';
END $$;

-- IMPORTANT: Stop here. Leave Phase 1A fixtures in place and proceed to Phase 1B.
-- DO NOT execute Phase 1C cleanup until Phase 1B client assertions have completed!

--------------------------------------------------------------------------------
-- Phase 1B: Authenticated Client Query & Assertions (Execute via Client SDK)
--------------------------------------------------------------------------------
-- Complete, copyable TypeScript example using a regular authenticated Supabase client.
-- SECURITY RULE: NEVER use a service-role admin client here. This query must execute
-- under a standard authenticated user session so that Row-Level Security is actively enforced.
--
-- WORKFLOW: The operator copies the exact 3 IDs output by Phase 1A into targetFixtureIds:
--   [approvedId, pendingId, inactiveId]
-- Do NOT generate new or independent IDs here; query only the IDs created in Phase 1A.
/*
import type { SupabaseClient } from '@supabase/supabase-js';

export async function verifyQuestionLibraryRls(
  authenticatedUserClient: SupabaseClient,
  targetFixtureIds: [string, string, string] | string[]
): Promise<void> {
  // Input validation: require exactly three distinct fixture IDs
  if (!targetFixtureIds || targetFixtureIds.length !== 3) {
    throw new Error(
      `[Phase 1B Error] targetFixtureIds must contain exactly 3 fixture IDs (approved, pending, inactive).`
    );
  }

  const distinctIds = new Set(targetFixtureIds);
  if (distinctIds.size !== 3) {
    throw new Error(
      `[Phase 1B Error] targetFixtureIds must contain exactly 3 distinct fixture IDs; duplicate IDs were provided.`
    );
  }

  for (const id of targetFixtureIds) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error(`[Phase 1B Error] Each fixture ID in targetFixtureIds must be a non-empty string UUID.`);
    }
  }

  const { data, error } = await authenticatedUserClient
    .from('question_library')
    .select('id, prompt, review_status, is_active')
    .in('id', targetFixtureIds);

  // 1. Throw error if the query itself failed
  if (error) {
    throw new Error(`[Phase 1B Error] Query failed under authenticated role: ${error.message}`);
  }

  if (!data) {
    throw new Error('[Phase 1B Error] Query returned null or undefined data.');
  }

  // 2. Assert exactly one row is returned
  if (data.length !== 1) {
    throw new Error(
      `[Phase 1B RLS Failure] Expected exactly 1 visible question row under RLS, but got ${data.length}. ` +
      `Returned IDs: ${JSON.stringify(data.map((r: { id: string }) => r.id))}`
    );
  }

  // 3. Assert the visible row has fixture ID targetFixtureIds[0]
  const visibleRow = data[0];
  if (visibleRow.id !== targetFixtureIds[0]) {
    throw new Error(
      `[Phase 1B RLS Failure] Expected visible row ID ${targetFixtureIds[0]}, got ${visibleRow.id}`
    );
  }

  // 4. Explicitly assert that fixture IDs targetFixtureIds[1] and targetFixtureIds[2] are absent
  const returnedIdSet = new Set(data.map((r: { id: string }) => r.id));
  if (returnedIdSet.has(targetFixtureIds[1])) {
    throw new Error(
      `[Phase 1B RLS Failure] Fixture ${targetFixtureIds[1]} (pending_review) was returned under RLS!`
    );
  }
  if (returnedIdSet.has(targetFixtureIds[2])) {
    throw new Error(
      `[Phase 1B RLS Failure] Fixture ${targetFixtureIds[2]} (inactive) was returned under RLS!`
    );
  }

  console.log('✓ Phase 1B passed: exactly 1 approved/active fixture visible; pending and inactive fixtures were filtered out.');
}
*/

--------------------------------------------------------------------------------
-- Phase 1C: Admin Fixture Cleanup (Execute in SQL Editor AFTER Phase 1B Completes)
--------------------------------------------------------------------------------
-- Execute this cleanup block in the SQL Editor ONLY AFTER Phase 1B client assertions
-- have completed.
-- IMPORTANT: Phase 1C must be executed even if Phase 1B assertions fail or throw,
-- so that temporary test fixtures do not linger in the database.
--
-- DUAL OWNERSHIP SAFEGUARD:
-- 1. Explicit run fixture IDs: Must match the exact 3 UUIDs generated in Phase 1A.
-- 2. Tag check: Must match 'friendloop_manual_test_fixture' = ANY(tags).
-- BOTH conditions must be met. This ensures cleanup deletes ONLY the fixtures created
-- for this specific run, without touching unrelated questions or concurrent test fixtures.

DO $$
DECLARE
    -- Replace with the exact 3 UUIDs output by Phase 1A for this run:
    v_run_fixture_approved_id UUID := '<REPLACE_WITH_RUN_APPROVED_ID>'::UUID;
    v_run_fixture_pending_id  UUID := '<REPLACE_WITH_RUN_PENDING_ID>'::UUID;
    v_run_fixture_inactive_id UUID := '<REPLACE_WITH_RUN_INACTIVE_ID>'::UUID;
    v_marker_tag CONSTANT TEXT := 'friendloop_manual_test_fixture';
BEGIN
    DELETE FROM public.question_library
    WHERE id IN (v_run_fixture_approved_id, v_run_fixture_pending_id, v_run_fixture_inactive_id)
      AND v_marker_tag = ANY(tags);

    RAISE NOTICE '✓ Phase 1C cleanup completed for run fixtures: %, %, %',
        v_run_fixture_approved_id, v_run_fixture_pending_id, v_run_fixture_inactive_id;
END $$;

-- Or execute as a direct SQL query:
-- DELETE FROM public.question_library
-- WHERE id IN (
--     '<REPLACE_WITH_RUN_APPROVED_ID>',
--     '<REPLACE_WITH_RUN_PENDING_ID>',
--     '<REPLACE_WITH_RUN_INACTIVE_ID>'
-- )
-- AND 'friendloop_manual_test_fixture' = ANY(tags);

--------------------------------------------------------------------------------
-- Interrupted Run Recovery Procedure (If Phase 1B or 1C Was Interrupted)
--------------------------------------------------------------------------------
-- If setup succeeded in Phase 1A, but the test process was abnormally interrupted
-- (e.g., client crashed, network dropped, terminal closed) and the 3 run UUIDs were lost:
--
-- DO NOT run broad, unconstrained cleanup (e.g. DELETE FROM question_library WHERE ...).
-- Unconstrained deletion risks deleting fixtures from other actively running tests.
-- NEVER delete directly from auth.users via SQL.
--
-- Safe Recovery Steps:
-- 1. Inspect orphaned test fixtures by querying the ownership tag and created timestamp:
--    SELECT id, prompt, review_status, is_active, created_at, tags
--    FROM public.question_library
--    WHERE 'friendloop_manual_test_fixture' = ANY(tags)
--    ORDER BY created_at DESC;
--
-- 2. Verify that the rows match the test prompt text and the interrupted run timestamp.
--
-- 3. Delete ONLY the verified specific UUIDs with the ownership tag check:
--    DELETE FROM public.question_library
--    WHERE id IN ('<VERIFIED_ORPHANED_UUID_1>', '<VERIFIED_ORPHANED_UUID_2>', ...)
--      AND 'friendloop_manual_test_fixture' = ANY(tags);


-- ============================================================================
-- INTEGRATION TEST 2: Live Auth Trigger Signup Metadata Sanitization
-- ============================================================================
-- Objective: Verify that handle_new_user() trigger properly intercepts auth user creation,
-- strips control characters, enforces 30-char name bounds, validates avatar_key format
-- (falling back to 'avatar_1'), and provisions the corresponding public.profiles row.

--------------------------------------------------------------------------------
-- Phase 2A: Staging Auth Integration Test (RECOMMENDED for Staging Projects)
--------------------------------------------------------------------------------
-- In Supabase hosted/staging projects, the "Confirm email" setting is enabled by default.
-- When enabled, regular `supabase.auth.signUp()` creates an unconfirmed user and returns
-- `session === null`, so the client cannot query RLS-protected tables immediately.
--
-- Robust Staging Test Strategy:
-- 1. Use the Admin Auth API (with service role key, server-side only) to create a disposable
--    test user with `email_confirm: true`.
-- 2. Authenticate a regular client (`userClient`) as that test user via `signInWithPassword`
--    or token to establish a valid authenticated user session.
-- 3. Query `public.profiles` using the regular authenticated `userClient` (NOT the admin client).
-- 4. Verify profile creation and metadata sanitization.
-- 5. Always clean up the test user in a `finally` block using `adminClient.auth.admin.deleteUser()`,
--    and report any cleanup failures explicitly.
--
-- SECURITY WARNING:
-- NEVER expose service-role credentials to browser code, public repositories, or client bundles!
-- The admin client setup below is strictly for trusted server-side CI/test runners.
/*
import { createClient } from '@supabase/supabase-js';

export async function verifyAuthTriggerSanitizationLive(
  supabaseUrl: string,
  anonKey: string,
  serviceRoleKey: string
): Promise<void> {
  // Admin client: strictly server-side, used solely for provisioning confirmed test user & cleanup
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Regular client: used for all client-side authentication and queries under RLS
  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const timestamp = Date.now();
  const testEmail = `staging_sanitization_test_${timestamp}@example.test`;
  const testPassword = `TemporarySecret_${timestamp}!Aa1`;

  let createdUserId: string | null = null;

  try {
    // Step 2A.1: Provision disposable test user with auto-confirmed email and malformed metadata
    // Input displays: control characters (tabs, newlines), overlong string (50+ chars), and malicious avatar
    const rawMaliciousName = "Alice\t\nControlChars_WithExtraPaddingBeyondThirtyCharacters";
    const rawMaliciousAvatar = "invalid<script>alert(1)</script>_avatar!";

    const { data: createData, error: createError } = await adminClient.auth.admin.createUser({
      email: testEmail,
      password: testPassword,
      email_confirm: true, // Guarantees user is confirmed immediately regardless of project email settings
      user_metadata: {
        display_name: rawMaliciousName,
        avatar_key: rawMaliciousAvatar,
      },
    });

    if (createError) {
      throw new Error(`[Phase 2A Error] Admin createUser failed: ${createError.message}`);
    }

    if (!createData?.user?.id) {
      throw new Error('[Phase 2A Error] Admin createUser succeeded but returned no user ID.');
    }

    createdUserId = createData.user.id;

    // Step 2A.2: Sign in with regular user client to establish a valid authenticated session
    const { data: sessionData, error: sessionError } = await userClient.auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });

    if (sessionError) {
      throw new Error(`[Phase 2A Error] User signInWithPassword failed: ${sessionError.message}`);
    }

    if (!sessionData?.session?.access_token) {
      throw new Error('[Phase 2A Error] Sign in succeeded but no valid authenticated session token was established.');
    }

    // Step 2A.3: Query the provisioned public.profiles row using the regular authenticated client
    const { data: profile, error: profileError } = await userClient
      .from('profiles')
      .select('id, display_name, avatar_key, is_anonymous')
      .eq('id', createdUserId)
      .single();

    if (profileError) {
      throw new Error(`[Phase 2A Error] Failed to select profile row under authenticated session: ${profileError.message}`);
    }

    if (!profile) {
      throw new Error('[Phase 2A Trigger Failure] Profile row was NOT created by on_auth_user_created trigger!');
    }

    // Step 2A.4: Verify sanitization assertions
    // A. Verify ID matches
    if (profile.id !== createdUserId) {
      throw new Error(`[Phase 2A Assertion Failure] Profile ID mismatch: expected ${createdUserId}, got ${profile.id}`);
    }

    // B. Verify control characters (\t, \n) were stripped and string was truncated to 30 chars:
    // "AliceControlChars_WithExtraPaddingBeyondThirtyCharacters" -> "AliceControlChars_WithExtraPad" (length 30)
    const expectedName = "AliceControlChars_WithExtraPad";
    if (profile.display_name !== expectedName) {
      throw new Error(
        `[Phase 2A Assertion Failure] display_name was not properly sanitized/truncated: ` +
        `expected "${expectedName}" (len 30), got "${profile.display_name}" (len ${profile.display_name.length})`
      );
    }

    if (profile.display_name.length > 30) {
      throw new Error(`[Phase 2A Assertion Failure] display_name exceeds 30 characters: length ${profile.display_name.length}`);
    }

    if (/[\x00-\x1F\x7F]/.test(profile.display_name)) {
      throw new Error('[Phase 2A Assertion Failure] display_name still contains unstripped control characters!');
    }

    // C. Verify invalid avatar_key fell back to 'avatar_1'
    if (profile.avatar_key !== 'avatar_1') {
      throw new Error(
        `[Phase 2A Assertion Failure] avatar_key regex validation failed to fall back to 'avatar_1': got "${profile.avatar_key}"`
      );
    }

    console.log('✓ Phase 2A passed: auth trigger sanitized metadata and provisioned profile under authenticated session.');
  } finally {
    // Step 2A.5: Reliable cleanup in finally block, reporting errors if cleanup fails.
    // SAFETY: If deletion fails, do NOT attempt manual recovery by executing raw SQL DELETE against auth.users.
    // An administrator must remove the user through the supported Supabase Dashboard Auth interface
    // (Authentication -> Users -> Delete user) or an explicitly reviewed Admin Auth API recovery procedure.
    if (createdUserId) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(createdUserId);
      if (cleanupError) {
        console.error(
          `[CRITICAL Phase 2A Cleanup Failure] Failed to delete test auth user ${createdUserId} via Admin Auth API: ${cleanupError.message}. ` +
          `An administrator must remove this user through the supported Supabase Dashboard Auth interface or Admin Auth API. ` +
          `Do not bypass the Auth service by deleting directly from auth.users via raw SQL.`
        );
      } else {
        console.log(`✓ Phase 2A cleanup: test user ${createdUserId} deleted successfully.`);
      }
    }
  }
}
*/

--------------------------------------------------------------------------------
-- Phase 2B: Direct SQL Simulation (ISOLATED LOCAL DOCKER / CLI SANDBOX ONLY)
--------------------------------------------------------------------------------
-- Direct insertion into auth.users bypasses Supabase GoTrue auth service validation
-- and is ONLY appropriate in isolated local sandboxes.
--
-- SAFETY WARNING:
-- A database name, environment variable, or Boolean flag alone does NOT prove that a database
-- is safe or unshared. Never run this script against staging or production environments!
-- This block requires an explicit manual opt-in constant (v_enable_local_sandbox_insert := true).

DO $$
DECLARE
    -- Set to true ONLY if you are running in a personal, isolated local Docker/CLI sandbox:
    v_enable_local_sandbox_insert CONSTANT BOOLEAN := false;

    v_test_user_id UUID := '22222222-2222-2222-2222-222222222222';
    v_profile RECORD;
BEGIN
    IF NOT v_enable_local_sandbox_insert THEN
        RAISE NOTICE 'ℹ [Phase 2B Skipped] Direct auth.users SQL insertion is disabled by default.';
        RAISE NOTICE 'ℹ A database name or flag does not prove environment safety.';
        RAISE NOTICE 'ℹ For staging projects, use the recommended Client/Admin Signup Flow in Phase 2A.';
        RAISE NOTICE 'ℹ To run locally in an isolated sandbox, edit v_enable_local_sandbox_insert := true.';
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
