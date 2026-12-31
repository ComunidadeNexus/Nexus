-- Remove the abandoned producer checkout schema.
-- Aborts if any producer, order, webhook, or related flag row exists.
-- Does not touch coin wallets, Stripe checkout, or identity_verifications.
-- Historical migrations that created these objects stay in the repo unchanged.
-- Rollback: scripts/rollback_drop_producer_commerce.sql
-- Do not apply from this PR.

DO $$
DECLARE
  leftover text := '';
BEGIN
  IF to_regclass('public.producer_profiles') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.producer_profiles) THEN
    leftover := leftover || ' producer_profiles';
  END IF;
  IF to_regclass('public.producer_products') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.producer_products) THEN
    leftover := leftover || ' producer_products';
  END IF;
  IF to_regclass('public.orders') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.orders) THEN
    leftover := leftover || ' orders';
  END IF;
  IF to_regclass('public.payment_webhook_events') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.payment_webhook_events) THEN
    leftover := leftover || ' payment_webhook_events';
  END IF;
  IF to_regclass('public.producer_transactions') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.producer_transactions) THEN
    leftover := leftover || ' producer_transactions';
  END IF;
  IF to_regclass('public.product_entitlements') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.product_entitlements) THEN
    leftover := leftover || ' product_entitlements';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'is_producer'
  ) AND EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE is_producer
       OR producer_status IS DISTINCT FROM 'none'
       OR cakto_account_id IS NOT NULL
       OR cakto_account_status IS NOT NULL
       OR cakto_customer_id IS NOT NULL
  ) THEN
    leftover := leftover || ' profiles_producer_flags';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'plans'
      AND column_name = 'cakto_offer_id_monthly'
  ) AND EXISTS (
    SELECT 1
    FROM public.plans
    WHERE cakto_offer_id_monthly IS NOT NULL
       OR cakto_offer_id_yearly IS NOT NULL
  ) THEN
    leftover := leftover || ' plans_offer_ids';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'subscriptions'
      AND column_name = 'provider'
  ) AND EXISTS (
    SELECT 1
    FROM public.subscriptions
    WHERE provider IS DISTINCT FROM 'stripe'
       OR provider_subscription_id IS NOT NULL
  ) THEN
    leftover := leftover || ' subscriptions_provider';
  END IF;

  IF leftover <> '' THEN
    RAISE EXCEPTION 'producer commerce drop aborted; rows exist in:%', leftover;
  END IF;
END $$;

DROP TRIGGER IF EXISTS protect_producer_profile_columns ON public.profiles;
DROP FUNCTION IF EXISTS public.protect_producer_profile_columns();
DROP FUNCTION IF EXISTS public.get_cakto_config();

DROP TABLE IF EXISTS public.product_entitlements;
DROP TABLE IF EXISTS public.producer_transactions;
DROP TABLE IF EXISTS public.orders;
DROP TABLE IF EXISTS public.producer_products;
DROP TABLE IF EXISTS public.producer_profiles;
DROP TABLE IF EXISTS public.payment_webhook_events;

DROP FUNCTION IF EXISTS public.is_approved_producer(uuid);

DROP INDEX IF EXISTS public.profiles_producer_status_idx;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_producer_status_check;
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS is_producer,
  DROP COLUMN IF EXISTS producer_status,
  DROP COLUMN IF EXISTS cakto_account_id,
  DROP COLUMN IF EXISTS cakto_account_status,
  DROP COLUMN IF EXISTS cakto_customer_id;

ALTER TABLE public.plans
  DROP COLUMN IF EXISTS cakto_offer_id_monthly,
  DROP COLUMN IF EXISTS cakto_offer_id_yearly;

DROP INDEX IF EXISTS public.subscriptions_provider_sub_key;
ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_provider_check;
ALTER TABLE public.subscriptions
  DROP COLUMN IF EXISTS provider,
  DROP COLUMN IF EXISTS provider_subscription_id;

DELETE FROM public.system_settings
WHERE key = 'platform_fee_percentage';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'vault')
     AND to_regclass('vault.secrets') IS NOT NULL THEN
    DELETE FROM vault.secrets
    WHERE name IN (
      'CAKTO_CLIENT_ID',
      'CAKTO_CLIENT_SECRET',
      'CAKTO_API_URL',
      'CAKTO_WEBHOOK_SECRET',
      'CAKTO_SUBACCOUNT_ENABLED'
    );
  END IF;
END $$;
