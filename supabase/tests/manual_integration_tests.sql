-- FriendLoop Manual Live Integration Tests
-- File: supabase/tests/manual_integration_tests.sql
--
-- PURPOSE:
-- These tests verify live database behaviors that require distinct client authentication
-- contexts or external auth system interactions (which cannot or should not be mocked
-- inside a single administrative DO block).
--
-- CAUTION:
-- Run these tests only in a dedicated test/staging Supabase project or local Supabase CLI.
-- Never run with production data. All test records created below must be cleaned up.

-- ============================================================================
-- INTEGRATION TEST 1: Live Question Library RLS Enforcement
-- ============================================================================
-- Objective: Verify that an authenticated user querying via PostgREST / Supabase Client
-- cannot read unapproved ('pending_review') or inactive ('is_active = false') questions.

-- Step 1.1: (Run as Project Admin in Supabase Dashboard SQL Editor)
-- Insert test questions with various review states:
INSERT INTO public.question_library (
    id, prompt, category, tone, language, locale, review_status, is_active
) VALUES 
(
    '00000000-0000-0000-0000-000000000001',
    'Who is most likely to win this approved integration test question?',
    'everyday', 'playful', 'en', 'en-US', 'approved', true
),
(
    '00000000-0000-0000-0000-000000000002',
    'Who is most likely to see this pending review question if RLS is broken?',
    'everyday', 'playful', 'en', 'en-US', 'pending_review', true
),
(
    '00000000-0000-0000-0000-000000000003',
    'Who is most likely to see this inactive approved question if RLS is broken?',
    'everyday', 'playful', 'en', 'en-US', 'approved', false
)
ON CONFLICT (id) DO NOTHING;

-- Step 1.2: (Run as Authenticated User via Supabase Client SDK or curl with user JWT)
-- JavaScript / TypeScript SDK test:
/*
  const { data, error } = await supabase
    .from('question_library')
    .select('id, prompt, review_status')
    .in('id', [
      '00000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000002',
      '00000000-0000-0000-0000-000000000003'
    ]);

  // Expected Assertions:
  // 1. error is null
  // 2. data.length === 1
  // 3. data[0].id === '00000000-0000-0000-0000-000000000001'
  // 4. IDs ...0002 and ...0003 are completely absent from the result set.
*/

-- Step 1.3: Cleanup Test 1 Records (Run as Admin in SQL Editor):
DELETE FROM public.question_library
WHERE id IN (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000003'
);


-- ============================================================================
-- INTEGRATION TEST 2: Live Auth Trigger Signup Metadata Sanitization
-- ============================================================================
-- Objective: Verify that handle_new_user() trigger properly intercepts auth.users INSERT,
-- strips control characters, handles overlong names, validates avatar_key format,
-- and provisions the corresponding public.profiles row.

-- Step 2.1: (Execute in a test environment with a test auth user)
-- Note: In a live app, sign up an anonymous user via client SDK:
/*
  const { data, error } = await supabase.auth.signUp({
    email: 'test_sanitization_user@example.test',
    password: 'TemporaryTestPassword123!',
    options: {
      data: {
        display_name: "Alice\t\nControlChars",
        avatar_key: "invalid<script>avatar"
      }
    }
  });

  // Verify the provisioned profile row:
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, avatar_key, is_anonymous')
    .eq('id', data.user.id)
    .single();

  // Expected Assertions:
  // 1. profile.display_name === 'AliceControlChars' (tabs and newlines stripped)
  // 2. profile.avatar_key === 'avatar_1' (invalid avatar format fell back to avatar_1)
*/

-- Step 2.2: Direct SQL Simulation in Test Environment (Run as Admin):
DO $$
DECLARE
    v_test_user_id UUID := '11111111-1111-1111-1111-111111111111';
    v_profile RECORD;
BEGIN
    -- Only run if testing in a local sandbox
    IF current_database() LIKE '%test%' OR current_database() LIKE '%local%' THEN
        -- Insert simulated user into auth.users (triggers on_auth_user_created)
        INSERT INTO auth.users (
            id, email, raw_user_meta_data, created_at, updated_at
        ) VALUES (
            v_test_user_id,
            'test_trigger_simulation@example.test',
            jsonb_build_object(
                'display_name', 'Test' || chr(9) || 'User',
                'avatar_key', 'malicious;drop_table'
            ),
            now(), now()
        );

        -- Query created profile
        SELECT display_name, avatar_key INTO v_profile
        FROM public.profiles
        WHERE id = v_test_user_id;

        -- Verify sanitization results
        IF v_profile.display_name != 'TestUser' THEN
            RAISE EXCEPTION 'Trigger test failed: Expected display_name TestUser, got %', v_profile.display_name;
        END IF;

        IF v_profile.avatar_key != 'avatar_1' THEN
            RAISE EXCEPTION 'Trigger test failed: Expected avatar_key avatar_1, got %', v_profile.avatar_key;
        END IF;

        -- Cleanup
        DELETE FROM auth.users WHERE id = v_test_user_id;
        DELETE FROM public.profiles WHERE id = v_test_user_id;
        RAISE NOTICE 'Integration Test 2 Passed: Auth trigger sanitized metadata correctly.';
    ELSE
        RAISE NOTICE 'Skipping direct auth.users INSERT simulation (not in test database).';
    END IF;
END $$;
