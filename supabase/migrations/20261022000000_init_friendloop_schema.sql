-- FriendLoop Milestone 2: Hardened Core Data Schema, Functions & Row-Level Security
-- Migration: 20261022000000_init_friendloop_schema.sql
-- Covers: profiles, groups, group_members, question_library (curated & reviewed)
-- Security: Non-recursive RLS, atomic RPCs, search_path isolation, strict grants.

-- 1. Ensure cryptographic extensions exist in extensions schema (relocate if already in public)
CREATE SCHEMA IF NOT EXISTS extensions;

DO $$
DECLARE
    v_ext_schema TEXT;
    v_has_gen_random_bytes BOOLEAN := false;
BEGIN
    SELECT n.nspname INTO v_ext_schema
    FROM pg_extension e
    JOIN pg_namespace n ON e.extnamespace = n.oid
    WHERE e.extname = 'pgcrypto';

    IF v_ext_schema IS NULL THEN
        CREATE EXTENSION "pgcrypto" WITH SCHEMA extensions;
        v_ext_schema := 'extensions';
    ELSIF v_ext_schema != 'extensions' THEN
        BEGIN
            ALTER EXTENSION "pgcrypto" SET SCHEMA extensions;
            v_ext_schema := 'extensions';
        EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'pgcrypto extension schema could not be relocated from % (insufficient privilege); retaining in %',
                v_ext_schema, v_ext_schema;
        END;
    END IF;

    -- Verify gen_random_bytes(integer) is available in extensions or public
    SELECT EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname IN ('extensions', 'public')
          AND p.proname = 'gen_random_bytes'
          AND pg_get_function_identity_arguments(p.oid) = 'integer'
    ) INTO v_has_gen_random_bytes;

    IF NOT v_has_gen_random_bytes THEN
        RAISE EXCEPTION 'pgcrypto extension verification failed: gen_random_bytes(integer) not found in extensions or public schema'
            USING HINT = 'Ensure pgcrypto extension is installed in schema extensions or public.';
    END IF;
END $$;

-- ============================================================================
-- 1. PROFILES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    avatar_key TEXT NOT NULL DEFAULT 'avatar_1',
    is_anonymous BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    -- Constraints & Input Validation
    CONSTRAINT chk_display_name_length CHECK (char_length(trim(display_name)) >= 2 AND char_length(trim(display_name)) <= 30),
    CONSTRAINT chk_avatar_key_format CHECK (avatar_key ~ '^[a-zA-Z0-9_-]{1,20}$')
);

CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON public.profiles(created_at);

-- Profile provisioner trigger on auth.users (hardened search_path & input sanitization)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_raw_name TEXT;
    v_clean_name TEXT;
    v_avatar_key TEXT;
BEGIN
    v_raw_name := new.raw_user_meta_data->>'display_name';

    IF v_raw_name IS NOT NULL THEN
        -- Strip control characters using POSIX [[:cntrl:]] (PostgreSQL-safe without null-byte syntax)
        v_clean_name := trim(regexp_replace(v_raw_name, '[[:cntrl:]]', '', 'g'));
        IF char_length(v_clean_name) < 2 THEN
            v_clean_name := 'Guest ' || substr(new.id::text, 1, 6);
        ELSIF char_length(v_clean_name) > 30 THEN
            v_clean_name := substr(v_clean_name, 1, 30);
        END IF;
    ELSE
        v_clean_name := 'Guest ' || substr(new.id::text, 1, 6);
    END IF;

    -- Validate avatar_key against strict format, falling back to 'avatar_1'
    v_avatar_key := new.raw_user_meta_data->>'avatar_key';
    IF v_avatar_key IS NULL OR NOT (v_avatar_key ~ '^[a-zA-Z0-9_-]{1,20}$') THEN
        v_avatar_key := 'avatar_1';
    END IF;

    INSERT INTO public.profiles (id, display_name, avatar_key, is_anonymous)
    VALUES (
        new.id,
        v_clean_name,
        v_avatar_key,
        coalesce((new.is_anonymous)::boolean, true)
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. GROUPS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    invite_token TEXT NOT NULL UNIQUE,
    invite_enabled BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    -- Constraints & Input Validation
    CONSTRAINT chk_group_name_length CHECK (char_length(trim(name)) >= 2 AND char_length(trim(name)) <= 50),
    CONSTRAINT chk_invite_token_format CHECK (invite_token ~ '^[a-zA-Z0-9_-]{8,64}$')
);

CREATE INDEX IF NOT EXISTS idx_groups_creator_id ON public.groups(creator_id);
CREATE INDEX IF NOT EXISTS idx_groups_invite_token ON public.groups(invite_token);
CREATE INDEX IF NOT EXISTS idx_groups_status ON public.groups(status);

-- ============================================================================
-- 3. GROUP MEMBERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('creator', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    -- Guarantee each user can only join a group once
    CONSTRAINT uq_group_member UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON public.group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON public.group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_role ON public.group_members(role);

-- ============================================================================
-- 4. QUESTION LIBRARY (Curated & Reviewed Content)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.question_library (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prompt TEXT NOT NULL,
    game_type TEXT NOT NULL DEFAULT 'most_likely_to' CHECK (game_type IN ('most_likely_to')),
    category TEXT NOT NULL CHECK (category IN ('everyday', 'hobbies', 'food', 'travel', 'entertainment', 'gaming', 'sports')),
    tone TEXT NOT NULL DEFAULT 'playful' CHECK (tone IN ('playful', 'absurd', 'lighthearted', 'thoughtful')),
    language TEXT NOT NULL DEFAULT 'en',
    locale TEXT NOT NULL DEFAULT 'en-US',
    age_suitability TEXT NOT NULL DEFAULT 'all_ages' CHECK (age_suitability IN ('all_ages', 'teen', 'mature_17_plus')),
    tags TEXT[] NOT NULL DEFAULT '{}',
    review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (review_status IN ('pending_review', 'approved', 'rejected')),
    reviewed_at TIMESTAMPTZ,
    reviewer_notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    -- Constraints
    CONSTRAINT chk_prompt_length CHECK (char_length(trim(prompt)) >= 10 AND char_length(trim(prompt)) <= 300)
);

CREATE INDEX IF NOT EXISTS idx_questions_review_active ON public.question_library(review_status, is_active);
CREATE INDEX IF NOT EXISTS idx_questions_category_locale ON public.question_library(category, locale);

-- ============================================================================
-- 5. SECURE INTERNAL HELPERS (Bypass Recursive RLS Safely)
-- ============================================================================

-- Internal secure token generator (bounded input length, restricted from PUBLIC)
CREATE OR REPLACE FUNCTION public.generate_secure_token(p_length INT DEFAULT 12)
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, extensions, public
AS $$
DECLARE
    v_bytes BYTEA;
    v_chars CONSTANT TEXT := '23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'; -- excludes 0/O, 1/I/l
    v_result TEXT := '';
    v_index INT;
    v_chars_len CONSTANT INT := length(v_chars);
    v_len INT;
BEGIN
    -- Bound length strictly between 8 and 64
    IF p_length IS NULL OR p_length < 8 THEN
        v_len := 8;
    ELSIF p_length > 64 THEN
        v_len := 64;
    ELSE
        v_len := p_length;
    END IF;

    -- Attempt resolution from extensions schema first, fallback to public with explicit diagnostic error
    BEGIN
        v_bytes := extensions.gen_random_bytes(v_len);
    EXCEPTION WHEN undefined_function THEN
        BEGIN
            v_bytes := public.gen_random_bytes(v_len);
        EXCEPTION WHEN undefined_function THEN
            RAISE EXCEPTION 'Cryptographic PRNG failure: gen_random_bytes() is not available in extensions or public schemas'
                USING ERRCODE = '0A000';
        END;
    END;
    FOR i IN 0..(v_len - 1) LOOP
        v_index := (get_byte(v_bytes, i) % v_chars_len) + 1;
        v_result := v_result || substr(v_chars, v_index, 1);
    END LOOP;
    RETURN v_result;
END;
$$;

-- Non-recursive helper: checks if the current caller (auth.uid()) is a member of a group.
-- Hardcodes auth.uid() to eliminate information leakage (cannot probe arbitrary user IDs).
CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.group_members
        WHERE group_id = p_group_id
          AND user_id = auth.uid()
    );
$$;

-- Non-recursive helper: checks if another user shares at least one mutual group with the current caller (auth.uid()).
-- Used by profiles_select_policy to prevent recursive RLS queries on group_members.
-- Note: An authenticated caller can test whether a target user shares a room with them (also detectable via SELECT on profiles),
-- but cannot probe mutual membership between arbitrary third-party user pairs.
CREATE OR REPLACE FUNCTION public.share_common_group(p_other_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.group_members gm1
        JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id
        WHERE gm1.user_id = p_other_user_id
          AND gm2.user_id = auth.uid()
          AND p_other_user_id IS NOT NULL
          AND auth.uid() IS NOT NULL
    );
$$;

-- Non-recursive helper: checks if the current caller (auth.uid()) is the room creator.
-- Hardcodes auth.uid() to eliminate information leakage (cannot probe arbitrary creator relationships).
CREATE OR REPLACE FUNCTION public.is_group_creator(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.groups
        WHERE id = p_group_id
          AND creator_id = auth.uid()
    );
$$;

-- ============================================================================
-- 6. APPLICATION RPCS (Atomic, Authorized Server Procedures)
-- ============================================================================

-- Function A: Atomically create group & creator membership (direct table INSERT is revoked)
CREATE OR REPLACE FUNCTION public.create_group_secure(
    p_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id UUID;
    v_clean_name TEXT;
    v_token TEXT;
    v_new_group_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to create a group' USING ERRCODE = '42501';
    END IF;

    -- Validate input bounds & strip control chars
    v_clean_name := trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
    IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 50 THEN
        RAISE EXCEPTION 'Group name must be between 2 and 50 characters' USING ERRCODE = '22000';
    END IF;

    -- Generate secure unguessable 12-char token
    v_token := public.generate_secure_token(12);

    -- Atomically insert group
    INSERT INTO public.groups (name, creator_id, invite_token, status)
    VALUES (v_clean_name, v_user_id, v_token, 'active')
    RETURNING id INTO v_new_group_id;

    -- Atomically assign creator role in group_members
    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_new_group_id, v_user_id, 'creator');

    RETURN jsonb_build_object(
        'group_id', v_new_group_id,
        'name', v_clean_name,
        'invite_token', v_token,
        'role', 'creator'
    );
END;
$$;

-- Function B: Public preview of an invite token (avoids leaking private room members)
CREATE OR REPLACE FUNCTION public.preview_group_invite(
    p_invite_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_clean_token TEXT;
    v_group RECORD;
    v_member_count INT;
BEGIN
    v_clean_token := trim(coalesce(p_invite_token, ''));

    -- Validate token length and format before query
    IF char_length(v_clean_token) < 8 OR char_length(v_clean_token) > 64 OR NOT (v_clean_token ~ '^[a-zA-Z0-9_-]+$') THEN
        RETURN jsonb_build_object(
            'is_valid', false,
            'message', 'Invite link is invalid or malformed.'
        );
    END IF;

    SELECT id, name, invite_enabled, status
    INTO v_group
    FROM public.groups
    WHERE invite_token = v_clean_token
      AND status = 'active';

    IF NOT FOUND OR NOT v_group.invite_enabled THEN
        RETURN jsonb_build_object(
            'is_valid', false,
            'message', 'Invite link is invalid, expired, or disabled.'
        );
    END IF;

    SELECT count(*) INTO v_member_count
    FROM public.group_members
    WHERE group_id = v_group.id;

    -- Return strictly sanitized public preview metadata
    RETURN jsonb_build_object(
        'is_valid', true,
        'group_id', v_group.id,
        'group_name', v_group.name,
        'member_count', v_member_count
    );
END;
$$;

-- Function C: Atomically join group via invite token
CREATE OR REPLACE FUNCTION public.join_group_via_invite(
    p_invite_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id UUID;
    v_clean_token TEXT;
    v_group RECORD;
    v_existing_role TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to join group' USING ERRCODE = '42501';
    END IF;

    v_clean_token := trim(coalesce(p_invite_token, ''));
    IF char_length(v_clean_token) < 8 OR char_length(v_clean_token) > 64 OR NOT (v_clean_token ~ '^[a-zA-Z0-9_-]+$') THEN
        RAISE EXCEPTION 'Invalid invite token format' USING ERRCODE = '22000';
    END IF;

    SELECT id, name, invite_enabled, status
    INTO v_group
    FROM public.groups
    WHERE invite_token = v_clean_token
      AND status = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Group not found or invite token is invalid' USING ERRCODE = 'P0002';
    END IF;

    IF NOT v_group.invite_enabled THEN
        RAISE EXCEPTION 'Invites for this group are currently paused' USING ERRCODE = '22000';
    END IF;

    -- Check if user is already a member
    SELECT role INTO v_existing_role
    FROM public.group_members
    WHERE group_id = v_group.id AND user_id = v_user_id;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'group_id', v_group.id,
            'group_name', v_group.name,
            'role', v_existing_role,
            'already_member', true
        );
    END IF;

    -- Assign 'member' role strictly on server (client cannot self-assign role)
    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_group.id, v_user_id, 'member');

    RETURN jsonb_build_object(
        'group_id', v_group.id,
        'group_name', v_group.name,
        'role', 'member',
        'already_member', false
    );
END;
$$;

-- Function D: Rotate invite token (Room creator only)
CREATE OR REPLACE FUNCTION public.rotate_group_invite_token(
    p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id UUID;
    v_new_token TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_group_id IS NULL THEN
        RAISE EXCEPTION 'Group ID is required' USING ERRCODE = '22000';
    END IF;

    IF NOT public.is_group_creator(p_group_id) THEN
        RAISE EXCEPTION 'Only the room creator can rotate the invite token' USING ERRCODE = '42501';
    END IF;

    v_new_token := public.generate_secure_token(12);

    UPDATE public.groups
    SET invite_token = v_new_token,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_group_id;

    RETURN jsonb_build_object(
        'group_id', p_group_id,
        'new_invite_token', v_new_token
    );
END;
$$;

-- ============================================================================
-- 7. ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_library ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- PROFILES POLICIES (Uses non-recursive share_common_group)
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_policy"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    id = auth.uid()
    OR public.share_common_group(id)
);

CREATE POLICY "profiles_update_own"
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- GROUPS POLICIES (Uses non-recursive is_group_member & is_group_creator)
-- ----------------------------------------------------------------------------
-- Members only can select group details (knowing invite token does NOT grant SELECT)
CREATE POLICY "groups_select_members_only"
ON public.groups
FOR SELECT
TO authenticated
USING (
    public.is_group_member(id)
);

-- Note: Direct INSERT is intentionally NOT permitted via RLS or grants.
-- Groups must be created through create_group_secure() to guarantee atomic creator membership.

-- Only creator can update group name, status, or invite_enabled
CREATE POLICY "groups_update_creator_only"
ON public.groups
FOR UPDATE
TO authenticated
USING (creator_id = auth.uid())
WITH CHECK (creator_id = auth.uid());

-- Only creator can delete/archive group
CREATE POLICY "groups_delete_creator_only"
ON public.groups
FOR DELETE
TO authenticated
USING (creator_id = auth.uid());

-- ----------------------------------------------------------------------------
-- GROUP MEMBERS POLICIES (Uses non-recursive is_group_member & is_group_creator)
-- ----------------------------------------------------------------------------
-- Members can view the member roster of groups they belong to
CREATE POLICY "group_members_select_policy"
ON public.group_members
FOR SELECT
TO authenticated
USING (
    public.is_group_member(group_id)
);

-- Note: Direct INSERT or UPDATE is intentionally NOT permitted via RLS or grants.
-- Memberships must be created via create_group_secure() or join_group_via_invite().

-- A member can leave (if not creator), or the creator can kick members.
-- Enforces creator membership integrity: a creator cannot delete their own creator row while the group exists.
CREATE POLICY "group_members_delete_policy"
ON public.group_members
FOR DELETE
TO authenticated
USING (
    role != 'creator'
    AND (
        user_id = auth.uid()
        OR public.is_group_creator(group_id)
    )
);

-- ----------------------------------------------------------------------------
-- QUESTION LIBRARY POLICIES (Mandatory Content Safety Enforcement)
-- ----------------------------------------------------------------------------
-- Clients can only read approved, active questions.
CREATE POLICY "question_library_select_approved"
ON public.question_library
FOR SELECT
TO authenticated
USING (
    review_status = 'approved'
    AND is_active = true
);

-- ============================================================================
-- 8. TABLE PRIVILEGE GRANTS (Least-Privilege Enforcement)
-- ============================================================================

-- Revoke all direct permissions from public/anon/authenticated
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.groups FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.group_members FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.question_library FROM PUBLIC, anon, authenticated;

-- PROFILES: Authenticated can read (via RLS) and update only safe profile columns
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (display_name, avatar_key, updated_at) ON TABLE public.profiles TO authenticated;

-- GROUPS: Authenticated can read (via RLS) and update safe fields (creator only via RLS).
-- Crucial: NO INSERT grant! Enforces atomic create_group_secure() RPC.
GRANT SELECT ON TABLE public.groups TO authenticated;
GRANT UPDATE (name, status, invite_enabled, updated_at), DELETE ON TABLE public.groups TO authenticated;

-- GROUP_MEMBERS: Authenticated can read (via RLS) and delete (leave/kick via RLS).
-- Crucial: NO INSERT or UPDATE grant! Enforces join_group_via_invite() RPC.
GRANT SELECT, DELETE ON TABLE public.group_members TO authenticated;

-- QUESTION_LIBRARY: Authenticated can read approved questions (via RLS).
GRANT SELECT ON TABLE public.question_library TO authenticated;

-- ============================================================================
-- 9. FUNCTION PRIVILEGE GRANTS (Explicit Execution Control)
-- ============================================================================

-- Internal functions: revoked from public/anon/authenticated
REVOKE ALL ON FUNCTION public.generate_secure_token(INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- RLS helper functions: granted to authenticated
REVOKE ALL ON FUNCTION public.is_group_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.share_common_group(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.share_common_group(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.is_group_creator(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_creator(UUID) TO authenticated;

-- Application RPCs:
-- Preview is accessible to both anon & authenticated (returns only public metadata)
REVOKE ALL ON FUNCTION public.preview_group_invite(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_group_invite(TEXT) TO anon, authenticated;

-- Group creation & join require authenticated sessions
REVOKE ALL ON FUNCTION public.create_group_secure(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group_secure(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.join_group_via_invite(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_group_via_invite(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.rotate_group_invite_token(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_group_invite_token(UUID) TO authenticated;
