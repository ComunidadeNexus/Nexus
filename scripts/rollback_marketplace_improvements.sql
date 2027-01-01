-- Rollback for 20270101010000_marketplace_improvements.sql
-- Does not delete listings or messages. Reviews are dropped with the table.
-- Convert expired listings first if the old status check must return:
--   UPDATE public.marketplace_listings SET status = 'paused' WHERE status = 'expired';
-- Production is not touched by the app PR.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'marketplace-expire-listings';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron unschedule skipped: %', SQLERRM;
END $$;

DROP TRIGGER IF EXISTS notify_on_marketplace_message_trigger ON public.marketplace_messages;
DROP FUNCTION IF EXISTS public.notify_on_marketplace_message();

DROP FUNCTION IF EXISTS public.marketplace_seller_reputation(uuid);
DROP TRIGGER IF EXISTS marketplace_seller_reviews_before_write ON public.marketplace_seller_reviews;
DROP FUNCTION IF EXISTS public.marketplace_seller_reviews_before_write();
DROP TABLE IF EXISTS public.marketplace_seller_reviews;

DROP FUNCTION IF EXISTS public.renew_marketplace_listing(uuid);
DROP FUNCTION IF EXISTS public.expire_marketplace_listings();

DROP POLICY IF EXISTS marketplace_listings_select_anon ON public.marketplace_listings;
REVOKE SELECT ON TABLE public.marketplace_listings FROM anon;
REVOKE EXECUTE ON FUNCTION public.marketplace_is_public() FROM anon;

DROP INDEX IF EXISTS notifications_marketplace_unread_idx;
ALTER TABLE public.notifications DROP COLUMN IF EXISTS listing_id;

UPDATE public.marketplace_listings SET status = 'paused' WHERE status = 'expired';

ALTER TABLE public.marketplace_listings
  DROP CONSTRAINT IF EXISTS marketplace_listings_status_check;

ALTER TABLE public.marketplace_listings
  ADD CONSTRAINT marketplace_listings_status_check
  CHECK (status IN ('pending', 'active', 'sold', 'paused', 'deleted', 'removed'));

DROP INDEX IF EXISTS marketplace_listings_renewed_at_idx;
ALTER TABLE public.marketplace_listings DROP COLUMN IF EXISTS expiry_warning_sent_at;
ALTER TABLE public.marketplace_listings DROP COLUMN IF EXISTS renewed_at;

DROP TABLE IF EXISTS marketplace_private.listing_expire_guard;
DROP TABLE IF EXISTS marketplace_private.listing_renew_guard;

-- Restore the classifieds write guard from 20261231190000.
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

REVOKE ALL ON FUNCTION public.marketplace_listings_before_write() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_listings_before_write() TO service_role;
