-- Tighten EXECUTE on marketplace SECURITY DEFINER functions.
-- Supabase grants EXECUTE directly to anon and authenticated, so
-- REVOKE ... FROM PUBLIC in 20261231190000 does not remove those grants.
-- Rollback: scripts/rollback_marketplace_function_grants.sql
-- Do not apply from this PR. Production stays unchanged until the owner runs it.

REVOKE ALL ON FUNCTION public.marketplace_setting_enabled(text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_is_public() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_require_approval() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_is_staff(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_can_access() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_marketplace_listing_view(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_listings_before_write() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_messages_before_write() FROM PUBLIC, anon, authenticated;

-- Storefront RPCs are called only after login. Marketplace routes sit behind
-- ProtectedRoute, and LeftSidebar mounts only inside the signed-in layout.
-- anon does not need marketplace_is_public.
GRANT EXECUTE ON FUNCTION public.marketplace_is_public() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_require_approval() TO authenticated, service_role;

-- RLS policies TO authenticated call these helpers, so signed-in users need EXECUTE.
GRANT EXECUTE ON FUNCTION public.marketplace_can_access() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_is_staff(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_marketplace_listing_view(uuid) TO authenticated, service_role;

-- Internal helper and trigger functions are not a client API.
GRANT EXECUTE ON FUNCTION public.marketplace_setting_enabled(text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_listings_before_write() TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_messages_before_write() TO service_role;
