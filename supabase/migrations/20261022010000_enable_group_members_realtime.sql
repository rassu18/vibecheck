-- ============================================================================
-- FRIENDLOOP MIGRATION: Enable Room Membership Realtime Change Events
-- ============================================================================
-- 1. Full Replica Identity on public.group_members:
--    Under PostgreSQL default replica identity ('DEFAULT'), WAL records for
--    DELETE operations log only the primary key ('id'). The foreign key
--    'group_id' is omitted from the delete payload.
--    Because client subscriptions filter Realtime events by room
--    (filter: group_id=eq.<roomId>), Postgres Realtime requires 'group_id'
--    in the replica identity to evaluate the filter and route DELETE events
--    (such as member leave or kick) to connected room participants.
--    Setting REPLICA IDENTITY FULL ensures all column values are included
--    in the WAL record for DELETE operations.
--
-- 2. Publication Scope:
--    Only public.group_members is added to the supabase_realtime publication.
--    public.groups and public.profiles are intentionally excluded to prevent
--    broadcasting raw room payloads (containing invite_token) or global
--    profile activity. The application employs an Event-as-Signal pattern
--    where Realtime signals trigger authorized, RLS-protected re-fetches.
-- ============================================================================

-- 1. Set replica identity to FULL on public.group_members
ALTER TABLE public.group_members REPLICA IDENTITY FULL;

-- 2. Idempotently add public.group_members to supabase_realtime publication
DO $$
DECLARE
    v_pub_exists BOOLEAN;
    v_table_published BOOLEAN;
BEGIN
    -- Verify that the expected publication 'supabase_realtime' exists.
    -- Fail clearly if absent; do not silently create an unexpected publication.
    SELECT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_publication
        WHERE pubname = 'supabase_realtime'
    ) INTO v_pub_exists;

    IF NOT v_pub_exists THEN
        RAISE EXCEPTION 'Required publication "supabase_realtime" does not exist in the database. Cannot enable Realtime without the supabase_realtime publication.'
            USING ERRCODE = '42704'; -- undefined_object
    END IF;

    -- Check if public.group_members is already registered in supabase_realtime.
    SELECT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'group_members'
    ) INTO v_table_published;

    -- Avoid duplicate publication membership if already added.
    IF NOT v_table_published THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.group_members;
        RAISE NOTICE 'Added public.group_members to publication "supabase_realtime".';
    ELSE
        RAISE NOTICE 'public.group_members is already a member of publication "supabase_realtime" (skipped).';
    END IF;
END;
$$;
