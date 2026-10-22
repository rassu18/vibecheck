-- FriendLoop Milestone 2: Core Data Schema & Row-Level Security
-- Migration: 20261022000000_init_friendloop_schema.sql
-- Covers: profiles, groups, group_members, question_library (curated & reviewed)

-- Enable cryptographic extensions for secure tokens
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PROFILES (Linked to Supabase Auth)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    avatar_key TEXT NOT NULL DEFAULT 'avatar_1',
    is_anonymous BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    -- Constraints
    CONSTRAINT chk_display_name_length CHECK (char_length(trim(display_name)) >= 2 AND char_length(trim(display_name)) <= 30),
    CONSTRAINT chk_avatar_key_length CHECK (char_length(trim(avatar_key)) >= 1 AND char_length(trim(avatar_key)) <= 50)
);

CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON public.profiles(created_at);

-- Trigger to automatically create a public profile when a user signs up (anonymous or authenticated)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    v_display_name TEXT;
BEGIN
    -- Determine display name from metadata or default to guest name
    v_display_name := coalesce(
        new.raw_user_meta_data->>'display_name',
        'Guest ' || substr(new.id::text, 1, 6)
    );

    -- Ensure length limits are respected
    IF char_length(trim(v_display_name)) < 2 THEN
        v_display_name := 'Guest ' || substr(new.id::text, 1, 6);
    ELSIF char_length(trim(v_display_name)) > 30 THEN
        v_display_name := substr(trim(v_display_name), 1, 30);
    END IF;

    INSERT INTO public.profiles (id, display_name, avatar_key, is_anonymous)
    VALUES (
        new.id,
        v_display_name,
        coalesce(new.raw_user_meta_data->>'avatar_key', 'avatar_1'),
        coalesce((new.is_anonymous)::boolean, true)
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop trigger if already exists and recreate
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. GROUPS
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

    -- Constraints
    CONSTRAINT chk_group_name_length CHECK (char_length(trim(name)) >= 2 AND char_length(trim(name)) <= 50),
    CONSTRAINT chk_invite_token_length CHECK (char_length(trim(invite_token)) >= 8 AND char_length(trim(invite_token)) <= 64)
);

CREATE INDEX IF NOT EXISTS idx_groups_creator_id ON public.groups(creator_id);
CREATE INDEX IF NOT EXISTS idx_groups_invite_token ON public.groups(invite_token);
CREATE INDEX IF NOT EXISTS idx_groups_status ON public.groups(status);

-- Helper to generate cryptographically secure base62 unguessable tokens
CREATE OR REPLACE FUNCTION public.generate_secure_token(p_length INT DEFAULT 12)
RETURNS TEXT AS $$
DECLARE
    v_bytes BYTEA;
    v_chars TEXT := '23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'; -- Excludes confusing 0/O, 1/I/l
    v_result TEXT := '';
    v_index INT;
    v_chars_len INT := length(v_chars);
BEGIN
    v_bytes := gen_random_bytes(p_length);
    FOR i IN 0..(p_length - 1) LOOP
        v_index := (get_byte(v_bytes, i) % v_chars_len) + 1;
        v_result := v_result || substr(v_chars, v_index, 1);
    END LOOP;
    RETURN v_result;
END;
$$ LANGUAGE plpgsql VOLATILE;

-- ============================================================================
-- 3. GROUP MEMBERS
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
-- 5. SECURE STORED PROCEDURES (Atomic Server Actions)
-- ============================================================================

-- Function A: Atomically create a group and assign creator membership
CREATE OR REPLACE FUNCTION public.create_group_secure(
    p_name TEXT
)
RETURNS JSONB AS $$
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

    -- Clean & validate name
    v_clean_name := trim(p_name);
    IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 50 THEN
        RAISE EXCEPTION 'Group name must be between 2 and 50 characters' USING ERRCODE = '22000';
    END IF;

    -- Generate unguessable token
    v_token := public.generate_secure_token(12);

    -- Insert group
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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function B: Public preview of an invite token (avoids leaking private room members)
CREATE OR REPLACE FUNCTION public.preview_group_invite(
    p_invite_token TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_group RECORD;
    v_member_count INT;
BEGIN
    SELECT id, name, invite_enabled, status
    INTO v_group
    FROM public.groups
    WHERE invite_token = trim(p_invite_token)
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

    RETURN jsonb_build_object(
        'is_valid', true,
        'group_id', v_group.id,
        'group_name', v_group.name,
        'member_count', v_member_count
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function C: Atomically join group via invite token
CREATE OR REPLACE FUNCTION public.join_group_via_invite(
    p_invite_token TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_user_id UUID;
    v_group RECORD;
    v_existing_role TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to join group' USING ERRCODE = '42501';
    END IF;

    SELECT id, name, invite_enabled, status
    INTO v_group
    FROM public.groups
    WHERE invite_token = trim(p_invite_token)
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

    -- Insert as 'member' (never trusted client assignment)
    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_group.id, v_user_id, 'member');

    RETURN jsonb_build_object(
        'group_id', v_group.id,
        'group_name', v_group.name,
        'role', 'member',
        'already_member', false
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function D: Rotate invite token (Creator only)
CREATE OR REPLACE FUNCTION public.rotate_group_invite_token(
    p_group_id UUID
)
RETURNS JSONB AS $$
DECLARE
    v_user_id UUID;
    v_new_token TEXT;
BEGIN
    v_user_id := auth.uid();

    IF NOT EXISTS (
        SELECT 1 FROM public.groups
        WHERE id = p_group_id AND creator_id = v_user_id
    ) THEN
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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ============================================================================
-- 6. ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_library ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- PROFILES POLICIES
-- ----------------------------------------------------------------------------
-- Any user can view their own profile, or profiles of players in shared groups
CREATE POLICY "profiles_select_policy"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.group_members gm_me
        JOIN public.group_members gm_other ON gm_me.group_id = gm_other.group_id
        WHERE gm_me.user_id = auth.uid()
          AND gm_other.user_id = profiles.id
    )
);

-- Users can only update their own profile
CREATE POLICY "profiles_update_own"
ON public.profiles
FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- GROUPS POLICIES
-- ----------------------------------------------------------------------------
-- Private Room Rule: Only members of a group can view the group details.
-- A group must NOT be publicly readable merely because someone knows an invite token!
CREATE POLICY "groups_select_members_only"
ON public.groups
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = groups.id
          AND gm.user_id = auth.uid()
    )
);

-- Group creation is mediated by create_group_secure() or checked directly
CREATE POLICY "groups_insert_creator_only"
ON public.groups
FOR INSERT
TO authenticated
WITH CHECK (creator_id = auth.uid());

-- Only the creator can update group settings
CREATE POLICY "groups_update_creator_only"
ON public.groups
FOR UPDATE
TO authenticated
USING (creator_id = auth.uid())
WITH CHECK (creator_id = auth.uid());

-- Only the creator can delete/archive a group
CREATE POLICY "groups_delete_creator_only"
ON public.groups
FOR DELETE
TO authenticated
USING (creator_id = auth.uid());

-- ----------------------------------------------------------------------------
-- GROUP MEMBERS POLICIES
-- ----------------------------------------------------------------------------
-- Members can only view the member list of groups they belong to
CREATE POLICY "group_members_select_policy"
ON public.group_members
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = group_members.group_id
          AND gm.user_id = auth.uid()
    )
);

-- Members can leave a group (if not creator), or creator can remove members
CREATE POLICY "group_members_delete_policy"
ON public.group_members
FOR DELETE
TO authenticated
USING (
    (user_id = auth.uid() AND role != 'creator')
    OR EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_members.group_id
          AND g.creator_id = auth.uid()
    )
);

-- ----------------------------------------------------------------------------
-- QUESTION LIBRARY POLICIES (Content Safety Invariant)
-- ----------------------------------------------------------------------------
-- Acceptance criterion: No question may be read or played unless it has passed review!
CREATE POLICY "question_library_select_approved"
ON public.question_library
FOR SELECT
TO authenticated
USING (
    review_status = 'approved'
    AND is_active = true
);

-- No direct client inserts/updates to question library (curators only via service_role)
-- Default deny for anon/authenticated insert/update/delete.
