-- Rollback for 20261231235000_identity_attempt_limits.sql
-- Does not update, delete, or rehash identity_verifications rows.
-- Leave the widened status check in place if any row uses digits_checked.
-- Redeploy the previous verify-identity function separately.

DROP FUNCTION IF EXISTS public.finish_identity_attempt(uuid, text);
DROP FUNCTION IF EXISTS public.begin_identity_attempt(uuid);
DROP TABLE IF EXISTS public.identity_verification_attempts;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.identity_verifications WHERE status = 'digits_checked'
  ) THEN
    RAISE NOTICE 'digits_checked rows exist; status check left unchanged';
    RETURN;
  END IF;

  ALTER TABLE public.identity_verifications
    DROP CONSTRAINT IF EXISTS identity_verifications_status_check;

  ALTER TABLE public.identity_verifications
    ADD CONSTRAINT identity_verifications_status_check
    CHECK (status IN ('checksum_verified', 'bureau_verified'));
END $$;
