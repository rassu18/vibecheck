-- FriendLoop Milestone 5F: Game Lifecycle, Question Exhaustion & Final Results
-- Migration: 20261023010000_game_lifecycle_and_final_results.sql
-- Covers:
--   1. start_game_round: Strict question deduplication (no repeats in a session),
--      category fallback to unused questions only, and graceful game completion
--      (games.status = 'completed') when the entire question pool is exhausted.
--   2. end_game: Explicit host-controlled game termination (games.status = 'abandoned')
--      with atomic completion of active rounds and strict protection against
--      leaking unrevealed votes.
--   3. get_room_game_state: Extended to return authoritative final results and
--      overall summary when games conclude, while strictly maintaining vote privacy.
--   4. round_votes_select_privacy: Forward RLS policy repair ensuring other players'
--      votes are exposed ONLY when revealed_at IS NOT NULL (never for unrevealed
--      rounds cancelled or ended during voting).

-- ============================================================================
-- 1. RPC: start_game_round (Strict Deduplication & Pool Exhaustion)
-- ============================================================================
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

    -- ------------------------------------------------------------------------
    -- Question Selection: Strict Deduplication
    -- 1. Try to find an unused, approved, active question in the requested category.
    -- ------------------------------------------------------------------------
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

    -- 2. Fallback: If requested category has no unused questions, select an unused
    --    approved question from ANY other category.
    IF v_selected_question.id IS NULL AND v_clean_category IS NOT NULL THEN
        SELECT id, prompt, category, tone
        INTO v_selected_question
        FROM public.question_library
        WHERE review_status = 'approved'
          AND is_active = true
          AND id NOT IN (
              SELECT question_id FROM public.game_rounds WHERE game_id = v_game_id
          )
        ORDER BY random()
        LIMIT 1;
    END IF;

    -- 3. Pool Exhaustion: If no unused questions remain across the entire library,
    --    finish the game session gracefully without errors or repeated questions.
    IF v_selected_question.id IS NULL THEN
        UPDATE public.games
        SET status = 'completed',
            updated_at = timezone('utc'::text, now())
        WHERE id = v_game_id;

        RETURN jsonb_build_object(
            'game_id', v_game_id,
            'status', 'completed',
            'has_active_game', false,
            'game_completed', true,
            'reason', 'pool_exhausted',
            'message', 'All available questions have been played! The game is complete.'
        );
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

-- ============================================================================
-- 2. RPC: end_game (Explicit Host Termination & Privacy Protection)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.end_game(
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
    v_active_round RECORD;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to end the game' USING ERRCODE = '42501';
    END IF;

    IF p_group_id IS NULL THEN
        RAISE EXCEPTION 'Group ID is required' USING ERRCODE = '22000';
    END IF;

    -- Only room creator can end the game
    IF NOT public.is_group_creator(p_group_id) THEN
        RAISE EXCEPTION 'Only the room creator can end the game' USING ERRCODE = '42501';
    END IF;

    -- Lock and check for an active game session
    SELECT id, status INTO v_game
    FROM public.games
    WHERE group_id = p_group_id AND status = 'in_progress'
    FOR UPDATE;

    IF NOT FOUND THEN
        -- Idempotent: If no active game, return success
        RETURN jsonb_build_object(
            'success', true,
            'already_ended', true,
            'message', 'No active game session found to end.'
        );
    END IF;

    -- Handle any active round atomically
    SELECT id, round_number, status, revealed_at INTO v_active_round
    FROM public.game_rounds
    WHERE game_id = v_game.id AND status IN ('voting', 'revealed')
    FOR UPDATE;

    IF FOUND THEN
        -- If ended during voting, complete the round WITHOUT setting revealed_at.
        -- This guarantees unrevealed private votes are never exposed in final results.
        UPDATE public.game_rounds
        SET status = 'completed',
            completed_at = timezone('utc'::text, now())
        WHERE id = v_active_round.id;
    END IF;

    -- Mark game session as abandoned (explicit host termination)
    UPDATE public.games
    SET status = 'abandoned',
        updated_at = timezone('utc'::text, now())
    WHERE id = v_game.id;

    RETURN jsonb_build_object(
        'success', true,
        'game_id', v_game.id,
        'status', 'abandoned',
        'reason', 'host_ended',
        'message', 'The game was ended by the host.'
    );
END;
$$;

-- Privileges for end_game
REVOKE ALL ON FUNCTION public.end_game(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.end_game(UUID) TO authenticated;

-- ============================================================================
-- 3. RPC: get_room_game_state (Active State & Authoritative Final Results)
-- ============================================================================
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

    -- Final results variables
    v_completed_rounds JSONB := '[]'::jsonb;
    v_top_winners JSONB := '[]'::jsonb;
    v_total_rounds INT := 0;
    v_final_results JSONB := NULL;
    v_reason TEXT;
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

    -- 1. Check for an active (in_progress) game session
    SELECT id, group_id, status, created_by, created_at, updated_at
    INTO v_game
    FROM public.games
    WHERE group_id = p_group_id AND status = 'in_progress';

    -- 2. If NO active game exists, check for the most recent completed or abandoned game
    IF NOT FOUND THEN
        SELECT id, group_id, status, created_by, created_at, updated_at
        INTO v_game
        FROM public.games
        WHERE group_id = p_group_id AND status IN ('completed', 'abandoned')
        ORDER BY updated_at DESC
        LIMIT 1;

        -- Truly no games have been played in this room
        IF NOT FOUND THEN
            RETURN jsonb_build_object(
                'has_active_game', false,
                'group_id', p_group_id,
                'is_creator', public.is_group_creator(p_group_id),
                'final_results', NULL
            );
        END IF;

        -- Determine end reason
        IF v_game.status = 'abandoned' THEN
            v_reason := 'host_ended';
        ELSE
            v_reason := 'pool_exhausted';
        END IF;

        -- --------------------------------------------------------------------
        -- Compile Completed Rounds (ONLY rounds where revealed_at IS NOT NULL)
        -- Unrevealed rounds ended during voting are strictly omitted to protect vote privacy.
        -- --------------------------------------------------------------------
        WITH revealed_rounds AS (
            SELECT gr.id, gr.round_number, gr.question_id, gr.category, gr.revealed_at, gr.vote_count
            FROM public.game_rounds gr
            WHERE gr.game_id = v_game.id AND gr.revealed_at IS NOT NULL
        )
        SELECT coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'round_id', rr.id,
                    'round_number', rr.round_number,
                    'category', rr.category,
                    'revealed_at', rr.revealed_at,
                    'vote_count', rr.vote_count,
                    'question', jsonb_build_object(
                        'id', ql.id,
                        'prompt', ql.prompt,
                        'category', ql.category,
                        'tone', ql.tone
                    ),
                    'results', (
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
                            WHERE rv.round_id = rr.id
                            GROUP BY rv.target_user_id
                        )
                        SELECT coalesce(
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
                        )
                        FROM vote_aggregates va
                        JOIN public.profiles target_p ON va.target_user_id = target_p.id
                    ),
                    'winners', (
                        WITH vote_counts AS (
                            SELECT target_user_id, count(*)::int AS cnt
                            FROM public.round_votes
                            WHERE round_id = rr.id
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
                        )
                        FROM vote_counts vc
                        JOIN max_cnt mc ON vc.cnt = mc.max_votes AND mc.max_votes > 0
                        JOIN public.profiles p ON vc.target_user_id = p.id
                    )
                ) ORDER BY rr.round_number ASC
            ),
            '[]'::jsonb
        ) INTO v_completed_rounds
        FROM revealed_rounds rr
        JOIN public.question_library ql ON rr.question_id = ql.id;

        v_total_rounds := coalesce(jsonb_array_length(v_completed_rounds), 0);

        -- --------------------------------------------------------------------
        -- Overall Summary: Top Winners Across All Revealed Rounds
        -- Non-invented, authentic party-game metric: how many times each player
        -- was chosen as "Most Likely To", with ties fully supported.
        -- --------------------------------------------------------------------
        WITH revealed_rounds AS (
            SELECT id FROM public.game_rounds
            WHERE game_id = v_game.id AND revealed_at IS NOT NULL
        ),
        round_vote_tallies AS (
            SELECT
                rv.round_id,
                rv.target_user_id,
                count(*)::int AS cnt
            FROM public.round_votes rv
            WHERE rv.round_id IN (SELECT id FROM revealed_rounds)
            GROUP BY rv.round_id, rv.target_user_id
        ),
        round_max_tallies AS (
            SELECT round_id, max(cnt) AS max_cnt
            FROM round_vote_tallies
            GROUP BY round_id
        ),
        round_winners_flat AS (
            SELECT rvt.round_id, rvt.target_user_id
            FROM round_vote_tallies rvt
            JOIN round_max_tallies rmt ON rvt.round_id = rmt.round_id AND rvt.cnt = rmt.max_cnt
        ),
        winner_aggregates AS (
            SELECT
                target_user_id,
                count(*)::int AS rounds_won
            FROM round_winners_flat
            GROUP BY target_user_id
        )
        SELECT coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'user_id', wa.target_user_id,
                    'display_name', p.display_name,
                    'avatar_key', p.avatar_key,
                    'rounds_won', wa.rounds_won
                ) ORDER BY wa.rounds_won DESC, p.display_name ASC
            ),
            '[]'::jsonb
        ) INTO v_top_winners
        FROM winner_aggregates wa
        JOIN public.profiles p ON wa.target_user_id = p.id;

        v_final_results := jsonb_build_object(
            'game_id', v_game.id,
            'status', v_game.status,
            'reason', v_reason,
            'total_rounds', v_total_rounds,
            'completed_rounds', v_completed_rounds,
            'overall_summary', jsonb_build_object(
                'total_questions_played', v_total_rounds,
                'top_winners', v_top_winners
            )
        );

        RETURN jsonb_build_object(
            'has_active_game', false,
            'group_id', p_group_id,
            'game_id', v_game.id,
            'is_creator', public.is_group_creator(p_group_id),
            'final_results', v_final_results
        );
    END IF;

    -- ------------------------------------------------------------------------
    -- Active Game in Progress: Existing Authoritative Flow
    -- ------------------------------------------------------------------------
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
            'round', NULL,
            'final_results', NULL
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

    -- Fetch caller's own vote target (if cast)
    SELECT rv.target_user_id INTO v_my_vote_target_id
    FROM public.round_votes rv
    WHERE rv.round_id = v_round.id AND rv.voter_id = v_caller_id;

    -- Results and winners aggregation (strictly restricted to revealed or completed rounds with revealed_at)
    IF v_round.status IN ('revealed', 'completed') AND v_round.revealed_at IS NOT NULL THEN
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
        -- During voting or unrevealed termination, results remain null and winners empty
        v_results := NULL;
        v_winners := '[]'::jsonb;
    END IF;

    RETURN jsonb_build_object(
        'has_active_game', true,
        'game_id', v_game.id,
        'is_creator', public.is_group_creator(p_group_id),
        'final_results', NULL,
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

-- Table and Function Privilege Grants (Least Privilege)
REVOKE ALL ON FUNCTION public.start_game_round(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_game_round(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_room_game_state(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_room_game_state(UUID) TO authenticated;

-- ============================================================================
-- 4. RLS POLICY CORRECTION: round_votes_select_privacy
-- Strict Vote Confidentiality: Other players' votes are visible ONLY after
-- an authorized reveal transition (revealed_at IS NOT NULL).
-- Rounds cancelled or concluded during voting (revealed_at IS NULL) must NEVER
-- expose unrevealed votes, even if round status is 'completed'.
--
-- Invariants:
--   - Room membership required: public.is_group_member(group_id).
--   - Voter can ALWAYS read their own vote: voter_id = auth.uid().
--   - Other players' votes ONLY visible when gr.revealed_at IS NOT NULL.
--   - Explicitly avoids checking gr.status IN ('revealed', 'completed') to prevent
--     leaking unrevealed votes from cancelled or early-ended rounds.
-- ============================================================================
DROP POLICY IF EXISTS "round_votes_select_privacy" ON public.round_votes;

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
              AND gr.revealed_at IS NOT NULL
        )
    )
);
