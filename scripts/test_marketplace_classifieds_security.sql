-- Executable asserts for 20261231190000_marketplace_classifieds_security.sql
-- Run on a local Postgres after the stub schema + migration. Not for production.

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid NOT NULL,
  role public.app_role NOT NULL
);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

DO $$
DECLARE
  owner_id uuid := '11111111-1111-1111-1111-111111111111';
  buyer_id uuid := '22222222-2222-2222-2222-222222222222';
  admin_id uuid := '33333333-3333-3333-3333-333333333333';
  listing_id uuid;
  views integer;
  failed boolean;
BEGIN
  INSERT INTO auth.users (id) VALUES (owner_id), (buyer_id), (admin_id)
  ON CONFLICT DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (admin_id, 'admin');

  UPDATE public.system_settings SET value = 'true'::jsonb WHERE key = 'marketplace_public_enabled';
  UPDATE public.system_settings SET value = 'false'::jsonb WHERE key = 'marketplace_require_approval';

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  INSERT INTO public.marketplace_listings (
    user_id, title, description, price, category, images, status
  ) VALUES (
    owner_id, 'Conta teste', 'Descricao longa o bastante para o anuncio', 10, 'jogos', '["https://example.com/a.jpg"]'::jsonb, 'active'
  ) RETURNING id INTO listing_id;

  -- 1. Views increment only through the definer function.
  PERFORM set_config('request.jwt.claim.sub', buyer_id::text, true);
  views := public.increment_marketplace_listing_view(listing_id);
  IF views <> 1 THEN
    RAISE EXCEPTION 'view increment failed, got %', views;
  END IF;

  views := public.increment_marketplace_listing_view(listing_id);
  IF views <> 1 THEN
    RAISE EXCEPTION 'repeat view should stay 1, got %', views;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  UPDATE public.marketplace_listings SET views_count = 99 WHERE id = listing_id;
  SELECT views_count INTO views FROM public.marketplace_listings WHERE id = listing_id;
  IF views <> 1 THEN
    RAISE EXCEPTION 'client changed views_count to %', views;
  END IF;

  -- 2. Owner cannot reopen a listing removed by staff.
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  UPDATE public.marketplace_listings SET status = 'removed' WHERE id = listing_id;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET status = 'active' WHERE id = listing_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner reactivated a moderated listing';
  END IF;

  IF (SELECT status FROM public.marketplace_listings WHERE id = listing_id) <> 'removed' THEN
    RAISE EXCEPTION 'moderated listing changed status';
  END IF;

  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET title = 'Tentativa' WHERE id = listing_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner edited a moderated listing';
  END IF;

  -- 3. Approval cannot be bypassed with pending -> paused -> active.
  UPDATE public.system_settings SET value = 'true'::jsonb WHERE key = 'marketplace_require_approval';
  INSERT INTO public.marketplace_listings (
    user_id, title, description, price, category, images
  ) VALUES (
    owner_id, 'Outro anuncio', 'Descricao longa o bastante para o anuncio', 20, 'jogos', '["https://example.com/b.jpg"]'::jsonb
  ) RETURNING id INTO listing_id;

  IF (SELECT status FROM public.marketplace_listings WHERE id = listing_id) <> 'pending' THEN
    RAISE EXCEPTION 'new listing should be pending when approval is on';
  END IF;
  IF (SELECT approved_at FROM public.marketplace_listings WHERE id = listing_id) IS NOT NULL THEN
    RAISE EXCEPTION 'pending listing should not be approved yet';
  END IF;

  UPDATE public.marketplace_listings SET status = 'paused' WHERE id = listing_id;

  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET status = 'active' WHERE id = listing_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner bypassed approval via paused';
  END IF;

  UPDATE public.marketplace_listings SET status = 'sold' WHERE id = listing_id;
  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET status = 'active' WHERE id = listing_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner bypassed approval via sold';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  UPDATE public.marketplace_listings SET status = 'active' WHERE id = listing_id;
  IF (SELECT approved_at FROM public.marketplace_listings WHERE id = listing_id) IS NULL THEN
    RAISE EXCEPTION 'staff approval did not stamp approved_at';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  UPDATE public.marketplace_listings SET status = 'paused' WHERE id = listing_id;
  UPDATE public.marketplace_listings SET status = 'active' WHERE id = listing_id;
  IF (SELECT status FROM public.marketplace_listings WHERE id = listing_id) <> 'active' THEN
    RAISE EXCEPTION 'owner could not reactivate an approved listing';
  END IF;

  -- Messages to pending listings are blocked.
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  UPDATE public.marketplace_listings SET status = 'pending', approved_at = NULL WHERE id = listing_id;
  PERFORM set_config('request.jwt.claim.sub', buyer_id::text, true);
  failed := false;
  BEGIN
    INSERT INTO public.marketplace_messages (listing_id, sender_id, receiver_id, content)
    VALUES (listing_id, buyer_id, owner_id, 'Ainda vale?');
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'buyer messaged a pending listing';
  END IF;

  RAISE NOTICE 'marketplace classifieds security asserts passed';
END $$;
