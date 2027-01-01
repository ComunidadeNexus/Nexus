-- Asserts for 20261231233000_marketplace_function_grants.sql
-- Run on local Postgres after the repo migrations. Not for production.

DO $$
DECLARE
  fn text;
  client_fns text[] := ARRAY[
    'public.marketplace_require_approval()',
    'public.marketplace_can_access()',
    'public.marketplace_is_staff(uuid)',
    'public.increment_marketplace_listing_view(uuid)'
  ];
  closed_fns text[] := ARRAY[
    'public.marketplace_setting_enabled(text, boolean)',
    'public.marketplace_listings_before_write()',
    'public.marketplace_messages_before_write()'
  ];
BEGIN
  FOREACH fn IN ARRAY client_fns LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon can execute %', fn;
    END IF;
    IF NOT has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'authenticated cannot execute %', fn;
    END IF;
    IF NOT has_function_privilege('service_role', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'service_role cannot execute %', fn;
    END IF;
  END LOOP;

  FOREACH fn IN ARRAY closed_fns LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'anon can execute %', fn;
    END IF;
    IF has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'authenticated can execute %', fn;
    END IF;
    IF has_function_privilege('public', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'public can execute %', fn;
    END IF;
  END LOOP;

  -- Crawlers read the public flag through RLS on active listings.
  IF NOT has_function_privilege('anon', 'public.marketplace_is_public()', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon lost marketplace_is_public';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.marketplace_is_public()', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute marketplace_is_public';
  END IF;

  -- Public community helpers stay callable by anon because RLS policies TO public use them.
  IF NOT has_function_privilege('anon', 'public.has_premium_access(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon lost has_premium_access';
  END IF;
  IF NOT has_function_privilege('anon', 'public.is_nucleo_member(uuid, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon lost is_nucleo_member';
  END IF;
END $$;
