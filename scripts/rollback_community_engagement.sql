-- Rollback for 20270101030000_community_engagement.sql
-- Does not restore production data. Review before running.

DROP TRIGGER IF EXISTS trg_engagement_on_post ON public.posts;
DROP TRIGGER IF EXISTS trg_engagement_on_comment ON public.comments;
DROP TRIGGER IF EXISTS trg_engagement_on_reaction ON public.reactions;
DROP TRIGGER IF EXISTS trg_engagement_on_nucleo_join ON public.nucleo_members;
DROP TRIGGER IF EXISTS trg_engagement_prepare_karma_write ON public.reactions;
DROP TRIGGER IF EXISTS trg_engagement_clear_stat_write ON public.reactions;
DROP TRIGGER IF EXISTS zz_engagement_clear_stat_write ON public.reactions;
DROP TRIGGER IF EXISTS trg_prevent_profile_stat_tampering ON public.profiles;

DROP FUNCTION IF EXISTS public.get_public_post_preview(uuid);
DROP FUNCTION IF EXISTS public.admin_adjust_xp(uuid, integer, text);
DROP FUNCTION IF EXISTS public.complete_onboarding(text[], boolean);
DROP FUNCTION IF EXISTS public.create_post_poll(uuid, text[], timestamptz);
DROP FUNCTION IF EXISTS public.vote_post_poll(uuid, uuid);
DROP FUNCTION IF EXISTS public.engagement_on_post();
DROP FUNCTION IF EXISTS public.engagement_on_comment();
DROP FUNCTION IF EXISTS public.engagement_on_reaction();
DROP FUNCTION IF EXISTS public.engagement_on_nucleo_join();
DROP FUNCTION IF EXISTS public.engagement_prepare_karma_write();
DROP FUNCTION IF EXISTS public.engagement_clear_stat_write();
DROP FUNCTION IF EXISTS public.engagement_allow_karma_trigger();
DROP FUNCTION IF EXISTS public.prevent_profile_stat_tampering();
DROP FUNCTION IF EXISTS public.engagement_record_participation(uuid, text);
DROP FUNCTION IF EXISTS public.engagement_bump_missions(uuid, text);
DROP FUNCTION IF EXISTS public.engagement_award_mission(uuid, public.weekly_missions, date);
DROP FUNCTION IF EXISTS public.engagement_apply_xp(uuid, integer, text, uuid, uuid);
DROP FUNCTION IF EXISTS public.engagement_allow_stat_write();
DROP FUNCTION IF EXISTS public.engagement_streak_coins(integer);
DROP FUNCTION IF EXISTS public.engagement_level_for_xp(integer);
DROP FUNCTION IF EXISTS public.engagement_week_start(date);
DROP FUNCTION IF EXISTS public.engagement_today();

DROP TABLE IF EXISTS public.user_mission_progress;
DROP TABLE IF EXISTS public.weekly_missions;
DROP TABLE IF EXISTS public.xp_events;
DROP TABLE IF EXISTS public.streak_awards;
DROP TABLE IF EXISTS public.user_daily_activity;
DROP TABLE IF EXISTS public.user_streaks;
DROP TABLE IF EXISTS public.post_poll_votes;
DROP TABLE IF EXISTS public.post_poll_options;
DROP TABLE IF EXISTS public.post_polls;
DROP TABLE IF EXISTS public.user_onboarding;

-- Restore the post/comment visibility left by 20270101020000_feed_votes_privacy_rpc.sql.
DROP POLICY IF EXISTS "Public posts are viewable by everyone" ON public.posts;
CREATE POLICY "Public posts are viewable by everyone"
ON public.posts
FOR SELECT
USING (
  is_hidden = false
  AND (is_premium_only = false OR public.has_premium_access(auth.uid()))
  AND (
    nucleo_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.nucleos n
      WHERE n.id = posts.nucleo_id
        AND (
          n.is_private = false
          OR n.owner_id = auth.uid()
          OR public.is_nucleo_member(auth.uid(), n.id)
        )
    )
  )
);

DROP POLICY IF EXISTS "Comments are viewable by everyone" ON public.comments;
CREATE POLICY "Comments are viewable by everyone"
ON public.comments
FOR SELECT
USING (
  is_hidden = false
  AND EXISTS (
    SELECT 1
    FROM public.posts p
    WHERE p.id = comments.post_id
      AND p.is_hidden = false
      AND (p.is_premium_only = false OR public.has_premium_access(auth.uid()))
      AND (
        p.nucleo_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.nucleos n
          WHERE n.id = p.nucleo_id
            AND (
              n.is_private = false
              OR n.owner_id = auth.uid()
              OR public.is_nucleo_member(auth.uid(), n.id)
            )
        )
      )
  )
);
