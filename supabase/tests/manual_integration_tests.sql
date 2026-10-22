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
--    OWNERSHIP SAFETY: Filtering by the 'friendloop_manual_test_fixture' tag ensures
--    we only delete fixtures previously created by this test, never unrelated question rows.
DELETE FROM public.question_library
WHERE id IN (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000003'
)
AND 'friendloop_manual_test_fixture' = ANY(tags);

-- 2. Insert fresh test fixtures covering approved/active, pending_review, and inactive states.
--    Tagged with 'friendloop_manual_test_fixture' ownership marker for safe, targeted cleanup:
INSERT INTO public.question_library (
    id, prompt, category, tone, language, locale, tags, review_status, is_active
) VALUES 
(
    '00000000-0000-0000-0000-000000000001',
    'Who is most likely to win this approved and active integration test question?',
    'everyday', 'playful', 'en', 'en-US', ARRAY['friendloop_manual_test_fixture'], 'approved', true
),
(
    '00000000-0000-0000-0000-000000000002',
    'Who is most likely to see this pending review question if RLS is broken?',
    'everyday', 'playful', 'en', 'en-US', ARRAY['friendloop_manual_test_fixture'], 'pending_review', true
),
(
    '00000000-0000-0000-0000-000000000003',
    'Who is most likely to see this inactive question if RLS is broken?',
    'everyday', 'playful', 'en', 'en-US', ARRAY['friendloop_manual_test_fixture'], 'approved', false
);

-- IMPORTANT: Stop here. Leave Phase 1A fixtures in place and proceed to Phase 1B.
-- DO NOT execute Phase 1C cleanup until Phase 1B client assertions have completed!

--------------------------------------------------------------------------------
-- Phase 1B: Authenticated Client Query & Assertions (Execute via Client SDK)
--------------------------------------------------------------------------------
-- Complete, copyable TypeScript example using a regular authenticated Supabase client.
-- SECURITY RULE: NEVER use a service-role admin client here. This query must execute
-- under a standard authenticated user session so that Row-Level Security is actively enforced.
/*
import type { SupabaseClient } from '@supabase/supabase-js';

export async function verifyQuestionLibraryRls(
  authenticatedUserClient: SupabaseClient,
  targetFixtureIds: string[] = [
    '00000000-0000-0000-0000-000000000001', // Approved & active (must be visible)
    '00000000-0000-0000-0000-000000000002', // Pending review (must be filtered out)
    '00000000-0000-0000-0000-000000000003', // Inactive (must be filtered out)
  ]
): Promise<void> {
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

  // 3. Assert the visible row has fixture ID 00000000-0000-0000-0000-000000000001
  const visibleRow = data[0];
  if (visibleRow.id !== targetFixtureIds[0]) {
    throw new Error(
      `[Phase 1B RLS Failure] Expected visible row ID ${targetFixtureIds[0]}, got ${visibleRow.id}`
    );
  }

  // 4. Explicitly assert that fixture IDs ending in 0002 and 0003 are absent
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
-- OWNERSHIP SAFETY: Filtering by the 'friendloop_manual_test_fixture' tag guarantees
-- that only fixtures created by this test are removed, never unrelated question rows.
DELETE FROM public.question_library
WHERE id IN (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000003'
)
AND 'friendloop_manual_test_fixture' = ANY(tags);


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
