-- FriendLoop Milestone 5A: Gameplay Database, Security & Authoritative RPCs
-- Migration: 20261022020000_gameplay_schema.sql
-- Covers: games, game_rounds, round_votes
-- Features: Most Likely To game loop, atomic host RPCs, leak-proof private voting,
--           Event-as-Signal Realtime on safe round state, tied-winner aggregation.

-- ============================================================================
-- 1. GAMES TABLE (Game Sessions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.games (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_games_group_id ON public.games(group_id);
CREATE INDEX IF NOT EXISTS idx_games_status ON public.games(status);

-- Enforce at most one active game session per group
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_game_per_group
    ON public.games(group_id)
    WHERE status = 'in_progress';

-- ============================================================================
-- 2. GAME ROUNDS TABLE (Individual Question Dilemma Rounds)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.game_rounds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    round_number INT NOT NULL CHECK (round_number >= 1),
    question_id UUID NOT NULL REFERENCES public.question_library(id) ON DELETE RESTRICT,
    category TEXT NOT NULL CHECK (category IN ('everyday', 'hobbies', 'food', 'travel', 'entertainment', 'gaming', 'sports')),
    status TEXT NOT NULL DEFAULT 'voting' CHECK (status IN ('voting', 'revealed', 'completed')),
    vote_count INT NOT NULL DEFAULT 0 CHECK (vote_count >= 0),
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    revealed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    CONSTRAINT uq_game_round_number UNIQUE (game_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_game_rounds_group_id ON public.game_rounds(group_id);
CREATE INDEX IF NOT EXISTS idx_game_rounds_game_id ON public.game_rounds(game_id);
CREATE INDEX IF NOT EXISTS idx_game_rounds_status ON public.game_rounds(status);

-- Enforce at most one open/active round per game session (either voting or revealed)
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_round_per_game
    ON public.game_rounds(game_id)
    WHERE status IN ('voting', 'revealed');

-- ============================================================================
-- 3. ROUND VOTES TABLE (Private Player Submissions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.round_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    round_id UUID NOT NULL REFERENCES public.game_rounds(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    voter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    target_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

    -- Guarantee exactly one immutable vote per voter per round
    CONSTRAINT uq_round_voter UNIQUE (round_id, voter_id)
);

CREATE INDEX IF NOT EXISTS idx_round_votes_round_id ON public.round_votes(round_id);
CREATE INDEX IF NOT EXISTS idx_round_votes_group_id ON public.round_votes(group_id);
CREATE INDEX IF NOT EXISTS idx_round_votes_target_user ON public.round_votes(target_user_id);

-- ============================================================================
-- 4. ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.round_votes ENABLE ROW LEVEL SECURITY;

-- GAMES: Members of the group can view game sessions
CREATE POLICY "games_select_members_only"
ON public.games
FOR SELECT
TO authenticated
USING (
    public.is_group_member(group_id)
);

-- GAME ROUNDS: Members of the group can view round metadata
CREATE POLICY "game_rounds_select_members_only"
ON public.game_rounds
FOR SELECT
TO authenticated
USING (
    public.is_group_member(group_id)
);

-- ROUND VOTES: Strict Privacy Enforcement
-- 1. Caller can ALWAYS see their own vote (voter_id = auth.uid())
-- 2. Caller can only see other players' votes if round status is 'revealed' or 'completed'
-- Direct query while status = 'voting' will NEVER return other participants' rows.
CREATE POLICY "round_votes_select_privacy"
ON public.round_votes
FOR SELECT
TO authenticated
USING (
    public.is_group_member(group_id)
    AND (
        voter_id = auth.uid()
        OR EXISTS (
            SELECT 1 FROM public.game_rounds gr
            WHERE gr.id = round_votes.round_id
              AND gr.status IN ('revealed', 'completed')
        )
    )
);

-- ============================================================================
-- 5. TABLE PRIVILEGE GRANTS (Least Privilege)
-- ============================================================================

-- Revoke all direct permissions from PUBLIC, anon, and authenticated
REVOKE ALL ON TABLE public.games FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.game_rounds FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.round_votes FROM PUBLIC, anon, authenticated;

-- Allow authenticated users to SELECT under RLS
GRANT SELECT ON TABLE public.games TO authenticated;
GRANT SELECT ON TABLE public.game_rounds TO authenticated;
GRANT SELECT ON TABLE public.round_votes TO authenticated;

-- Note: Direct INSERT, UPDATE, DELETE are intentionally REVOKED from all client roles.
-- All mutations must occur via the hardened SECURITY DEFINER RPCs below.

-- ============================================================================
-- 6. AUTHORITATIVE APPLICATION RPCS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- RPC 1: start_game_round
-- Room creator starts a new game session or advances to the next round.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_game_round(
    p_group_id UUID,
    p_category TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_group RECORD;
    v_member_count INT;
    v_clean_category TEXT;
    v_game RECORD;
    v_game_id UUID;
    v_active_round RECORD;
    v_next_round_number INT := 1;
    v_selected_question RECORD;
    v_new_round_id UUID;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to start a game' USING ERRCODE = '42501';
    END IF;

    IF p_group_id IS NULL THEN
        RAISE EXCEPTION 'Group ID is required' USING ERRCODE = '22000';
    END IF;

    -- Only room creator can start a game or round
    IF NOT public.is_group_creator(p_group_id) THEN
        RAISE EXCEPTION 'Only the room creator can start a game or round' USING ERRCODE = '42501';
    END IF;

    -- Verify room exists and is active
    SELECT id, name, status INTO v_group
    FROM public.groups
    WHERE id = p_group_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Room not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_group.status != 'active' THEN
        RAISE EXCEPTION 'Cannot start a game in an inactive or closed room' USING ERRCODE = '22000';
    END IF;

    -- Verify minimum player requirement (at least 2 players in lobby)
    SELECT count(*) INTO v_member_count
    FROM public.group_members
    WHERE group_id = p_group_id;

    IF v_member_count < 2 THEN
        RAISE EXCEPTION 'A game requires at least 2 players in the lobby' USING ERRCODE = '22000';
    END IF;

    -- Validate category parameter if supplied
    IF p_category IS NOT NULL AND trim(p_category) != '' AND lower(trim(p_category)) != 'all' THEN
        v_clean_category := lower(trim(p_category));
        IF v_clean_category NOT IN ('everyday', 'hobbies', 'food', 'travel', 'entertainment', 'gaming', 'sports') THEN
            RAISE EXCEPTION 'Unsupported category: %. Allowed categories: everyday, hobbies, food, travel, entertainment, gaming, sports', v_clean_category
                USING ERRCODE = '22000';
        END IF;
    ELSE
        v_clean_category := NULL;
    END IF;

    -- Check for an active game session for this room (locked for update)
    SELECT id, status INTO v_game
    FROM public.games
    WHERE group_id = p_group_id AND status = 'in_progress'
    FOR UPDATE;

    IF NOT FOUND THEN
        -- Create a new game session
        INSERT INTO public.games (group_id, status, created_by)
        VALUES (p_group_id, 'in_progress', v_caller_id)
        RETURNING id INTO v_game_id;
        v_next_round_number := 1;
    ELSE
        v_game_id := v_game.id;

        -- Check existing active rounds
        SELECT id, round_number, status INTO v_active_round
        FROM public.game_rounds
        WHERE game_id = v_game_id AND status IN ('voting', 'revealed')
        FOR UPDATE;

        IF FOUND THEN
            IF v_active_round.status = 'voting' THEN
                RAISE EXCEPTION 'A round is currently in voting. Please reveal results before starting the next round.'
                    USING ERRCODE = '22000';
            ELSIF v_active_round.status = 'revealed' THEN
                -- Mark revealed round as completed
                UPDATE public.game_rounds
                SET status = 'completed',
                    completed_at = timezone('utc'::text, now())
                WHERE id = v_active_round.id;
                v_next_round_number := v_active_round.round_number + 1;
            END IF;
        ELSE
            SELECT coalesce(max(round_number), 0) + 1 INTO v_next_round_number
            FROM public.game_rounds
            WHERE game_id = v_game_id;
        END IF;
    END IF;

    -- Select a curated, approved question not yet used in this game session
    SELECT id, prompt, category, tone
    INTO v_selected_question
    FROM public.question_library
    WHERE review_status = 'approved'
      AND is_active = true
      AND (v_clean_category IS NULL OR category = v_clean_category)
      AND id NOT IN (
          SELECT question_id FROM public.game_rounds WHERE game_id = v_game_id
      )
    ORDER BY random()
    LIMIT 1;

    -- Fallback: if all approved questions in category have been used in this session, pick any approved question
    IF v_selected_question.id IS NULL THEN
        SELECT id, prompt, category, tone
        INTO v_selected_question
        FROM public.question_library
        WHERE review_status = 'approved'
          AND is_active = true
          AND (v_clean_category IS NULL OR category = v_clean_category)
        ORDER BY random()
        LIMIT 1;
    END IF;

    IF v_selected_question.id IS NULL THEN
        RAISE EXCEPTION 'No approved questions available for the requested category' USING ERRCODE = 'P0002';
    END IF;

    -- Insert new game round
    INSERT INTO public.game_rounds (
        game_id,
        group_id,
        round_number,
        question_id,
        category,
        status,
        vote_count,
        started_at
    ) VALUES (
        v_game_id,
        p_group_id,
        v_next_round_number,
        v_selected_question.id,
        v_selected_question.category,
        'voting',
        0,
        timezone('utc'::text, now())
    )
    RETURNING id INTO v_new_round_id;

    -- Touch game session updated_at
    UPDATE public.games
    SET updated_at = timezone('utc'::text, now())
    WHERE id = v_game_id;

    RETURN jsonb_build_object(
        'game_id', v_game_id,
        'round_id', v_new_round_id,
        'round_number', v_next_round_number,
        'category', v_selected_question.category,
        'status', 'voting',
        'question', jsonb_build_object(
            'id', v_selected_question.id,
            'prompt', v_selected_question.prompt,
            'category', v_selected_question.category,
            'tone', v_selected_question.tone
        )
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 2: submit_round_vote
-- Authenticated room participant casts an immutable private vote.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_round_vote(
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
    v_updated_count INT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to submit a vote' USING ERRCODE = '42501';
    END IF;

    IF p_round_id IS NULL OR p_target_user_id IS NULL THEN
        RAISE EXCEPTION 'Round ID and target player ID are required' USING ERRCODE = '22000';
    END IF;

    -- Lock and validate the round
    SELECT id, game_id, group_id, status, vote_count
    INTO v_round
    FROM public.game_rounds
    WHERE id = p_round_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Game round not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_round.status != 'voting' THEN
        RAISE EXCEPTION 'Voting is closed for this round' USING ERRCODE = '22000';
    END IF;

    -- Verify voter is an active member of this group
    IF NOT public.is_group_member(v_round.group_id) THEN
        RAISE EXCEPTION 'You must be a member of this room to vote' USING ERRCODE = '42501';
    END IF;

    -- Verify target user is an active member of this group
    IF NOT EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = v_round.group_id AND user_id = p_target_user_id
    ) THEN
        RAISE EXCEPTION 'The selected player is not an active member of this room' USING ERRCODE = '22000';
    END IF;

    -- Prevent duplicate or changed votes
    IF EXISTS (
        SELECT 1 FROM public.round_votes
        WHERE round_id = p_round_id AND voter_id = v_caller_id
    ) THEN
        RAISE EXCEPTION 'You have already voted in this round. Votes are final and cannot be changed.'
            USING ERRCODE = '23505';
    END IF;

    -- Insert vote record
    INSERT INTO public.round_votes (
        round_id,
        group_id,
        voter_id,
        target_user_id
    ) VALUES (
        p_round_id,
        v_round.group_id,
        v_caller_id,
        p_target_user_id
    );

    -- Authoritatively update vote_count from actual table rows to guarantee no drift
    SELECT count(*)::int INTO v_updated_count
    FROM public.round_votes
    WHERE round_id = p_round_id;

    UPDATE public.game_rounds
    SET vote_count = v_updated_count
    WHERE id = p_round_id;

    RETURN jsonb_build_object(
        'success', true,
        'round_id', p_round_id,
        'target_user_id', p_target_user_id
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 3: reveal_round_results
-- Room creator closes voting and reveals results.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reveal_round_results(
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
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_round_id IS NULL THEN
        RAISE EXCEPTION 'Round ID is required' USING ERRCODE = '22000';
    END IF;

    -- Lock and validate the round
    SELECT id, game_id, group_id, status
    INTO v_round
    FROM public.game_rounds
    WHERE id = p_round_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Game round not found' USING ERRCODE = 'P0002';
    END IF;

    -- Only room creator can reveal results
    IF NOT public.is_group_creator(v_round.group_id) THEN
        RAISE EXCEPTION 'Only the room creator can reveal round results' USING ERRCODE = '42501';
    END IF;

    -- Idempotent check: if already revealed, return success
    IF v_round.status = 'revealed' THEN
        RETURN jsonb_build_object(
            'success', true,
            'round_id', p_round_id,
            'status', 'revealed',
            'already_revealed', true
        );
    ELSIF v_round.status != 'voting' THEN
        RAISE EXCEPTION 'Cannot reveal results for a round that is not in voting status' USING ERRCODE = '22000';
    END IF;

    UPDATE public.game_rounds
    SET status = 'revealed',
        revealed_at = timezone('utc'::text, now())
    WHERE id = p_round_id;

    RETURN jsonb_build_object(
        'success', true,
        'round_id', p_round_id,
        'status', 'revealed',
        'already_revealed', false
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- RPC 4: get_room_game_state
-- Authoritative room game state retrieval for connected participants.
-- Enforces zero target leakage while status = 'voting'.
-- Exposes full tallies and tied winners when status IN ('revealed', 'completed').
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_room_game_state(
    p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_caller_id UUID;
    v_game RECORD;
    v_round RECORD;
    v_question RECORD;
    v_participants JSONB := '[]'::jsonb;
    v_my_vote_target_id UUID := NULL;
    v_results JSONB := NULL;
    v_winners JSONB := '[]'::jsonb;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_group_id IS NULL THEN
        RAISE EXCEPTION 'Group ID is required' USING ERRCODE = '22000';
    END IF;

    -- Must be an active member of this group
    IF NOT public.is_group_member(p_group_id) THEN
        RAISE EXCEPTION 'You must be a member of this room to view the game state' USING ERRCODE = '42501';
    END IF;

    -- Check for an active game session
    SELECT id, group_id, status, created_by, created_at
    INTO v_game
    FROM public.games
    WHERE group_id = p_group_id AND status = 'in_progress';

    IF NOT FOUND THEN
        -- No active game session (normal room lobby)
        RETURN jsonb_build_object(
            'has_active_game', false,
            'group_id', p_group_id
        );
    END IF;

    -- Find the latest round for this game
    SELECT id, game_id, round_number, question_id, category,
           status, vote_count, started_at, revealed_at, completed_at
    INTO v_round
    FROM public.game_rounds
    WHERE game_id = v_game.id
    ORDER BY round_number DESC
    LIMIT 1;

    IF NOT FOUND THEN
        -- Active game exists, but no round created yet
        RETURN jsonb_build_object(
            'has_active_game', true,
            'game_id', v_game.id,
            'is_creator', public.is_group_creator(p_group_id),
            'round', NULL
        );
    END IF;

    -- Fetch question details
    SELECT id, prompt, category, tone
    INTO v_question
    FROM public.question_library
    WHERE id = v_round.question_id;

    -- Assemble participant roster with has_voted flag (NO vote targets exposed)
    SELECT coalesce(
        jsonb_agg(
            jsonb_build_object(
                'user_id', gm.user_id,
                'display_name', p.display_name,
                'avatar_key', p.avatar_key,
                'role', gm.role,
                'is_current_user', (gm.user_id = v_caller_id),
                'has_voted', EXISTS (
                    SELECT 1 FROM public.round_votes rv
                    WHERE rv.round_id = v_round.id AND rv.voter_id = gm.user_id
                )
            ) ORDER BY gm.joined_at ASC
        ),
        '[]'::jsonb
    ) INTO v_participants
    FROM public.group_members gm
    JOIN public.profiles p ON gm.user_id = p.id
    WHERE gm.group_id = p_group_id;

    -- Fetch the caller's own vote target (if cast)
    SELECT rv.target_user_id INTO v_my_vote_target_id
    FROM public.round_votes rv
    WHERE rv.round_id = v_round.id AND rv.voter_id = v_caller_id;

    -- Results and winners aggregation (strictly restricted to revealed or completed rounds)
    IF v_round.status IN ('revealed', 'completed') THEN
        -- Aggregate votes per target
        WITH vote_aggregates AS (
            SELECT
                rv.target_user_id,
                count(*)::int AS vote_count,
                jsonb_agg(
                    jsonb_build_object(
                        'voter_id', rv.voter_id,
                        'display_name', voter_p.display_name,
                        'avatar_key', voter_p.avatar_key
                    ) ORDER BY voter_p.display_name ASC
                ) AS voters
            FROM public.round_votes rv
            JOIN public.profiles voter_p ON rv.voter_id = voter_p.id
            WHERE rv.round_id = v_round.id
            GROUP BY rv.target_user_id
        )
        SELECT
            coalesce(
                jsonb_agg(
                    jsonb_build_object(
                        'target_user_id', va.target_user_id,
                        'display_name', target_p.display_name,
                        'avatar_key', target_p.avatar_key,
                        'vote_count', va.vote_count,
                        'voters', va.voters
                    ) ORDER BY va.vote_count DESC, target_p.display_name ASC
                ),
                '[]'::jsonb
            ) INTO v_results
        FROM vote_aggregates va
        JOIN public.profiles target_p ON va.target_user_id = target_p.id;

        -- Determine winners, including ties
        WITH vote_counts AS (
            SELECT target_user_id, count(*)::int AS cnt
            FROM public.round_votes
            WHERE round_id = v_round.id
            GROUP BY target_user_id
        ),
        max_cnt AS (
            SELECT coalesce(max(cnt), 0) AS max_votes FROM vote_counts
        )
        SELECT coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'target_user_id', vc.target_user_id,
                    'display_name', p.display_name,
                    'avatar_key', p.avatar_key,
                    'vote_count', vc.cnt
                ) ORDER BY p.display_name ASC
            ),
            '[]'::jsonb
        ) INTO v_winners
        FROM vote_counts vc
        JOIN max_cnt mc ON vc.cnt = mc.max_votes AND mc.max_votes > 0
        JOIN public.profiles p ON vc.target_user_id = p.id;
    ELSE
        -- During voting, results remain null and winners empty
        v_results := NULL;
        v_winners := '[]'::jsonb;
    END IF;

    RETURN jsonb_build_object(
        'has_active_game', true,
        'game_id', v_game.id,
        'is_creator', public.is_group_creator(p_group_id),
        'round', jsonb_build_object(
            'id', v_round.id,
            'round_number', v_round.round_number,
            'category', v_round.category,
            'status', v_round.status,
            'vote_count', v_round.vote_count,
            'started_at', v_round.started_at,
            'revealed_at', v_round.revealed_at,
            'completed_at', v_round.completed_at,
            'question', jsonb_build_object(
                'id', v_question.id,
                'prompt', v_question.prompt,
                'category', v_question.category,
                'tone', v_question.tone
            ),
            'participants', v_participants,
            'my_vote_target_id', v_my_vote_target_id,
            'results', v_results,
            'winners', v_winners
        )
    );
END;
$$;

-- ============================================================================
-- 7. FUNCTION PRIVILEGE GRANTS
-- ============================================================================

REVOKE ALL ON FUNCTION public.start_game_round(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_game_round(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_round_vote(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_round_vote(UUID, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.reveal_round_results(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_round_results(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_room_game_state(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_room_game_state(UUID) TO authenticated;

-- ============================================================================
-- 8. REALTIME CONFIGURATION (Safe Round State Signals)
-- ============================================================================

-- Set FULL replica identity so DELETE/UPDATE WAL records include group_id for filtering
ALTER TABLE public.games REPLICA IDENTITY FULL;
ALTER TABLE public.game_rounds REPLICA IDENTITY FULL;

-- Idempotently register safe game state tables with supabase_realtime.
-- NOTE: public.round_votes is STRICTLY EXCLUDED from Realtime publication
-- to prevent leaking private vote payloads over the WebSocket.
DO $$
DECLARE
    v_pub_exists BOOLEAN;
    v_rounds_published BOOLEAN;
    v_games_published BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_publication
        WHERE pubname = 'supabase_realtime'
    ) INTO v_pub_exists;

    IF v_pub_exists THEN
        SELECT EXISTS (
            SELECT 1 FROM pg_catalog.pg_publication_tables
            WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'game_rounds'
        ) INTO v_rounds_published;

        IF NOT v_rounds_published THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.game_rounds;
            RAISE NOTICE 'Added public.game_rounds to supabase_realtime publication.';
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM pg_catalog.pg_publication_tables
            WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'games'
        ) INTO v_games_published;

        IF NOT v_games_published THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.games;
            RAISE NOTICE 'Added public.games to supabase_realtime publication.';
        END IF;
    END IF;
END;
$$;
