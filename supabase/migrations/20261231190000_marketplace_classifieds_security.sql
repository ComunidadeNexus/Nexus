-- Marketplace as a classifieds board: clean RLS, view counting, storage limits,
-- public flag, and optional listing approval. Does not delete listing data.
-- Rollback: scripts/rollback_marketplace_classifieds_security.sql

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.system_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value jsonb NOT NULL,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.system_settings TO authenticated;
GRANT ALL ON TABLE public.system_settings TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'system_settings'
      AND policyname = 'system_settings_admin_all'
  ) THEN
    CREATE POLICY system_settings_admin_all
    ON public.system_settings
    FOR ALL
    TO authenticated
    USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));
  END IF;
END $$;

INSERT INTO public.system_settings (key, value)
SELECT 'marketplace_public_enabled', 'false'::jsonb
WHERE EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema = 'public' AND table_name = 'system_settings'
)
AND NOT EXISTS (
  SELECT 1 FROM public.system_settings WHERE key = 'marketplace_public_enabled'
);

INSERT INTO public.system_settings (key, value)
SELECT 'marketplace_require_approval', 'false'::jsonb
WHERE EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema = 'public' AND table_name = 'system_settings'
)
AND NOT EXISTS (
  SELECT 1 FROM public.system_settings WHERE key = 'marketplace_require_approval'
);

CREATE OR REPLACE FUNCTION public.marketplace_setting_enabled(p_key text, p_default boolean)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'system_settings'
  ) THEN
    RETURN p_default;
  END IF;

  SELECT value INTO raw
  FROM public.system_settings
  WHERE key = p_key
  LIMIT 1;

  IF raw IS NULL THEN
    RETURN p_default;
  END IF;

  IF jsonb_typeof(raw) = 'boolean' THEN
    RETURN raw = 'true'::jsonb;
  END IF;

  IF jsonb_typeof(raw) = 'string' THEN
    RETURN lower(trim(both '"' from raw::text)) IN ('true', 't', '1', 'yes');
  END IF;

  IF jsonb_typeof(raw) = 'number' THEN
    RETURN raw <> '0'::jsonb;
  END IF;

  RETURN p_default;
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_is_public()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.marketplace_setting_enabled('marketplace_public_enabled', false);
$$;

CREATE OR REPLACE FUNCTION public.marketplace_require_approval()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.marketplace_setting_enabled('marketplace_require_approval', false);
$$;

CREATE OR REPLACE FUNCTION public.marketplace_is_staff(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.has_role(p_user_id, 'admin'::public.app_role), false)
      OR COALESCE(public.has_role(p_user_id, 'moderator'::public.app_role), false);
$$;

CREATE OR REPLACE FUNCTION public.marketplace_can_access()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.marketplace_is_staff((SELECT auth.uid()))
      OR public.marketplace_is_public();
$$;

REVOKE ALL ON FUNCTION public.marketplace_setting_enabled(text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.marketplace_is_public() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.marketplace_require_approval() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.marketplace_is_staff(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.marketplace_can_access() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.marketplace_is_public() TO authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_require_approval() TO authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_can_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_is_public() TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_require_approval() TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_can_access() TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_setting_enabled(text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_is_staff(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- Listing status includes pending (approval queue)
-- ---------------------------------------------------------------------------

ALTER TABLE public.marketplace_listings
  DROP CONSTRAINT IF EXISTS marketplace_listings_status_check;

ALTER TABLE public.marketplace_listings
  ADD CONSTRAINT marketplace_listings_status_check
  CHECK (status IN ('pending', 'active', 'sold', 'paused', 'deleted', 'removed'));

ALTER TABLE public.marketplace_listings
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE public.marketplace_listings
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Existing rows already on the board count as approved.
UPDATE public.marketplace_listings
SET approved_at = COALESCE(approved_at, created_at)
WHERE approved_at IS NULL
  AND status <> 'pending';

-- ---------------------------------------------------------------------------
-- View tracking (one counted view per user per listing)
-- ---------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS marketplace_private;
REVOKE ALL ON SCHEMA marketplace_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA marketplace_private TO postgres, service_role;

CREATE TABLE IF NOT EXISTS marketplace_private.view_increment_guard (
  listing_id uuid PRIMARY KEY,
  txid bigint NOT NULL
);

REVOKE ALL ON TABLE marketplace_private.view_increment_guard FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE marketplace_private.view_increment_guard TO postgres, service_role;

CREATE TABLE IF NOT EXISTS public.marketplace_listing_views (
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, user_id)
);

CREATE INDEX IF NOT EXISTS marketplace_listing_views_user_id_idx
  ON public.marketplace_listing_views (user_id);

ALTER TABLE public.marketplace_listing_views ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.marketplace_listing_views FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.marketplace_listing_views TO service_role;

CREATE OR REPLACE FUNCTION public.increment_marketplace_listing_view(p_listing_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  listing_owner uuid;
  listing_status text;
  new_count integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.marketplace_can_access() THEN
    RAISE EXCEPTION 'marketplace unavailable' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, status, views_count
    INTO listing_owner, listing_status, new_count
  FROM public.marketplace_listings
  WHERE id = p_listing_id;

  IF listing_owner IS NULL THEN
    RAISE EXCEPTION 'listing not found' USING ERRCODE = 'P0002';
  END IF;

  IF listing_status <> 'active' THEN
    RETURN COALESCE(new_count, 0);
  END IF;

  IF listing_owner = uid THEN
    RETURN COALESCE(new_count, 0);
  END IF;

  INSERT INTO public.marketplace_listing_views (listing_id, user_id)
  VALUES (p_listing_id, uid)
  ON CONFLICT (listing_id, user_id) DO NOTHING;

  IF FOUND THEN
    INSERT INTO marketplace_private.view_increment_guard (listing_id, txid)
    VALUES (p_listing_id, txid_current())
    ON CONFLICT (listing_id) DO UPDATE SET txid = EXCLUDED.txid;

    UPDATE public.marketplace_listings
    SET views_count = views_count + 1
    WHERE id = p_listing_id
    RETURNING views_count INTO new_count;

    DELETE FROM marketplace_private.view_increment_guard
    WHERE listing_id = p_listing_id;
  END IF;

  RETURN COALESCE(new_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.increment_marketplace_listing_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_marketplace_listing_view(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_marketplace_listing_view(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- Reports can target a listing
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reported_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reported_post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL,
  reported_comment_id uuid REFERENCES public.comments(id) ON DELETE SET NULL,
  reason text NOT NULL,
  status text DEFAULT 'pending',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS reported_listing_id uuid REFERENCES public.marketplace_listings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS reports_reported_listing_id_idx
  ON public.reports (reported_listing_id);

GRANT SELECT, INSERT, UPDATE ON TABLE public.reports TO authenticated;
GRANT ALL ON TABLE public.reports TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reports'
      AND policyname = 'reports_insert_own'
  ) THEN
    CREATE POLICY reports_insert_own
    ON public.reports
    FOR INSERT
    TO authenticated
    WITH CHECK (reporter_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reports'
      AND policyname = 'reports_admin_select'
  ) THEN
    CREATE POLICY reports_admin_select
    ON public.reports
    FOR SELECT
    TO authenticated
    USING (
      reporter_id = (SELECT auth.uid())
      OR public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'reports'
      AND policyname = 'reports_admin_update'
  ) THEN
    CREATE POLICY reports_admin_update
    ON public.reports
    FOR UPDATE
    TO authenticated
    USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Write guards
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.marketplace_listings_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  staff boolean := public.marketplace_is_staff(uid);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF uid IS NULL THEN
      RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
    END IF;
    IF NEW.user_id IS DISTINCT FROM uid THEN
      RAISE EXCEPTION 'cannot create listing for another user' USING ERRCODE = '42501';
    END IF;
    IF NOT public.marketplace_can_access() THEN
      RAISE EXCEPTION 'marketplace unavailable' USING ERRCODE = '42501';
    END IF;

    NEW.views_count := 0;
    NEW.currency := COALESCE(NULLIF(NEW.currency, ''), 'BRL');
    NEW.approved_at := NULL;
    NEW.approved_by := NULL;

    IF staff THEN
      NEW.status := COALESCE(NEW.status, 'active');
    ELSIF public.marketplace_require_approval() THEN
      NEW.status := 'pending';
    ELSE
      NEW.status := 'active';
    END IF;

    IF NEW.status = 'active' THEN
      NEW.approved_at := now();
      NEW.approved_by := uid;
    END IF;

    IF NEW.images IS NULL THEN
      NEW.images := '[]'::jsonb;
    END IF;
    IF jsonb_typeof(NEW.images) <> 'array' OR jsonb_array_length(NEW.images) > 5 THEN
      RAISE EXCEPTION 'listing images must be an array of at most 5 items';
    END IF;

    RETURN NEW;
  END IF;

  -- UPDATE
  NEW.user_id := OLD.user_id;
  NEW.created_at := OLD.created_at;

  IF EXISTS (
    SELECT 1
    FROM marketplace_private.view_increment_guard g
    WHERE g.listing_id = NEW.id
      AND g.txid = txid_current()
  ) AND NEW.views_count = OLD.views_count + 1 THEN
    NEW := OLD;
    NEW.views_count := OLD.views_count + 1;
    NEW.updated_at := OLD.updated_at;
    RETURN NEW;
  END IF;

  NEW.views_count := OLD.views_count;

  IF NEW.images IS NULL THEN
    NEW.images := '[]'::jsonb;
  END IF;
  IF jsonb_typeof(NEW.images) <> 'array' OR jsonb_array_length(NEW.images) > 5 THEN
    RAISE EXCEPTION 'listing images must be an array of at most 5 items';
  END IF;

  IF staff THEN
    IF NEW.status = 'active' AND OLD.approved_at IS NULL THEN
      NEW.approved_at := now();
      NEW.approved_by := uid;
    ELSE
      NEW.approved_at := COALESCE(NEW.approved_at, OLD.approved_at);
      NEW.approved_by := COALESCE(NEW.approved_by, OLD.approved_by);
    END IF;
    RETURN NEW;
  END IF;

  NEW.approved_at := OLD.approved_at;
  NEW.approved_by := OLD.approved_by;

  IF uid IS NULL OR uid <> OLD.user_id THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF OLD.status IN ('deleted', 'removed') THEN
    RAISE EXCEPTION 'listing is closed' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'removed' THEN
    RAISE EXCEPTION 'only staff can moderate a listing' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'pending' AND OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'owner cannot send a listing back to pending' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'active' AND OLD.approved_at IS NULL THEN
    RAISE EXCEPTION 'listing is waiting for approval' USING ERRCODE = '42501';
  END IF;

  IF NEW.status NOT IN ('pending', 'active', 'sold', 'paused', 'deleted') THEN
    RAISE EXCEPTION 'invalid listing status';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS marketplace_listings_before_write ON public.marketplace_listings;
CREATE TRIGGER marketplace_listings_before_write
BEFORE INSERT OR UPDATE ON public.marketplace_listings
FOR EACH ROW
EXECUTE FUNCTION public.marketplace_listings_before_write();

CREATE OR REPLACE FUNCTION public.marketplace_messages_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  listing_owner uuid;
  listing_status text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.listing_id := OLD.listing_id;
    NEW.sender_id := OLD.sender_id;
    NEW.receiver_id := OLD.receiver_id;
    NEW.content := OLD.content;
    NEW.created_at := OLD.created_at;
    RETURN NEW;
  END IF;

  IF (SELECT auth.uid()) IS NULL OR NEW.sender_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF NEW.sender_id = NEW.receiver_id THEN
    RAISE EXCEPTION 'cannot message yourself';
  END IF;

  IF NEW.content IS NULL OR length(trim(NEW.content)) = 0 OR length(NEW.content) > 2000 THEN
    RAISE EXCEPTION 'invalid message content';
  END IF;

  SELECT user_id, status INTO listing_owner, listing_status
  FROM public.marketplace_listings
  WHERE id = NEW.listing_id;

  IF listing_owner IS NULL THEN
    RAISE EXCEPTION 'listing not found';
  END IF;

  IF listing_status IN ('deleted', 'removed', 'pending') THEN
    RAISE EXCEPTION 'listing unavailable';
  END IF;

  IF listing_owner <> NEW.sender_id AND listing_owner <> NEW.receiver_id THEN
    RAISE EXCEPTION 'messages must include the listing owner';
  END IF;

  NEW.is_read := false;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS marketplace_messages_before_write ON public.marketplace_messages;
CREATE TRIGGER marketplace_messages_before_write
BEFORE INSERT OR UPDATE ON public.marketplace_messages
FOR EACH ROW
EXECUTE FUNCTION public.marketplace_messages_before_write();

-- ---------------------------------------------------------------------------
-- RLS: drop every existing policy, then recreate a coherent set
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('marketplace_listings', 'marketplace_favorites', 'marketplace_messages')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

CREATE POLICY marketplace_listings_select
ON public.marketplace_listings
FOR SELECT
TO authenticated
USING (
  public.marketplace_is_staff((SELECT auth.uid()))
  OR user_id = (SELECT auth.uid())
  OR (
    public.marketplace_can_access()
    AND status = 'active'
  )
);

CREATE POLICY marketplace_listings_insert
ON public.marketplace_listings
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND public.marketplace_can_access()
);

CREATE POLICY marketplace_listings_update
ON public.marketplace_listings
FOR UPDATE
TO authenticated
USING (
  public.marketplace_is_staff((SELECT auth.uid()))
  OR (
    user_id = (SELECT auth.uid())
    AND status NOT IN ('deleted', 'removed')
  )
)
WITH CHECK (
  public.marketplace_is_staff((SELECT auth.uid()))
  OR user_id = (SELECT auth.uid())
);

CREATE POLICY marketplace_listings_delete
ON public.marketplace_listings
FOR DELETE
TO authenticated
USING (public.marketplace_is_staff((SELECT auth.uid())));

CREATE POLICY marketplace_favorites_select
ON public.marketplace_favorites
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY marketplace_favorites_insert
ON public.marketplace_favorites
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND public.marketplace_can_access()
  AND EXISTS (
    SELECT 1
    FROM public.marketplace_listings l
    WHERE l.id = listing_id
      AND (
        l.status = 'active'
        OR l.user_id = (SELECT auth.uid())
        OR public.marketplace_is_staff((SELECT auth.uid()))
      )
  )
);

CREATE POLICY marketplace_favorites_delete
ON public.marketplace_favorites
FOR DELETE
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY marketplace_messages_select
ON public.marketplace_messages
FOR SELECT
TO authenticated
USING (
  sender_id = (SELECT auth.uid())
  OR receiver_id = (SELECT auth.uid())
  OR public.marketplace_is_staff((SELECT auth.uid()))
);

CREATE POLICY marketplace_messages_insert
ON public.marketplace_messages
FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = (SELECT auth.uid())
  AND public.marketplace_can_access()
  AND sender_id <> receiver_id
);

CREATE POLICY marketplace_messages_update
ON public.marketplace_messages
FOR UPDATE
TO authenticated
USING (receiver_id = (SELECT auth.uid()))
WITH CHECK (receiver_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage: own folder + permission to sell; keep public read of listing photos
-- ---------------------------------------------------------------------------

UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'marketplace';

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        policyname ILIKE '%marketplace%'
        OR COALESCE(qual, '') ILIKE '%marketplace%'
        OR COALESCE(with_check, '') ILIKE '%marketplace%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
  END LOOP;
END $$;

CREATE POLICY marketplace_storage_select
ON storage.objects
FOR SELECT
USING (bucket_id = 'marketplace');

CREATE POLICY marketplace_storage_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'marketplace'
  AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  AND public.marketplace_can_access()
);

CREATE POLICY marketplace_storage_update
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'marketplace'
  AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  AND public.marketplace_can_access()
)
WITH CHECK (
  bucket_id = 'marketplace'
  AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  AND public.marketplace_can_access()
);

CREATE POLICY marketplace_storage_delete
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'marketplace'
  AND (
    (SELECT auth.uid())::text = (storage.foldername(name))[1]
    OR public.marketplace_is_staff((SELECT auth.uid()))
  )
);

-- Realtime for listing chat
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'marketplace_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.marketplace_messages;
  END IF;
END $$;
