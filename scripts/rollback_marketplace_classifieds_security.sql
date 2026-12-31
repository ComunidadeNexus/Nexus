-- Rollback for 20261231190000_marketplace_classifieds_security.sql
-- Does NOT delete listings, messages, favorites, reports, or storage objects.
-- Pending/removed listings stay in place; convert them first if the old check must return:
--   UPDATE public.marketplace_listings SET status = 'paused' WHERE status IN ('pending', 'removed');
--
-- Apply only in a controlled environment after reviewing. Production is not touched by the app PR.

-- Restore preview-era listing policies (admin storefront, owners still see their rows).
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

CREATE POLICY "Admins or owners can view listings during preview"
ON public.marketplace_listings
FOR SELECT
TO authenticated
USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR user_id = (select auth.uid())
);

CREATE POLICY "Admins can create listings during preview"
ON public.marketplace_listings
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (select auth.uid())
  AND (select public.has_role((select auth.uid()), 'admin'::public.app_role))
);

CREATE POLICY "Users can update their own listings"
ON public.marketplace_listings
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Admins can update any listing"
ON public.marketplace_listings
FOR UPDATE
TO authenticated
USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Users can delete their own listings"
ON public.marketplace_listings
FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own favorites"
ON public.marketplace_favorites
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create favorites"
ON public.marketplace_favorites
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own favorites"
ON public.marketplace_favorites
FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own marketplace messages"
ON public.marketplace_messages
FOR SELECT
USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "Authenticated users can send marketplace messages"
ON public.marketplace_messages
FOR INSERT
WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Receivers can mark messages as read"
ON public.marketplace_messages
FOR UPDATE
USING (auth.uid() = receiver_id);

DROP TRIGGER IF EXISTS marketplace_listings_before_write ON public.marketplace_listings;
DROP TRIGGER IF EXISTS marketplace_messages_before_write ON public.marketplace_messages;
DROP FUNCTION IF EXISTS public.marketplace_listings_before_write();
DROP FUNCTION IF EXISTS public.marketplace_messages_before_write();
DROP FUNCTION IF EXISTS public.increment_marketplace_listing_view(uuid);
DROP FUNCTION IF EXISTS public.marketplace_can_access();
DROP FUNCTION IF EXISTS public.marketplace_is_staff(uuid);
DROP FUNCTION IF EXISTS public.marketplace_require_approval();
DROP FUNCTION IF EXISTS public.marketplace_is_public();
DROP FUNCTION IF EXISTS public.marketplace_setting_enabled(text, boolean);

DROP TABLE IF EXISTS public.marketplace_listing_views;
DROP TABLE IF EXISTS marketplace_private.view_increment_guard;
DROP SCHEMA IF EXISTS marketplace_private;

ALTER TABLE public.marketplace_listings DROP COLUMN IF EXISTS approved_at;
ALTER TABLE public.marketplace_listings DROP COLUMN IF EXISTS approved_by;

-- Keep reported_listing_id and pending status so existing rows stay valid.
-- Storage policies restored to the original folder-only upload rule.
DROP POLICY IF EXISTS marketplace_storage_select ON storage.objects;
DROP POLICY IF EXISTS marketplace_storage_insert ON storage.objects;
DROP POLICY IF EXISTS marketplace_storage_update ON storage.objects;
DROP POLICY IF EXISTS marketplace_storage_delete ON storage.objects;

CREATE POLICY "Marketplace images are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'marketplace');

CREATE POLICY "Authenticated users can upload marketplace images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'marketplace' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own marketplace images"
ON storage.objects FOR DELETE
USING (bucket_id = 'marketplace' AND auth.uid()::text = (storage.foldername(name))[1]);

UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'marketplace';

DELETE FROM public.system_settings
WHERE key IN ('marketplace_public_enabled', 'marketplace_require_approval');
