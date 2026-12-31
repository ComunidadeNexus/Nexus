-- Rollback for 20261231233000_marketplace_function_grants.sql
-- Restores the EXECUTE grants that production had after
-- 20261231190000_marketplace_classifieds_security.sql.
-- Does not drop functions, policies, or listing data.
-- Do not run from the app PR. Use only if the grants migration must be undone.

GRANT EXECUTE ON FUNCTION public.marketplace_setting_enabled(text, boolean) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_is_public() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_require_approval() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_is_staff(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_can_access() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_marketplace_listing_view(uuid) TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.marketplace_listings_before_write() TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_messages_before_write() TO PUBLIC, anon, authenticated, service_role;
