-- Marketplace improvements: message notifications, seller reviews, listing
-- expiration, and anon Open Graph reads that still respect the public flag.
-- Does not apply itself to production. Rollback: scripts/rollback_marketplace_improvements.sql

-- ---------------------------------------------------------------------------
-- Notifications can point at a listing conversation
-- ---------------------------------------------------------------------------

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS listing_id uuid REFERENCES public.marketplace_listings(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS notifications_marketplace_unread_idx
  ON public.notifications (user_id, listing_id, actor_id)
  WHERE is_read = false AND listing_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.notify_on_marketplace_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_name text;
  listing_title text;
  preview text;
  existing_id uuid;
BEGIN
  IF NEW.receiver_id IS NULL OR NEW.receiver_id = NEW.sender_id THEN
    RETURN NEW;
  END IF;

  SELECT name INTO actor_name
  FROM public.profiles
  WHERE user_id = NEW.sender_id;

  SELECT title INTO listing_title
  FROM public.marketplace_listings
  WHERE id = NEW.listing_id;

  preview := left(btrim(COALESCE(NEW.content, '')), 80);
  IF preview = '' THEN
    preview := 'Enviou uma mensagem';
  END IF;

  SELECT id INTO existing_id
  FROM public.notifications
  WHERE user_id = NEW.receiver_id
    AND type = 'message'::public.notification_type
    AND listing_id = NEW.listing_id
    AND actor_id = NEW.sender_id
    AND is_read = false
  ORDER BY created_at DESC
  LIMIT 1;

  IF existing_id IS NOT NULL THEN
    UPDATE public.notifications
    SET
      title = COALESCE(actor_name, 'Alguém') || ' enviou uma mensagem no anúncio',
      message = COALESCE(listing_title, 'Anúncio') || ': ' || preview,
      created_at = now()
    WHERE id = existing_id;
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (
    user_id, type, title, message, actor_id, listing_id
  ) VALUES (
    NEW.receiver_id,
    'message'::public.notification_type,
    COALESCE(actor_name, 'Alguém') || ' enviou uma mensagem no anúncio',
    COALESCE(listing_title, 'Anúncio') || ': ' || preview,
    NEW.sender_id,
    NEW.listing_id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_on_marketplace_message_trigger ON public.marketplace_messages;
CREATE TRIGGER notify_on_marketplace_message_trigger
AFTER INSERT ON public.marketplace_messages
FOR EACH ROW
EXECUTE FUNCTION public.notify_on_marketplace_message();

REVOKE ALL ON FUNCTION public.notify_on_marketplace_message() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_on_marketplace_message() TO service_role;

-- ---------------------------------------------------------------------------
-- Seller reviews
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.marketplace_seller_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (comment IS NULL OR char_length(comment) <= 280),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, reviewer_id),
  CHECK (reviewer_id <> seller_id)
);

CREATE INDEX IF NOT EXISTS marketplace_seller_reviews_seller_idx
  ON public.marketplace_seller_reviews (seller_id);

CREATE INDEX IF NOT EXISTS marketplace_seller_reviews_listing_idx
  ON public.marketplace_seller_reviews (listing_id);

ALTER TABLE public.marketplace_seller_reviews ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON TABLE public.marketplace_seller_reviews TO authenticated;
GRANT ALL ON TABLE public.marketplace_seller_reviews TO service_role;
REVOKE ALL ON TABLE public.marketplace_seller_reviews FROM anon, PUBLIC;

CREATE OR REPLACE FUNCTION public.marketplace_seller_reviews_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  listing_owner uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.marketplace_can_access() THEN
    RAISE EXCEPTION 'marketplace unavailable' USING ERRCODE = '42501';
  END IF;

  NEW.reviewer_id := uid;
  NEW.comment := NULLIF(btrim(COALESCE(NEW.comment, '')), '');

  IF NEW.comment IS NOT NULL AND char_length(NEW.comment) > 280 THEN
    RAISE EXCEPTION 'comment too long';
  END IF;

  IF NEW.rating IS NULL OR NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'rating must be between 1 and 5';
  END IF;

  SELECT user_id INTO listing_owner
  FROM public.marketplace_listings
  WHERE id = NEW.listing_id;

  IF listing_owner IS NULL THEN
    RAISE EXCEPTION 'listing not found';
  END IF;

  NEW.seller_id := listing_owner;

  IF NEW.seller_id = uid THEN
    RAISE EXCEPTION 'seller cannot review themselves' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.marketplace_messages m
    WHERE m.listing_id = NEW.listing_id
      AND (
        (m.sender_id = uid AND m.receiver_id = listing_owner)
        OR (m.sender_id = listing_owner AND m.receiver_id = uid)
      )
  ) THEN
    RAISE EXCEPTION 'review requires a conversation about this listing' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS marketplace_seller_reviews_before_write ON public.marketplace_seller_reviews;
CREATE TRIGGER marketplace_seller_reviews_before_write
BEFORE INSERT ON public.marketplace_seller_reviews
FOR EACH ROW
EXECUTE FUNCTION public.marketplace_seller_reviews_before_write();

REVOKE ALL ON FUNCTION public.marketplace_seller_reviews_before_write() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_seller_reviews_before_write() TO service_role;

DROP POLICY IF EXISTS marketplace_seller_reviews_select ON public.marketplace_seller_reviews;
CREATE POLICY marketplace_seller_reviews_select
ON public.marketplace_seller_reviews
FOR SELECT
TO authenticated
USING (
  public.marketplace_is_staff((SELECT auth.uid()))
  OR seller_id = (SELECT auth.uid())
  OR reviewer_id = (SELECT auth.uid())
  OR public.marketplace_can_access()
);

DROP POLICY IF EXISTS marketplace_seller_reviews_insert ON public.marketplace_seller_reviews;
CREATE POLICY marketplace_seller_reviews_insert
ON public.marketplace_seller_reviews
FOR INSERT
TO authenticated
WITH CHECK (
  reviewer_id = (SELECT auth.uid())
  AND public.marketplace_can_access()
);

DROP POLICY IF EXISTS marketplace_seller_reviews_delete ON public.marketplace_seller_reviews;
CREATE POLICY marketplace_seller_reviews_delete
ON public.marketplace_seller_reviews
FOR DELETE
TO authenticated
USING (public.marketplace_is_staff((SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.marketplace_seller_reputation(p_seller_id uuid)
RETURNS TABLE (avg_rating numeric, review_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ROUND(AVG(r.rating)::numeric, 2) AS avg_rating,
    COUNT(*)::integer AS review_count
  FROM public.marketplace_seller_reviews r
  WHERE r.seller_id = p_seller_id
    AND (
      public.marketplace_is_staff((SELECT auth.uid()))
      OR p_seller_id = (SELECT auth.uid())
      OR public.marketplace_can_access()
    );
$$;

REVOKE ALL ON FUNCTION public.marketplace_seller_reputation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marketplace_seller_reputation(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Expiration: active listings idle for 30 days become expired
-- ---------------------------------------------------------------------------

ALTER TABLE public.marketplace_listings
  ADD COLUMN IF NOT EXISTS renewed_at timestamptz;

ALTER TABLE public.marketplace_listings
  ADD COLUMN IF NOT EXISTS expiry_warning_sent_at timestamptz;

UPDATE public.marketplace_listings
SET renewed_at = COALESCE(renewed_at, updated_at, created_at, now())
WHERE renewed_at IS NULL;

ALTER TABLE public.marketplace_listings
  ALTER COLUMN renewed_at SET DEFAULT now();

ALTER TABLE public.marketplace_listings
  ALTER COLUMN renewed_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS marketplace_listings_renewed_at_idx
  ON public.marketplace_listings (status, renewed_at);

ALTER TABLE public.marketplace_listings
  DROP CONSTRAINT IF EXISTS marketplace_listings_status_check;

ALTER TABLE public.marketplace_listings
  ADD CONSTRAINT marketplace_listings_status_check
  CHECK (status IN ('pending', 'active', 'sold', 'paused', 'deleted', 'removed', 'expired'));

CREATE TABLE IF NOT EXISTS marketplace_private.listing_expire_guard (
  listing_id uuid PRIMARY KEY,
  txid bigint NOT NULL,
  mode text NOT NULL CHECK (mode IN ('expire', 'warn'))
);

REVOKE ALL ON TABLE marketplace_private.listing_expire_guard FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE marketplace_private.listing_expire_guard TO postgres, service_role;

CREATE TABLE IF NOT EXISTS marketplace_private.listing_renew_guard (
  listing_id uuid PRIMARY KEY,
  txid bigint NOT NULL
);

REVOKE ALL ON TABLE marketplace_private.listing_renew_guard FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE marketplace_private.listing_renew_guard TO postgres, service_role;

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
    NEW.renewed_at := now();
    NEW.expiry_warning_sent_at := NULL;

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

  IF EXISTS (
    SELECT 1
    FROM marketplace_private.listing_expire_guard g
    WHERE g.listing_id = NEW.id
      AND g.txid = txid_current()
      AND g.mode = 'expire'
  ) THEN
    NEW := OLD;
    NEW.status := 'expired';
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM marketplace_private.listing_expire_guard g
    WHERE g.listing_id = NEW.id
      AND g.txid = txid_current()
      AND g.mode = 'warn'
  ) THEN
    NEW := OLD;
    NEW.expiry_warning_sent_at := now();
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM marketplace_private.listing_renew_guard g
    WHERE g.listing_id = NEW.id
      AND g.txid = txid_current()
  ) THEN
    NEW := OLD;
    NEW.status := 'active';
    NEW.renewed_at := now();
    NEW.expiry_warning_sent_at := NULL;
    NEW.updated_at := now();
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
    IF NEW.status = 'active' AND OLD.status IS DISTINCT FROM 'active' THEN
      NEW.renewed_at := now();
      NEW.expiry_warning_sent_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  NEW.approved_at := OLD.approved_at;
  NEW.approved_by := OLD.approved_by;
  NEW.renewed_at := OLD.renewed_at;
  NEW.expiry_warning_sent_at := OLD.expiry_warning_sent_at;

  IF uid IS NULL OR uid <> OLD.user_id THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF OLD.status IN ('deleted', 'removed') THEN
    RAISE EXCEPTION 'listing is closed' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'removed' THEN
    RAISE EXCEPTION 'only staff can moderate a listing' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'expired' THEN
    RAISE EXCEPTION 'only the expiration job can expire a listing' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'pending' AND OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'owner cannot send a listing back to pending' USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'active' AND OLD.approved_at IS NULL THEN
    RAISE EXCEPTION 'listing is waiting for approval' USING ERRCODE = '42501';
  END IF;

  IF NEW.status NOT IN ('pending', 'active', 'sold', 'paused', 'deleted', 'expired') THEN
    RAISE EXCEPTION 'invalid listing status';
  END IF;

  IF NEW.status = 'active' AND (
    OLD.status IS DISTINCT FROM 'active'
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.price IS DISTINCT FROM OLD.price
    OR NEW.images IS DISTINCT FROM OLD.images
    OR NEW.category IS DISTINCT FROM OLD.category
    OR NEW.subcategory IS DISTINCT FROM OLD.subcategory
    OR NEW.condition IS DISTINCT FROM OLD.condition
    OR NEW.location IS DISTINCT FROM OLD.location
    OR NEW.is_negotiable IS DISTINCT FROM OLD.is_negotiable
  ) THEN
    NEW.renewed_at := now();
    NEW.expiry_warning_sent_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.renew_marketplace_listing(p_listing_id uuid)
RETURNS public.marketplace_listings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  listing public.marketplace_listings;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO listing
  FROM public.marketplace_listings
  WHERE id = p_listing_id;

  IF listing.id IS NULL THEN
    RAISE EXCEPTION 'listing not found' USING ERRCODE = 'P0002';
  END IF;

  IF listing.user_id <> uid AND NOT public.marketplace_is_staff(uid) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF listing.status IN ('deleted', 'removed') THEN
    RAISE EXCEPTION 'listing is closed' USING ERRCODE = '42501';
  END IF;

  IF listing.approved_at IS NULL THEN
    RAISE EXCEPTION 'listing is waiting for approval' USING ERRCODE = '42501';
  END IF;

  IF listing.status NOT IN ('active', 'expired', 'paused') THEN
    RAISE EXCEPTION 'listing cannot be renewed';
  END IF;

  INSERT INTO marketplace_private.listing_renew_guard (listing_id, txid)
  VALUES (p_listing_id, txid_current())
  ON CONFLICT (listing_id) DO UPDATE SET txid = EXCLUDED.txid;

  UPDATE public.marketplace_listings
  SET status = 'active'
  WHERE id = p_listing_id
  RETURNING * INTO listing;

  DELETE FROM marketplace_private.listing_renew_guard
  WHERE listing_id = p_listing_id;

  RETURN listing;
END;
$$;

REVOKE ALL ON FUNCTION public.renew_marketplace_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.renew_marketplace_listing(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.expire_marketplace_listings()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec record;
  expired_count integer := 0;
BEGIN
  FOR rec IN
    SELECT id, user_id, title, renewed_at, expiry_warning_sent_at
    FROM public.marketplace_listings
    WHERE status = 'active'
      AND renewed_at <= now() - interval '27 days'
  LOOP
    IF rec.renewed_at <= now() - interval '30 days' THEN
      INSERT INTO marketplace_private.listing_expire_guard (listing_id, txid, mode)
      VALUES (rec.id, txid_current(), 'expire')
      ON CONFLICT (listing_id) DO UPDATE SET txid = EXCLUDED.txid, mode = EXCLUDED.mode;

      UPDATE public.marketplace_listings
      SET status = 'expired'
      WHERE id = rec.id
        AND status = 'active';

      DELETE FROM marketplace_private.listing_expire_guard
      WHERE listing_id = rec.id;

      IF EXISTS (
        SELECT 1 FROM public.marketplace_listings
        WHERE id = rec.id AND status = 'expired'
      ) THEN
        INSERT INTO public.notifications (user_id, type, title, message, listing_id)
        VALUES (
          rec.user_id,
          'system'::public.notification_type,
          'Seu anúncio expirou',
          rec.title || ' saiu da vitrine depois de 30 dias. Toque em Renovar para publicar de novo.',
          rec.id
        );
        expired_count := expired_count + 1;
      END IF;
    ELSIF rec.expiry_warning_sent_at IS NULL THEN
      INSERT INTO marketplace_private.listing_expire_guard (listing_id, txid, mode)
      VALUES (rec.id, txid_current(), 'warn')
      ON CONFLICT (listing_id) DO UPDATE SET txid = EXCLUDED.txid, mode = EXCLUDED.mode;

      UPDATE public.marketplace_listings
      SET expiry_warning_sent_at = now()
      WHERE id = rec.id
        AND status = 'active'
        AND expiry_warning_sent_at IS NULL;

      DELETE FROM marketplace_private.listing_expire_guard
      WHERE listing_id = rec.id;

      IF EXISTS (
        SELECT 1 FROM public.marketplace_listings
        WHERE id = rec.id AND expiry_warning_sent_at IS NOT NULL
      ) THEN
        INSERT INTO public.notifications (user_id, type, title, message, listing_id)
        VALUES (
          rec.user_id,
          'system'::public.notification_type,
          'Seu anúncio expira em 3 dias',
          rec.title || ' sai da vitrine se não for renovado. Abra Meus anúncios e toque em Renovar.',
          rec.id
        );
      END IF;
    END IF;
  END LOOP;

  RETURN expired_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_marketplace_listings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_marketplace_listings() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
      PERFORM cron.unschedule(jobid)
      FROM cron.job
      WHERE jobname = 'marketplace-expire-listings';
      PERFORM cron.schedule(
        'marketplace-expire-listings',
        '15 6 * * *',
        'SELECT public.expire_marketplace_listings()'
      );
    END IF;
  ELSE
    RAISE NOTICE 'pg_cron is not available; run SELECT public.expire_marketplace_listings() daily';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron schedule skipped: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------------
-- Open Graph: anon may read active listings only while the board is public
-- ---------------------------------------------------------------------------

GRANT SELECT ON TABLE public.marketplace_listings TO anon;
GRANT EXECUTE ON FUNCTION public.marketplace_is_public() TO anon;

DROP POLICY IF EXISTS marketplace_listings_select_anon ON public.marketplace_listings;
CREATE POLICY marketplace_listings_select_anon
ON public.marketplace_listings
FOR SELECT
TO anon
USING (
  public.marketplace_is_public()
  AND status = 'active'
);

REVOKE ALL ON FUNCTION public.marketplace_listings_before_write() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_listings_before_write() TO service_role;
