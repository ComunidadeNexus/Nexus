-- Asserts after 20261231234000_drop_producer_commerce.sql on an empty local database.

DO $$
BEGIN
  IF to_regclass('public.producer_profiles') IS NOT NULL
     OR to_regclass('public.producer_products') IS NOT NULL
     OR to_regclass('public.orders') IS NOT NULL
     OR to_regclass('public.payment_webhook_events') IS NOT NULL
     OR to_regclass('public.producer_transactions') IS NOT NULL
     OR to_regclass('public.product_entitlements') IS NOT NULL THEN
    RAISE EXCEPTION 'producer commerce tables are still present';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name IN ('is_producer', 'producer_status', 'cakto_account_id', 'cakto_account_status', 'cakto_customer_id')
  ) THEN
    RAISE EXCEPTION 'producer columns remain on profiles';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'plans'
      AND column_name LIKE 'cakto_%'
  ) THEN
    RAISE EXCEPTION 'offer columns remain on plans';
  END IF;

  IF to_regprocedure('public.is_approved_producer(uuid)') IS NOT NULL
     OR to_regprocedure('public.get_cakto_config()') IS NOT NULL
     OR to_regprocedure('public.protect_producer_profile_columns()') IS NOT NULL THEN
    RAISE EXCEPTION 'producer functions remain';
  END IF;

  IF EXISTS (SELECT 1 FROM public.system_settings WHERE key = 'platform_fee_percentage') THEN
    RAISE EXCEPTION 'platform fee setting remains';
  END IF;

  IF EXISTS (SELECT 1 FROM vault.secrets WHERE name LIKE 'CAKTO_%') THEN
    RAISE EXCEPTION 'vault still has checkout secrets';
  END IF;

  IF to_regclass('public.user_wallets') IS NULL
     OR to_regclass('public.subscriptions') IS NULL
     OR to_regclass('public.identity_verifications') IS NULL THEN
    RAISE EXCEPTION 'wallet, subscription, or identity tables were removed';
  END IF;
END $$;
