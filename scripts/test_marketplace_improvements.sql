-- Asserts for 20270101010000_marketplace_improvements.sql
-- Run on local Postgres after the stub schema + migrations. Not for production.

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
  owner_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  buyer_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  other_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  admin_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
  v_listing_id uuid;
  v_pending_id uuid;
  v_removed_id uuid;
  v_review_id uuid;
  notice_count integer;
  reputation_avg numeric;
  reputation_count integer;
  failed boolean;
  listing_status text;
BEGIN
  INSERT INTO auth.users (id) VALUES (owner_id), (buyer_id), (other_id), (admin_id)
  ON CONFLICT DO NOTHING;
  INSERT INTO public.profiles (user_id, name)
  VALUES
    (owner_id, 'Vendedor'),
    (buyer_id, 'Comprador'),
    (other_id, 'Outro'),
    (admin_id, 'Admin')
  ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name;
  INSERT INTO public.user_roles (user_id, role) VALUES (admin_id, 'admin');

  UPDATE public.system_settings SET value = 'true'::jsonb WHERE key = 'marketplace_public_enabled';
  UPDATE public.system_settings SET value = 'false'::jsonb WHERE key = 'marketplace_require_approval';

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  INSERT INTO public.marketplace_listings (
    user_id, title, description, price, category, images, status
  ) VALUES (
    owner_id, 'Headset teste', 'Descricao longa o bastante para o anuncio', 80, 'jogos',
    '["https://example.com/headset.jpg"]'::jsonb, 'active'
  ) RETURNING id INTO v_listing_id;

  -- Notifications: first message creates one bell item; the next unread message updates it.
  PERFORM set_config('request.jwt.claim.sub', buyer_id::text, true);
  INSERT INTO public.marketplace_messages (listing_id, sender_id, receiver_id, content)
  VALUES (v_listing_id, buyer_id, owner_id, 'Ainda esta disponivel?');

  SELECT count(*) INTO notice_count
  FROM public.notifications
  WHERE user_id = owner_id AND listing_id = v_listing_id AND is_read = false;
  IF notice_count <> 1 THEN
    RAISE EXCEPTION 'first marketplace message should create 1 notification, got %', notice_count;
  END IF;

  INSERT INTO public.marketplace_messages (listing_id, sender_id, receiver_id, content)
  VALUES (v_listing_id, buyer_id, owner_id, 'Posso buscar hoje');

  SELECT count(*) INTO notice_count
  FROM public.notifications
  WHERE user_id = owner_id AND listing_id = v_listing_id AND is_read = false;
  IF notice_count <> 1 THEN
    RAISE EXCEPTION 'unread conversation should stay grouped, got %', notice_count;
  END IF;

  IF (
    SELECT message FROM public.notifications
    WHERE user_id = owner_id AND listing_id = v_listing_id AND is_read = false
  ) NOT LIKE '%Posso buscar hoje%' THEN
    RAISE EXCEPTION 'grouped notification did not refresh the preview';
  END IF;

  -- Reviews: conversation required, one per buyer per listing, seller cannot self-review.
  failed := false;
  BEGIN
    INSERT INTO public.marketplace_seller_reviews (listing_id, seller_id, reviewer_id, rating, comment)
    VALUES (v_listing_id, owner_id, buyer_id, 5, 'Otimo negocio');
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF failed THEN
    RAISE EXCEPTION 'buyer with a conversation could not review';
  END IF;

  failed := false;
  BEGIN
    INSERT INTO public.marketplace_seller_reviews (listing_id, seller_id, reviewer_id, rating)
    VALUES (v_listing_id, owner_id, buyer_id, 4);
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'second review for the same listing was accepted';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', other_id::text, true);
  failed := false;
  BEGIN
    INSERT INTO public.marketplace_seller_reviews (listing_id, seller_id, reviewer_id, rating)
    VALUES (v_listing_id, owner_id, other_id, 1);
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'review without a conversation was accepted';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  failed := false;
  BEGIN
    INSERT INTO public.marketplace_seller_reviews (listing_id, seller_id, reviewer_id, rating)
    VALUES (v_listing_id, owner_id, owner_id, 5);
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'seller reviewed themselves';
  END IF;

  SELECT avg_rating, review_count
    INTO reputation_avg, reputation_count
  FROM public.marketplace_seller_reputation(owner_id);
  IF reputation_count <> 1 OR reputation_avg <> 5 THEN
    RAISE EXCEPTION 'reputation mismatch: % / %', reputation_avg, reputation_count;
  END IF;

  SELECT id INTO v_review_id
  FROM public.marketplace_seller_reviews
  WHERE listing_id = v_listing_id AND reviewer_id = buyer_id;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  DELETE FROM public.marketplace_seller_reviews WHERE id = v_review_id;
  IF EXISTS (SELECT 1 FROM public.marketplace_seller_reviews WHERE id = v_review_id) THEN
    RAISE EXCEPTION 'admin could not remove an abusive review';
  END IF;

  -- Recreate the review so later reputation reads still have a row if needed.
  PERFORM set_config('request.jwt.claim.sub', buyer_id::text, true);
  INSERT INTO public.marketplace_seller_reviews (listing_id, seller_id, reviewer_id, rating, comment)
  VALUES (v_listing_id, owner_id, buyer_id, 5, 'Otimo negocio');

  -- Expiration warning at 27 days, expire at 30, renew restores active.
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  UPDATE public.marketplace_listings
  SET renewed_at = now() - interval '28 days', expiry_warning_sent_at = NULL
  WHERE id = v_listing_id;

  PERFORM public.expire_marketplace_listings();

  SELECT count(*) INTO notice_count
  FROM public.notifications
  WHERE user_id = owner_id AND listing_id = v_listing_id AND title = 'Seu anúncio expira em 3 dias';
  IF notice_count <> 1 THEN
    RAISE EXCEPTION 'missing 3-day expiry warning, got %', notice_count;
  END IF;

  SELECT status INTO listing_status FROM public.marketplace_listings WHERE id = v_listing_id;
  IF listing_status <> 'active' THEN
    RAISE EXCEPTION 'listing expired too early: %', listing_status;
  END IF;

  UPDATE public.marketplace_listings
  SET renewed_at = now() - interval '31 days'
  WHERE id = v_listing_id;

  PERFORM public.expire_marketplace_listings();

  SELECT status INTO listing_status FROM public.marketplace_listings WHERE id = v_listing_id;
  IF listing_status <> 'expired' THEN
    RAISE EXCEPTION 'listing should be expired, got %', listing_status;
  END IF;

  SELECT count(*) INTO notice_count
  FROM public.notifications
  WHERE user_id = owner_id AND listing_id = v_listing_id AND title = 'Seu anúncio expirou';
  IF notice_count <> 1 THEN
    RAISE EXCEPTION 'missing expired notification, got %', notice_count;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.renew_marketplace_listing(v_listing_id);
  SELECT status INTO listing_status FROM public.marketplace_listings WHERE id = v_listing_id;
  IF listing_status <> 'active' THEN
    RAISE EXCEPTION 'renew did not restore active, got %', listing_status;
  END IF;

  -- Owner cannot expire a listing by hand, and removed listings stay locked.
  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET status = 'expired' WHERE id = v_listing_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner expired a listing without the job';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  UPDATE public.marketplace_listings SET status = 'removed' WHERE id = v_listing_id;
  v_removed_id := v_listing_id;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  failed := false;
  BEGIN
    PERFORM public.renew_marketplace_listing(v_removed_id);
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner renewed a moderated listing';
  END IF;

  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET status = 'active' WHERE id = v_removed_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner reactivated a moderated listing';
  END IF;

  -- Approval still cannot be bypassed after the expired status landed.
  UPDATE public.system_settings SET value = 'true'::jsonb WHERE key = 'marketplace_require_approval';
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  INSERT INTO public.marketplace_listings (
    user_id, title, description, price, category, images
  ) VALUES (
    owner_id, 'Pendente teste', 'Descricao longa o bastante para o anuncio', 15, 'jogos',
    '["https://example.com/p.jpg"]'::jsonb
  ) RETURNING id INTO v_pending_id;

  IF (SELECT status FROM public.marketplace_listings WHERE id = v_pending_id) <> 'pending' THEN
    RAISE EXCEPTION 'approval queue stopped working';
  END IF;

  failed := false;
  BEGIN
    UPDATE public.marketplace_listings SET status = 'active' WHERE id = v_pending_id;
  EXCEPTION WHEN others THEN
    failed := true;
  END;
  IF NOT failed THEN
    RAISE EXCEPTION 'owner self-approved a pending listing';
  END IF;

  -- Closed board: anon must not read listing rows.
  UPDATE public.system_settings SET value = 'false'::jsonb WHERE key = 'marketplace_public_enabled';
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  UPDATE public.marketplace_listings SET status = 'active', approved_at = now() WHERE id = v_pending_id;

  RAISE NOTICE 'marketplace improvements asserts passed';
END $$;

-- Anon RLS is checked outside the owner session.
SET ROLE anon;
DO $$
DECLARE
  visible integer;
BEGIN
  SELECT count(*) INTO visible FROM public.marketplace_listings WHERE status = 'active';
  IF visible <> 0 THEN
    RAISE EXCEPTION 'anon saw % listings while the board is closed', visible;
  END IF;
END $$;
RESET ROLE;

UPDATE public.system_settings SET value = 'true'::jsonb WHERE key = 'marketplace_public_enabled';

SET ROLE anon;
DO $$
DECLARE
  visible integer;
  leaked integer;
BEGIN
  SELECT count(*) INTO visible FROM public.marketplace_listings WHERE status = 'active';
  IF visible < 1 THEN
    RAISE EXCEPTION 'anon could not read an active listing while the board is public';
  END IF;
  SELECT count(*) INTO leaked FROM public.marketplace_listings WHERE status <> 'active';
  IF leaked <> 0 THEN
    RAISE EXCEPTION 'anon saw a non-public listing status';
  END IF;
END $$;
RESET ROLE;
