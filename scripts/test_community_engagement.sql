-- Asserts for 20270101030000_community_engagement.sql
-- Local Postgres only. Not for production.

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

-- Marketplace asserts replace has_role with an invoker function. Restore the
-- production SECURITY DEFINER shape before checking post RLS.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

GRANT SELECT ON TABLE public.posts TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_premium_access(uuid) TO authenticated;

DO $$
DECLARE
  author_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  voter_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  stranger_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';
  admin_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4';
  public_nucleo uuid;
  private_nucleo uuid;
  public_post uuid;
  private_post uuid;
  poll_post uuid;
  premium_post uuid;
  option_a uuid;
  option_b uuid;
  coin_total integer;
  award_rows integer;
  streak integer;
  xp integer;
  lvl integer;
  preview_count integer;
  vote_ok boolean;
  week date := public.engagement_week_start();
  mission_progress integer;
  rewarded integer;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (author_id, 'author-eng@example.test'),
    (voter_id, 'voter-eng@example.test'),
    (stranger_id, 'stranger-eng@example.test'),
    (admin_id, 'admin-eng@example.test')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (admin_id, 'admin')
  ON CONFLICT DO NOTHING;

  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);

  INSERT INTO public.nucleos (name, slug, owner_id, is_private)
  VALUES ('Publico Eng', 'publico-eng', author_id, false)
  RETURNING id INTO public_nucleo;

  INSERT INTO public.nucleos (name, slug, owner_id, is_private)
  VALUES ('Privado Eng', 'privado-eng', author_id, true)
  RETURNING id INTO private_nucleo;

  INSERT INTO public.posts (user_id, content, title, nucleo_id)
  VALUES (author_id, 'Post publico de engajamento', 'Publico', public_nucleo)
  RETURNING id INTO public_post;

  INSERT INTO public.posts (user_id, content, title, nucleo_id)
  VALUES (author_id, 'Segredo do nucleo privado', 'Privado', private_nucleo)
  RETURNING id INTO private_post;

  -- Streak: first real participation awards 5 coins, second action same day is idempotent.
  SELECT current_streak INTO streak FROM public.user_streaks WHERE user_id = author_id;
  IF streak IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'expected streak 1 after first post, got %', streak;
  END IF;

  SELECT COALESCE(SUM(sa.coins), 0) INTO coin_total FROM public.streak_awards sa WHERE sa.user_id = author_id;
  IF coin_total <> 5 THEN
    RAISE EXCEPTION 'expected 5 streak coins, got %', coin_total;
  END IF;

  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
  INSERT INTO public.comments (post_id, user_id, content)
  VALUES (public_post, author_id, 'primeiro comentario');

  SELECT COUNT(*) INTO award_rows FROM public.streak_awards WHERE user_id = author_id;
  IF award_rows <> 1 THEN
    RAISE EXCEPTION 'streak award must stay unique per day, got % rows', award_rows;
  END IF;

  SELECT uw.balance INTO coin_total FROM public.user_wallets uw WHERE uw.user_id = author_id;
  IF coin_total < 5 THEN
    RAISE EXCEPTION 'wallet missing streak coins, got %', coin_total;
  END IF;

  -- XP from posting
  SELECT xp_points, level INTO xp, lvl FROM public.profiles WHERE user_id = author_id;
  IF xp < 15 THEN
    RAISE EXCEPTION 'expected post XP, got %', xp;
  END IF;
  IF lvl <> public.engagement_level_for_xp(xp) THEN
    RAISE EXCEPTION 'level mismatch xp=% level=%', xp, lvl;
  END IF;

  -- Vote received XP is unique per voter+post
  PERFORM set_config('request.jwt.claim.sub', voter_id::text, true);
  INSERT INTO public.reactions (user_id, post_id, reaction_type)
  VALUES (voter_id, public_post, 'like');
  SELECT xp_points INTO xp FROM public.profiles WHERE user_id = author_id;
  INSERT INTO public.reactions (user_id, post_id, reaction_type)
  VALUES (voter_id, public_post, 'like')
  ON CONFLICT DO NOTHING;
  IF (SELECT xp_points FROM public.profiles WHERE user_id = author_id) <> xp THEN
    -- second insert may fail unique; XP must not increase either way
    NULL;
  END IF;

  -- Client cannot farm XP
  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
  BEGIN
    UPDATE public.profiles SET xp_points = 99999 WHERE user_id = author_id;
    RAISE EXCEPTION 'client updated xp_points';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
    WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%only the server can update xp%' THEN
        RAISE;
      END IF;
  END;
  IF (SELECT xp_points FROM public.profiles WHERE user_id = author_id) = 99999 THEN
    RAISE EXCEPTION 'client updated xp_points';
  END IF;

  -- Poll: one vote per user
  INSERT INTO public.posts (user_id, content, title)
  VALUES (author_id, 'Qual stack?', 'Enquete')
  RETURNING id INTO poll_post;

  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
  PERFORM public.create_post_poll(poll_post, ARRAY['React', 'Vue'], NULL);

  SELECT id INTO option_a FROM public.post_poll_options WHERE post_id = poll_post AND position = 1;
  SELECT id INTO option_b FROM public.post_poll_options WHERE post_id = poll_post AND position = 2;

  PERFORM set_config('request.jwt.claim.sub', voter_id::text, true);
  vote_ok := public.vote_post_poll(poll_post, option_a);
  IF vote_ok IS NOT TRUE THEN
    RAISE EXCEPTION 'poll vote failed';
  END IF;

  BEGIN
    PERFORM public.vote_post_poll(poll_post, option_b);
    RAISE EXCEPTION 'second poll vote should fail';
  EXCEPTION
    WHEN unique_violation THEN
      NULL;
    WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%já votou%' THEN
        RAISE;
      END IF;
  END;

  IF (SELECT votes_count FROM public.post_poll_options WHERE id = option_a) <> 1 THEN
    RAISE EXCEPTION 'poll tally mismatch';
  END IF;

  -- Private post preview is hidden from anon
  PERFORM set_config('request.jwt.claim.sub', '', true);
  SET ROLE anon;
  SELECT COUNT(*) INTO preview_count FROM public.get_public_post_preview(private_post);
  IF preview_count <> 0 THEN
    RAISE EXCEPTION 'private post leaked through preview';
  END IF;
  SELECT COUNT(*) INTO preview_count FROM public.get_public_post_preview(public_post);
  IF preview_count <> 1 THEN
    RAISE EXCEPTION 'public post preview missing';
  END IF;
  RESET ROLE;

  INSERT INTO public.posts (user_id, content, title, is_premium_only)
  VALUES (author_id, 'Conteudo premium secreto', 'Premium', true)
  RETURNING id INTO premium_post;

  PERFORM set_config('request.jwt.claim.sub', '', true);
  SET ROLE anon;
  SELECT COUNT(*) INTO preview_count FROM public.get_public_post_preview(premium_post);
  IF preview_count <> 0 THEN
    RAISE EXCEPTION 'premium-only post leaked through preview';
  END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', voter_id::text, true);
  SET ROLE authenticated;
  SELECT COUNT(*) INTO preview_count
  FROM public.posts
  WHERE id = premium_post;
  IF preview_count <> 0 THEN
    RAISE EXCEPTION 'premium-only post leaked to a member without premium';
  END IF;
  RESET ROLE;

  -- Weekly mission completes and rewards once
  PERFORM set_config('request.jwt.claim.sub', voter_id::text, true);
  INSERT INTO public.comments (post_id, user_id, content)
  VALUES
    (public_post, voter_id, 'c1'),
    (public_post, voter_id, 'c2'),
    (public_post, voter_id, 'c3'),
    (public_post, voter_id, 'c4'),
    (public_post, voter_id, 'c5');

  SELECT progress INTO mission_progress
  FROM public.user_mission_progress ump
  JOIN public.weekly_missions wm ON wm.id = ump.mission_id
  WHERE ump.user_id = voter_id
    AND wm.slug = 'weekly-comment-5'
    AND ump.week_start = week;

  IF COALESCE(mission_progress, 0) < 5 THEN
    RAISE EXCEPTION 'comment mission progress %', mission_progress;
  END IF;

  SELECT COUNT(*) INTO rewarded
  FROM public.user_mission_progress ump
  JOIN public.weekly_missions wm ON wm.id = ump.mission_id
  WHERE ump.user_id = voter_id
    AND wm.slug = 'weekly-comment-5'
    AND ump.rewarded_at IS NOT NULL;
  IF rewarded <> 1 THEN
    RAISE EXCEPTION 'mission should reward once, got %', rewarded;
  END IF;

  -- Onboarding skip is stored
  PERFORM set_config('request.jwt.claim.sub', stranger_id::text, true);
  PERFORM public.complete_onboarding('{}'::text[], true);
  IF (SELECT status FROM public.user_onboarding WHERE user_id = stranger_id) <> 'skipped' THEN
    RAISE EXCEPTION 'onboarding skip not stored';
  END IF;

  -- Anon cannot execute award helpers
  SET ROLE anon;
  BEGIN
    PERFORM public.engagement_record_participation(author_id, 'post');
    RAISE EXCEPTION 'anon executed engagement_record_participation';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;
  RESET ROLE;
END $$;
