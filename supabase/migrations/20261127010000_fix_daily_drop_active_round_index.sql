-- VibeCheck: Fix uq_active_round_per_game to support 3-question Daily Drops
-- Migration: 20261127010000_fix_daily_drop_active_round_index.sql
--
-- Root Cause:
--   The legacy partial unique index uq_active_round_per_game on public.game_rounds(game_id)
--   allowed only ONE active round per game_id. When get_or_create_daily_drop inserts
--   3 unrevealed rounds (question_index 1, 2, 3) for a daily_drop game, PostgreSQL throws:
--   duplicate key value violates unique constraint "uq_active_round_per_game".
--
-- Fix:
--   1. Drop the legacy single-round-per-game index.
--   2. Recreate the partial unique index scoped by (game_id, COALESCE(question_index, 0))
--      so classic single-round games (question_index IS NULL -> 0) still allow at most
--      1 active round per game, while daily drops can have 3 active rounds (1, 2, 3)
--      without duplicate question_index collisions.

DROP INDEX IF EXISTS public.uq_active_round_per_game;

CREATE UNIQUE INDEX IF NOT EXISTS uq_round_per_game_question_idx
    ON public.game_rounds (game_id, COALESCE(question_index, 0))
    WHERE status IN ('voting', 'revealed');
