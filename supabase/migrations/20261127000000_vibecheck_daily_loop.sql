-- VibeCheck: Squad Polls — Daily Asynchronous Loop, Economy & Curiosity Reveals
-- Migration: 20261127000000_vibecheck_daily_loop.sql
-- Forward-compatible migration on top of 20261023010000_game_lifecycle_and_final_results.sql.
--
-- Covers:
--   1. Profiles economy & streaks (coins, current_streak, longest_streak, last_voted_date)
--   2. Squads enhancements (5-char uppercase invite_code, group_streak, last_streak_date, last_nudged_at)
--   3. Daily drops & vote_reveals schema with strict RLS (target_user_id = auth.uid())
--   4. Authoritative SECURITY DEFINER RPCs:
--      - get_or_create_daily_drop(p_group_id)
--      - submit_daily_vote(p_round_id, p_target_user_id)
--      - reveal_my_voter(p_round_id)
--      - get_squad_leaderboard(p_group_id)
--      - nudge_squad_member(p_group_id, p_target_user_id)
--      - simulate_new_day(p_group_id)
--      - Updated create_group_secure, preview_group_invite, join_group_via_invite for 5-char invite_code

-- ============================================================================
-- 1. PROFILES ECONOMY & STREAKS
-- ============================================================================
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 100,
    ADD COLUMN IF NOT EXISTS current_streak INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS longest_streak INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS last_voted_date DATE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_profiles_coins_non_negative'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT chk_profiles_coins_non_negative CHECK (coins >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_profiles_streaks_non_negative'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT chk_profiles_streaks_non_negative CHECK (current_streak >= 0 AND longest_streak >= 0);
    END IF;
END $$;

-- ============================================================================
-- 2. SQUADS (GROUPS & GROUP MEMBERS) ENHANCEMENTS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.generate_squad_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, extensions, public
AS $$
DECLARE
    v_bytes BYTEA;
    -- Unambiguous uppercase alphanumeric characters (excludes 0, O, 1, I)
    v_chars CONSTANT TEXT := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    v_chars_len CONSTANT INT := length(v_chars);
    v_result TEXT := '';
    v_index INT;
BEGIN
    BEGIN
        v_bytes := extensions.gen_random_bytes(5);
    EXCEPTION WHEN undefined_function THEN
        v_bytes := public.gen_random_bytes(5);
    END;

    FOR i IN 0..4 LOOP
        v_index := (get_byte(v_bytes, i) % v_chars_len) + 1;
        v_result := v_result || substr(v_chars, v_index, 1);
    END LOOP;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_squad_invite_code() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.groups
    ADD COLUMN IF NOT EXISTS invite_code TEXT,
    ADD COLUMN IF NOT EXISTS group_streak INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_streak_date DATE;

-- Backfill invite_code for any existing groups without one
DO $$
DECLARE
    v_grp RECORD;
    v_code TEXT;
    v_attempts INT;
BEGIN
    FOR v_grp IN SELECT id FROM public.groups WHERE invite_code IS NULL LOOP
        v_attempts := 0;
        LOOP
            v_code := public.generate_squad_invite_code();
            BEGIN
                UPDATE public.groups SET invite_code = v_code WHERE id = v_grp.id;
                EXIT;
            EXCEPTION WHEN unique_violation THEN
                v_attempts := v_attempts + 1;
                IF v_attempts >= 10 THEN
                    RAISE EXCEPTION 'Failed to generate unique 5-char invite_code';
                END IF;
            END;
        END LOOP;
    END LOOP;
END $$;

ALTER TABLE public.groups
    ALTER COLUMN invite_code SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_groups_invite_code'
          AND conrelid = 'public.groups'::regclass
    ) THEN
        ALTER TABLE public.groups
            ADD CONSTRAINT uq_groups_invite_code UNIQUE (invite_code);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_groups_invite_code_format'
          AND conrelid = 'public.groups'::regclass
    ) THEN
        ALTER TABLE public.groups
            ADD CONSTRAINT chk_groups_invite_code_format
            CHECK (invite_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$');
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_groups_invite_code ON public.groups(invite_code);

ALTER TABLE public.group_members
    ADD COLUMN IF NOT EXISTS last_nudged_at TIMESTAMPTZ;

-- ============================================================================
-- 3. DAILY DROPS & VOTE REVEALS SCHEMA
-- ============================================================================
ALTER TABLE public.games
    ADD COLUMN IF NOT EXISTS game_mode TEXT NOT NULL DEFAULT 'classic',
    ADD COLUMN IF NOT EXISTS drop_date DATE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_games_mode'
          AND conrelid = 'public.games'::regclass
    ) THEN
        ALTER TABLE public.games
            ADD CONSTRAINT chk_games_mode CHECK (game_mode IN ('classic', 'daily_drop'));
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_drop_per_group_date
    ON public.games(group_id, drop_date)
    WHERE game_mode = 'daily_drop' AND drop_date IS NOT NULL;

ALTER TABLE public.game_rounds
    ADD COLUMN IF NOT EXISTS question_index SMALLINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_game_rounds_question_index'
          AND conrelid = 'public.game_rounds'::regclass
    ) THEN
        ALTER TABLE public.game_rounds
            ADD CONSTRAINT chk_game_rounds_question_index
            CHECK (question_index IS NULL OR (question_index >= 1 AND question_index <= 3));
    END IF;
END $$;

-- Vote Reveals Table: Stores paid 50-coin reveals of who voted for the caller
CREATE TABLE IF NOT EXISTS public.vote_reveals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    round_id UUID NOT NULL REFERENCES public.game_rounds(id) ON DELETE CASCADE,
    target_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    voter_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    revealed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    CONSTRAINT uq_vote_reveal UNIQUE (round_id, target_user_id, voter_user_id)
);

CREATE INDEX IF NOT EXISTS idx_vote_reveals_round_target
    ON public.vote_reveals(round_id, target_user_id);

ALTER TABLE public.vote_reveals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vote_reveals_select_target_only" ON public.vote_reveals;
CREATE POLICY "vote_reveals_select_target_only"
ON public.vote_reveals
FOR SELECT
TO authenticated
USING (
    target_user_id = auth.uid()
);

REVOKE ALL ON TABLE public.vote_reveals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vote_reveals TO authenticated;

-- ============================================================================
-- 4. UPDATE GROUP INVITE RPCS FOR 5-CHAR INVITE CODE SUPPORT
-- ============================================================================
CREATE OR REPLACE FUNCTION public.create_group_secure(p_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id UUID;
    v_clean_name TEXT;
    v_token TEXT;
    v_code TEXT;
    v_group_id UUID;
    v_attempts INT := 0;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to create a group' USING ERRCODE = '42501';
    END IF;

    v_clean_name := trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
    IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 50 THEN
        RAISE EXCEPTION 'Group name must be between 2 and 50 characters' USING ERRCODE = '22000';
    END IF;

    -- Ensure profile row exists
    INSERT INTO public.profiles (id, display_name)
    VALUES (v_user_id, 'Guest ' || substr(v_user_id::text, 1, 6))
    ON CONFLICT (id) DO NOTHING;

    LOOP
        v_token := public.generate_secure_token(12);
        v_code := public.generate_squad_invite_code();
        BEGIN
            INSERT INTO public.groups (name, creator_id, invite_token, invite_code)
            VALUES (v_clean_name, v_user_id, v_token, v_code)
            RETURNING id INTO v_group_id;
            EXIT;
        EXCEPTION WHEN unique_violation THEN
            v_attempts := v_attempts + 1;
            IF v_attempts >= 8 THEN
                RAISE EXCEPTION 'Could not generate unique invite credentials' USING ERRCODE = '23505';
            END IF;
        END;
    END LOOP;

    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_group_id, v_user_id, 'creator');

    RETURN jsonb_build_object(
        'id', v_group_id,
        'group_id', v_group_id,
        'name', v_clean_name,
        'invite_token', v_token,
        'invite_code', v_code,
        'role', 'creator'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_group_invite(p_invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_clean_input TEXT;
    v_group RECORD;
    v_member_count INT;
    v_is_member BOOLEAN := false;
    v_user_id UUID;
BEGIN
    v_clean_input := trim(coalesce(p_invite_token, ''));
    IF char_length(v_clean_input) < 5 OR char_length(v_clean_input) > 64 THEN
        RETURN jsonb_build_object('is_valid', false, 'message', 'Invalid invite code or token format');
    END IF;

    SELECT id, name, status, invite_enabled
    INTO v_group
    FROM public.groups
    WHERE invite_token = v_clean_input
       OR invite_code = upper(v_clean_input);

    IF NOT FOUND OR v_group.status != 'active' OR NOT v_group.invite_enabled THEN
        RETURN jsonb_build_object('is_valid', false, 'message', 'Invite link or code is invalid or expired');
    END IF;

    SELECT count(*) INTO v_member_count
    FROM public.group_members
    WHERE group_id = v_group.id;

    v_user_id := auth.uid();
    IF v_user_id IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1 FROM public.group_members
            WHERE group_id = v_group.id AND user_id = v_user_id
        ) INTO v_is_member;
    END IF;

    RETURN jsonb_build_object(
        'is_valid', true,
        'group_id', v_group.id,
        'group_name', v_group.name,
        'member_count', v_member_count,
        'already_member', v_is_member
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.join_group_via_invite(p_invite_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id UUID;
    v_clean_input TEXT;
    v_group RECORD;
    v_existing_role TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to join a group' USING ERRCODE = '42501';
    END IF;

    v_clean_input := trim(coalesce(p_invite_token, ''));
    IF char_length(v_clean_input) < 5 OR char_length(v_clean_input) > 64 THEN
        RAISE EXCEPTION 'Invalid invite code or token format' USING ERRCODE = '22000';
    END IF;

    SELECT id, name, status, invite_enabled
    INTO v_group
    FROM public.groups
    WHERE invite_token = v_clean_input
       OR invite_code = upper(v_clean_input);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Group invite not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_group.status != 'active' OR NOT v_group.invite_enabled THEN
        RAISE EXCEPTION 'This invite is no longer active' USING ERRCODE = '22000';
    END IF;

    INSERT INTO public.profiles (id, display_name)
    VALUES (v_user_id, 'Guest ' || substr(v_user_id::text, 1, 6))
    ON CONFLICT (id) DO NOTHING;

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

-- ============================================================================
-- 5. RPC: get_or_create_daily_drop
-- Lazily creates today's 3-question Daily Drop (or 1-question Solo Demo Drop
-- when member_count < 2). Never exposes voter_id for unrevealed votes.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_or_create_daily_drop(
    p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_today DATE;
    v_group RECORD;
    v_profile RECORD;
    v_member_count INT;
    v_game RECORD;
    v_game_id UUID;
    v_target_questions INT;
    v_q RECORD;
    v_idx SMALLINT := 0;
    v_total_questions INT := 0;
    v_completed_count INT := 0;
    v_has_completed_drop BOOLEAN := false;
    v_waiting_for_count INT := 0;
    v_rounds_json JSONB := '[]'::jsonb;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_group_id IS NULL THEN
        RAISE EXCEPTION 'Group ID is required' USING ERRCODE = '22000';
    END IF;

    IF NOT public.is_group_member(p_group_id) THEN
        RAISE EXCEPTION 'You must be a member of this squad to view the daily drop' USING ERRCODE = '42501';
    END IF;

    v_today := (timezone('utc'::text, now()))::date;

    -- Lock group row to serialize lazy daily drop creation
    SELECT id, name, invite_code, invite_token, group_streak, status
    INTO v_group
    FROM public.groups
    WHERE id = p_group_id
    FOR UPDATE;

    IF NOT FOUND OR v_group.status != 'active' THEN
        RAISE EXCEPTION 'Squad not found or inactive' USING ERRCODE = 'P0002';
    END IF;

    SELECT count(*)::int INTO v_member_count
    FROM public.group_members
    WHERE group_id = p_group_id;

    -- Check if today's daily drop already exists
    SELECT id, status, drop_date
    INTO v_game
    FROM public.games
    WHERE group_id = p_group_id
      AND game_mode = 'daily_drop'
      AND drop_date = v_today;

    IF NOT FOUND THEN
        -- Mark any prior in_progress games for this squad as completed so uq_active_game_per_group stays clean
        UPDATE public.games
        SET status = 'completed',
            updated_at = timezone('utc'::text, now())
        WHERE group_id = p_group_id
          AND status = 'in_progress';

        INSERT INTO public.games (group_id, status, created_by, game_mode, drop_date)
        VALUES (p_group_id, 'in_progress', v_caller_id, 'daily_drop', v_today)
        RETURNING id INTO v_game_id;

        -- 1-question Solo Demo Drop when squad has < 2 members; 3-question Daily Drop otherwise
        IF v_member_count < 2 THEN
            v_target_questions := 1;
        ELSE
            v_target_questions := 3;
        END IF;

        -- Select unplayed approved active questions for this squad first
        FOR v_q IN
            SELECT id, category
            FROM public.question_library
            WHERE review_status = 'approved'
              AND is_active = true
              AND id NOT IN (
                  SELECT gr.question_id
                  FROM public.game_rounds gr
                  JOIN public.games g ON gr.game_id = g.id
                  WHERE g.group_id = p_group_id
                    AND g.game_mode = 'daily_drop'
              )
            ORDER BY random()
            LIMIT v_target_questions
        LOOP
            v_idx := v_idx + 1;
            INSERT INTO public.game_rounds (
                game_id, group_id, round_number, question_index,
                question_id, category, status, vote_count, started_at
            ) VALUES (
                v_game_id, p_group_id, v_idx, v_idx,
                v_q.id, v_q.category, 'voting', 0, timezone('utc'::text, now())
            );
        END LOOP;

        -- Fallback if squad has cycled through the entire library
        IF v_idx < v_target_questions THEN
            FOR v_q IN
                SELECT id, category
                FROM public.question_library
                WHERE review_status = 'approved'
                  AND is_active = true
                  AND id NOT IN (
                      SELECT question_id FROM public.game_rounds WHERE game_id = v_game_id
                  )
                ORDER BY random()
                LIMIT (v_target_questions - v_idx)
            LOOP
                v_idx := v_idx + 1;
                INSERT INTO public.game_rounds (
                    game_id, group_id, round_number, question_index,
                    question_id, category, status, vote_count, started_at
                ) VALUES (
                    v_game_id, p_group_id, v_idx, v_idx,
                    v_q.id, v_q.category, 'voting', 0, timezone('utc'::text, now())
                );
            END LOOP;
        END IF;
    ELSE
        v_game_id := v_game.id;
    END IF;

    -- Fetch caller's economy & streak stats
    SELECT coins, current_streak, longest_streak, last_voted_date
    INTO v_profile
    FROM public.profiles
    WHERE id = v_caller_id;

    -- Compute caller's progress on today's drop
    SELECT count(*)::int INTO v_total_questions
    FROM public.game_rounds
    WHERE game_id = v_game_id;

    SELECT count(*)::int INTO v_completed_count
    FROM public.game_rounds gr
    WHERE gr.game_id = v_game_id
      AND EXISTS (
          SELECT 1 FROM public.round_votes rv
          WHERE rv.round_id = gr.id AND rv.voter_id = v_caller_id
      );

    v_has_completed_drop := (v_total_questions > 0 AND v_completed_count >= v_total_questions);

    -- Count squad members who have not yet completed all questions in today's drop
    SELECT count(*)::int INTO v_waiting_for_count
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND (
          SELECT count(*)::int
          FROM public.round_votes rv
          JOIN public.game_rounds gr ON rv.round_id = gr.id
          WHERE gr.game_id = v_game_id AND rv.voter_id = gm.user_id
      ) < v_total_questions;

    -- Assemble rounds array (strictly NO voter_id exposure unless paid via vote_reveals)
    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'round_id', gr.id,
                'question_index', coalesce(gr.question_index, gr.round_number),
                'category', gr.category,
                'prompt', ql.prompt,
                'tone', ql.tone,
                'my_vote_target_id', (
                    SELECT rv.target_user_id
                    FROM public.round_votes rv
                    WHERE rv.round_id = gr.id AND rv.voter_id = v_caller_id
                ),
                'has_voted', EXISTS (
                    SELECT 1 FROM public.round_votes rv
                    WHERE rv.round_id = gr.id AND rv.voter_id = v_caller_id
                ),
                'candidates', (
                    SELECT coalesce(
                        jsonb_agg(
                            jsonb_build_object(
                                'user_id', c.user_id,
                                'display_name', c.display_name,
                                'avatar_key', c.avatar_key
                            )
                        ),
                        '[]'::jsonb
                    )
                    FROM (
                        SELECT gm.user_id, p.display_name, p.avatar_key
                        FROM public.group_members gm
                        JOIN public.profiles p ON gm.user_id = p.id
                        WHERE gm.group_id = p_group_id
                          AND (v_member_count < 2 OR gm.user_id != v_caller_id)
                        ORDER BY md5(v_caller_id::text || gr.id::text || gm.user_id::text)
                        LIMIT 4
                    ) c
                ),
                'my_votes_received_count', (
                    SELECT count(*)::int
                    FROM public.round_votes rv
                    WHERE rv.round_id = gr.id AND rv.target_user_id = v_caller_id
                ),
                'unrevealed_voters_count', (
                    SELECT count(*)::int
                    FROM public.round_votes rv
                    WHERE rv.round_id = gr.id
                      AND rv.target_user_id = v_caller_id
                      AND NOT EXISTS (
                          SELECT 1 FROM public.vote_reveals vr
                          WHERE vr.round_id = gr.id
                            AND vr.target_user_id = v_caller_id
                            AND vr.voter_user_id = rv.voter_id
                      )
                ),
                'revealed_voters', (
                    SELECT coalesce(
                        jsonb_agg(
                            jsonb_build_object(
                                'voter_id', vr.voter_user_id,
                                'display_name', vp.display_name,
                                'avatar_key', vp.avatar_key,
                                'revealed_at', vr.revealed_at
                            ) ORDER BY vr.revealed_at ASC
                        ),
                        '[]'::jsonb
                    )
                    FROM public.vote_reveals vr
                    JOIN public.profiles vp ON vr.voter_user_id = vp.id
                    WHERE vr.round_id = gr.id AND vr.target_user_id = v_caller_id
                ),
                'results', CASE
                    WHEN v_has_completed_drop THEN (
                        WITH round_total AS (
                            SELECT count(*)::int AS total_cnt
                            FROM public.round_votes
                            WHERE round_id = gr.id
                        ),
                        tallies AS (
                            SELECT
                                rv.target_user_id,
                                count(*)::int AS vote_count
                            FROM public.round_votes rv
                            WHERE rv.round_id = gr.id
                            GROUP BY rv.target_user_id
                        )
                        SELECT coalesce(
                            jsonb_agg(
                                jsonb_build_object(
                                    'target_user_id', t.target_user_id,
                                    'display_name', tp.display_name,
                                    'avatar_key', tp.avatar_key,
                                    'vote_count', t.vote_count,
                                    'percentage', CASE
                                        WHEN rt.total_cnt > 0 THEN round((t.vote_count::numeric / rt.total_cnt::numeric) * 100)::int
                                        ELSE 0
                                    END
                                ) ORDER BY t.vote_count DESC, tp.display_name ASC
                            ),
                            '[]'::jsonb
                        )
                        FROM tallies t
                        CROSS JOIN round_total rt
                        JOIN public.profiles tp ON t.target_user_id = tp.id
                    )
                    ELSE NULL
                END
            ) ORDER BY coalesce(gr.question_index, gr.round_number) ASC
        ),
        '[]'::jsonb
    ) INTO v_rounds_json
    FROM public.game_rounds gr
    JOIN public.question_library ql ON gr.question_id = ql.id
    WHERE gr.game_id = v_game_id;

    RETURN jsonb_build_object(
        'drop_id', v_game_id,
        'drop_date', v_today,
        'group_id', v_group.id,
        'group_name', v_group.name,
        'invite_code', v_group.invite_code,
        'invite_token', v_group.invite_token,
        'group_streak', v_group.group_streak,
        'member_count', v_member_count,
        'is_solo_demo', (v_member_count < 2),
        'total_questions', v_total_questions,
        'completed_count', v_completed_count,
        'has_completed_drop', v_has_completed_drop,
        'waiting_for_count', v_waiting_for_count,
        'my_coins', coalesce(v_profile.coins, 100),
        'my_current_streak', coalesce(v_profile.current_streak, 1),
        'my_longest_streak', coalesce(v_profile.longest_streak, 1),
        'rounds', v_rounds_json
    );
END;
$$;

-- ============================================================================
-- 6. RPC: submit_daily_vote
-- Casts 1 immutable vote per user per question, prevents self-voting (when
-- squad has >= 2 members), and awards +15 coins + streak updates upon
-- completing all questions in today's drop.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.submit_daily_vote(
    p_round_id UUID,
    p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_round RECORD;
    v_game RECORD;
    v_member_count INT;
    v_updated_count INT;
    v_total_questions INT;
    v_caller_voted_count INT;
    v_drop_completed BOOLEAN := false;
    v_coins_awarded INT := 0;
    v_profile RECORD;
    v_new_streak INT;
    v_new_longest INT;
    v_new_coins INT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to vote' USING ERRCODE = '42501';
    END IF;

    IF p_round_id IS NULL OR p_target_user_id IS NULL THEN
        RAISE EXCEPTION 'Round ID and target user ID are required' USING ERRCODE = '22000';
    END IF;

    SELECT id, game_id, group_id, status
    INTO v_round
    FROM public.game_rounds
    WHERE id = p_round_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Question round not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT id, game_mode, drop_date
    INTO v_game
    FROM public.games
    WHERE id = v_round.game_id;

    IF NOT FOUND OR v_game.game_mode != 'daily_drop' THEN
        RAISE EXCEPTION 'This round is not part of an active Daily Drop' USING ERRCODE = '22000';
    END IF;

    IF NOT public.is_group_member(v_round.group_id) THEN
        RAISE EXCEPTION 'You must be a member of this squad to vote' USING ERRCODE = '42501';
    END IF;

    SELECT count(*)::int INTO v_member_count
    FROM public.group_members
    WHERE group_id = v_round.group_id;

    -- Prevent self-voting in multi-member squads
    IF p_target_user_id = v_caller_id AND v_member_count >= 2 THEN
        RAISE EXCEPTION 'You cannot vote for yourself' USING ERRCODE = '22000';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = v_round.group_id AND user_id = p_target_user_id
    ) THEN
        RAISE EXCEPTION 'Selected player is not an active member of this squad' USING ERRCODE = '22000';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.round_votes
        WHERE round_id = p_round_id AND voter_id = v_caller_id
    ) THEN
        RAISE EXCEPTION 'You have already voted on this question' USING ERRCODE = '23505';
    END IF;

    INSERT INTO public.round_votes (round_id, group_id, voter_id, target_user_id)
    VALUES (p_round_id, v_round.group_id, v_caller_id, p_target_user_id);

    SELECT count(*)::int INTO v_updated_count
    FROM public.round_votes
    WHERE round_id = p_round_id;

    UPDATE public.game_rounds
    SET vote_count = v_updated_count
    WHERE id = p_round_id;

    -- Check if caller completed all questions in this drop
    SELECT count(*)::int INTO v_total_questions
    FROM public.game_rounds
    WHERE game_id = v_round.game_id;

    SELECT count(*)::int INTO v_caller_voted_count
    FROM public.game_rounds gr
    WHERE gr.game_id = v_round.game_id
      AND EXISTS (
          SELECT 1 FROM public.round_votes rv
          WHERE rv.round_id = gr.id AND rv.voter_id = v_caller_id
      );

    SELECT coins, current_streak, longest_streak, last_voted_date
    INTO v_profile
    FROM public.profiles
    WHERE id = v_caller_id
    FOR UPDATE;

    v_new_coins := coalesce(v_profile.coins, 100);
    v_new_streak := coalesce(v_profile.current_streak, 1);
    v_new_longest := coalesce(v_profile.longest_streak, 1);

    IF v_total_questions > 0 AND v_caller_voted_count >= v_total_questions THEN
        v_drop_completed := true;

        IF v_profile.last_voted_date IS DISTINCT FROM v_game.drop_date THEN
            v_coins_awarded := 15;
            v_new_coins := v_new_coins + 15;

            IF v_profile.last_voted_date IS NOT NULL AND v_profile.last_voted_date = (v_game.drop_date - 1) THEN
                v_new_streak := v_new_streak + 1;
            ELSIF v_profile.last_voted_date IS NULL THEN
                v_new_streak := 1;
            ELSE
                v_new_streak := 1;
            END IF;

            v_new_longest := greatest(v_new_longest, v_new_streak);

            UPDATE public.profiles
            SET coins = v_new_coins,
                current_streak = v_new_streak,
                longest_streak = v_new_longest,
                last_voted_date = v_game.drop_date,
                updated_at = timezone('utc'::text, now())
            WHERE id = v_caller_id;
        END IF;

        -- Increment squad group_streak once per drop_date
        UPDATE public.groups
        SET group_streak = CASE
                WHEN last_streak_date = (v_game.drop_date - 1) THEN group_streak + 1
                WHEN last_streak_date = v_game.drop_date THEN group_streak
                ELSE 1
            END,
            last_streak_date = v_game.drop_date,
            updated_at = timezone('utc'::text, now())
        WHERE id = v_round.group_id
          AND (last_streak_date IS NULL OR last_streak_date < v_game.drop_date);
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'round_id', p_round_id,
        'target_user_id', p_target_user_id,
        'drop_completed', v_drop_completed,
        'coins_awarded', v_coins_awarded,
        'new_coins', v_new_coins,
        'current_streak', v_new_streak
    );
END;
$$;

-- ============================================================================
-- 7. RPC: reveal_my_voter
-- Atomically verifies coins >= 50, deducts 50 coins, inserts into vote_reveals,
-- and returns the revealed voter's profile.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reveal_my_voter(
    p_round_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_round RECORD;
    v_profile RECORD;
    v_unrevealed_voter_id UUID;
    v_voter_profile RECORD;
    v_new_coins INT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_round_id IS NULL THEN
        RAISE EXCEPTION 'Round ID is required' USING ERRCODE = '22000';
    END IF;

    SELECT id, group_id INTO v_round
    FROM public.game_rounds
    WHERE id = p_round_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Round not found' USING ERRCODE = 'P0002';
    END IF;

    IF NOT public.is_group_member(v_round.group_id) THEN
        RAISE EXCEPTION 'You must be a member of this squad' USING ERRCODE = '42501';
    END IF;

    -- Lock caller profile to prevent double-spend or negative coins
    SELECT coins INTO v_profile
    FROM public.profiles
    WHERE id = v_caller_id
    FOR UPDATE;

    IF coalesce(v_profile.coins, 0) < 50 THEN
        RAISE EXCEPTION 'Not enough coins. You need 50 coins to reveal who picked you.' USING ERRCODE = '22000';
    END IF;

    -- Find an unrevealed vote cast for the caller on this round
    SELECT rv.voter_id INTO v_unrevealed_voter_id
    FROM public.round_votes rv
    WHERE rv.round_id = p_round_id
      AND rv.target_user_id = v_caller_id
      AND NOT EXISTS (
          SELECT 1 FROM public.vote_reveals vr
          WHERE vr.round_id = p_round_id
            AND vr.target_user_id = v_caller_id
            AND vr.voter_user_id = rv.voter_id
      )
    ORDER BY rv.created_at ASC
    LIMIT 1;

    IF v_unrevealed_voter_id IS NULL THEN
        RAISE EXCEPTION 'No unrevealed votes remaining on this question' USING ERRCODE = 'P0002';
    END IF;

    v_new_coins := v_profile.coins - 50;

    UPDATE public.profiles
    SET coins = v_new_coins,
        updated_at = timezone('utc'::text, now())
    WHERE id = v_caller_id;

    INSERT INTO public.vote_reveals (round_id, target_user_id, voter_user_id)
    VALUES (p_round_id, v_caller_id, v_unrevealed_voter_id);

    SELECT id, display_name, avatar_key
    INTO v_voter_profile
    FROM public.profiles
    WHERE id = v_unrevealed_voter_id;

    RETURN jsonb_build_object(
        'success', true,
        'round_id', p_round_id,
        'coins_remaining', v_new_coins,
        'voter', jsonb_build_object(
            'voter_id', v_voter_profile.id,
            'display_name', v_voter_profile.display_name,
            'avatar_key', v_voter_profile.avatar_key
        )
    );
END;
$$;

-- ============================================================================
-- 8. RPC: get_squad_leaderboard & nudge_squad_member
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_squad_leaderboard(
    p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_today DATE;
    v_week_start TIMESTAMPTZ;
    v_today_game_id UUID;
    v_today_total_questions INT := 0;
    v_max_weekly_votes INT := 0;
    v_entries JSONB := '[]'::jsonb;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_group_member(p_group_id) THEN
        RAISE EXCEPTION 'You must be a member of this squad' USING ERRCODE = '42501';
    END IF;

    v_today := (timezone('utc'::text, now()))::date;
    v_week_start := timezone('utc'::text, now()) - interval '7 days';

    SELECT id INTO v_today_game_id
    FROM public.games
    WHERE group_id = p_group_id AND game_mode = 'daily_drop' AND drop_date = v_today;

    IF v_today_game_id IS NOT NULL THEN
        SELECT count(*)::int INTO v_today_total_questions
        FROM public.game_rounds
        WHERE game_id = v_today_game_id;
    END IF;

    WITH member_stats AS (
        SELECT
            gm.user_id,
            p.display_name,
            p.avatar_key,
            p.current_streak,
            p.longest_streak,
            gm.last_nudged_at,
            (
                SELECT count(*)::int
                FROM public.round_votes rv
                JOIN public.game_rounds gr ON rv.round_id = gr.id
                WHERE gr.group_id = p_group_id
                  AND rv.target_user_id = gm.user_id
                  AND rv.created_at >= v_week_start
            ) AS weekly_votes_received,
            CASE
                WHEN v_today_game_id IS NULL OR v_today_total_questions = 0 THEN false
                ELSE (
                    SELECT count(*)::int
                    FROM public.round_votes rv
                    JOIN public.game_rounds gr ON rv.round_id = gr.id
                    WHERE gr.game_id = v_today_game_id
                      AND rv.voter_id = gm.user_id
                ) >= v_today_total_questions
            END AS has_completed_today
        FROM public.group_members gm
        JOIN public.profiles p ON gm.user_id = p.id
        WHERE gm.group_id = p_group_id
    ),
    max_votes AS (
        SELECT coalesce(max(weekly_votes_received), 0) AS top_votes FROM member_stats
    )
    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'user_id', ms.user_id,
                'display_name', ms.display_name,
                'avatar_key', ms.avatar_key,
                'is_current_user', (ms.user_id = v_caller_id),
                'weekly_votes_received', ms.weekly_votes_received,
                'current_streak', ms.current_streak,
                'longest_streak', ms.longest_streak,
                'is_weekly_mvp', (mv.top_votes > 0 AND ms.weekly_votes_received = mv.top_votes),
                'has_completed_today', ms.has_completed_today,
                'can_nudge', (
                    NOT ms.has_completed_today
                    AND ms.user_id != v_caller_id
                    AND (ms.last_nudged_at IS NULL OR ms.last_nudged_at::date < v_today)
                ),
                'nudged_today', (ms.last_nudged_at IS NOT NULL AND ms.last_nudged_at::date = v_today)
            ) ORDER BY ms.weekly_votes_received DESC, ms.longest_streak DESC, ms.display_name ASC
        ),
        '[]'::jsonb
    ) INTO v_entries
    FROM member_stats ms
    CROSS JOIN max_votes mv;

    RETURN jsonb_build_object(
        'group_id', p_group_id,
        'entries', v_entries
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.nudge_squad_member(
    p_group_id UUID,
    p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_today DATE;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_group_member(p_group_id) THEN
        RAISE EXCEPTION 'You must be a member of this squad' USING ERRCODE = '42501';
    END IF;

    IF p_target_user_id = v_caller_id THEN
        RAISE EXCEPTION 'Cannot nudge yourself' USING ERRCODE = '22000';
    END IF;

    v_today := (timezone('utc'::text, now()))::date;

    UPDATE public.group_members
    SET last_nudged_at = timezone('utc'::text, now())
    WHERE group_id = p_group_id
      AND user_id = p_target_user_id
      AND (last_nudged_at IS NULL OR last_nudged_at::date < v_today);

    RETURN jsonb_build_object(
        'success', true,
        'target_user_id', p_target_user_id,
        'nudged_at', timezone('utc'::text, now())
    );
END;
$$;

-- ============================================================================
-- 9. RPC: simulate_new_day (Developer Testing Utility)
-- Shifts existing drops, votes, and streak dates back by 1 day so multi-day
-- drops, streak increments, and coin reveals can be tested immediately.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.simulate_new_day(
    p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_env TEXT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    v_env := current_setting('app.environment', true);
    IF v_env = 'production' THEN
        RAISE EXCEPTION 'simulate_new_day is disabled in production' USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_group_member(p_group_id) THEN
        RAISE EXCEPTION 'You must be a member of this squad' USING ERRCODE = '42501';
    END IF;

    -- Shift daily drops back 1 day and mark them completed
    UPDATE public.games
    SET drop_date = drop_date - 1,
        status = 'completed',
        created_at = created_at - interval '1 day',
        updated_at = timezone('utc'::text, now())
    WHERE group_id = p_group_id
      AND game_mode = 'daily_drop'
      AND drop_date IS NOT NULL;

    UPDATE public.groups
    SET last_streak_date = last_streak_date - 1
    WHERE id = p_group_id
      AND last_streak_date IS NOT NULL;

    UPDATE public.profiles
    SET last_voted_date = last_voted_date - 1
    WHERE id IN (SELECT user_id FROM public.group_members WHERE group_id = p_group_id)
      AND last_voted_date IS NOT NULL;

    RETURN jsonb_build_object(
        'success', true,
        'group_id', p_group_id,
        'message', 'Simulated a new day! Refresh to get today''s fresh 3-question drop.'
    );
END;
$$;

-- ============================================================================
-- 10. LEAST-PRIVILEGE GRANTS
-- ============================================================================
REVOKE ALL ON FUNCTION public.get_or_create_daily_drop(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_daily_drop(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_daily_vote(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_daily_vote(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_my_voter(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_my_voter(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_squad_leaderboard(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_squad_leaderboard(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.nudge_squad_member(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.nudge_squad_member(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.simulate_new_day(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.simulate_new_day(UUID) TO authenticated;
