-- FriendLoop Milestone 5E: Enforce Reveal Gate & All Eligible Votes Requirement
-- Migration: 20261023000000_enforce_round_reveal_gate.sql
-- Covers: public.reveal_round_results(p_round_id UUID)
-- Guarantees:
--   1. Host-only authorization preserved (public.is_group_creator).
--   2. Atomic row lock on public.game_rounds FOR UPDATE.
--   3. Hardened search_path = pg_catalog, public and SECURITY DEFINER.
--   4. Eligible voter rule: All active members in public.group_members for this room.
--   5. Minimum 2 active players required to play and reveal results.
--   6. Strict reveal gate: Rejects reveal if any eligible room member has not voted.
--   7. Failed reveal rolls back completely, keeping round in 'voting' and results hidden.
--   8. Idempotent: If already revealed, returns success without error.
--   9. Re-computes authoritative vote_count directly from public.round_votes on reveal.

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
    v_eligible_count INT;
    v_unvoted_count INT;
    v_actual_vote_count INT;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_round_id IS NULL THEN
        RAISE EXCEPTION 'Round ID is required' USING ERRCODE = '22000';
    END IF;

    -- Lock and validate the round
    SELECT id, game_id, group_id, status, round_number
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

    -- ------------------------------------------------------------------------
    -- Eligible Voter Gate:
    -- An eligible voter is any currently active member of the room (group_members).
    -- A minimum of 2 active players is required to play and reveal results.
    -- Reveal is REJECTED if any eligible player has not yet cast a vote.
    -- ------------------------------------------------------------------------
    SELECT count(*)::int INTO v_eligible_count
    FROM public.group_members
    WHERE group_id = v_round.group_id;

    IF v_eligible_count < 2 THEN
        RAISE EXCEPTION 'A game requires at least 2 active players in the room to reveal results'
            USING ERRCODE = '22000';
    END IF;

    -- Count active room members who have not voted in this round
    SELECT count(*)::int INTO v_unvoted_count
    FROM public.group_members gm
    WHERE gm.group_id = v_round.group_id
      AND NOT EXISTS (
          SELECT 1 FROM public.round_votes rv
          WHERE rv.round_id = p_round_id AND rv.voter_id = gm.user_id
      );

    IF v_unvoted_count > 0 THEN
        RAISE EXCEPTION 'Cannot reveal results until all % eligible players have voted (% remaining)',
            v_eligible_count, v_unvoted_count
            USING ERRCODE = '22000';
    END IF;

    -- Compute authoritative actual vote count for the round
    SELECT count(*)::int INTO v_actual_vote_count
    FROM public.round_votes
    WHERE round_id = p_round_id;

    -- Atomically transition status to revealed
    UPDATE public.game_rounds
    SET status = 'revealed',
        vote_count = v_actual_vote_count,
        revealed_at = timezone('utc'::text, now())
    WHERE id = p_round_id;

    RETURN jsonb_build_object(
        'success', true,
        'round_id', p_round_id,
        'status', 'revealed',
        'already_revealed', false,
        'vote_count', v_actual_vote_count,
        'eligible_voters', v_eligible_count
    );
END;
$$;

-- Table and Function Privilege Grants (Least Privilege)
REVOKE ALL ON FUNCTION public.reveal_round_results(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_round_results(UUID) TO authenticated;
