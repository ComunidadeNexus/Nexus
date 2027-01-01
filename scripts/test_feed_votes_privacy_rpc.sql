-- Local asserts for 20270101020000_feed_votes_privacy_rpc.sql
-- Does not connect to production.

DO $$
DECLARE
  author_id uuid := '11111111-1111-4111-8111-111111111111';
  voter_id uuid := '22222222-2222-4222-8222-222222222222';
  outsider_id uuid := '33333333-3333-4333-8333-333333333333';
  nucleo_id uuid;
  post_id uuid;
  curious_down integer;
  like_up integer;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (author_id, 'author@example.test'),
    (voter_id, 'voter@example.test'),
    (outsider_id, 'outsider@example.test')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (user_id, name, username)
  VALUES
    (author_id, 'Author', 'author_test'),
    (voter_id, 'Voter', 'voter_test'),
    (outsider_id, 'Outsider', 'outsider_test')
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.nucleos (name, slug, owner_id, is_private)
  VALUES ('Privado QA', 'privado-qa', author_id, true)
  RETURNING id INTO nucleo_id;

  INSERT INTO public.nucleo_members (nucleo_id, user_id, role)
  VALUES (nucleo_id, author_id, 'owner')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.posts (user_id, nucleo_id, title, content, is_hidden, is_premium_only)
  VALUES (author_id, nucleo_id, 'Segredo', 'post privado', false, false)
  RETURNING id INTO post_id;

  -- Curious must count as a downvote.
  INSERT INTO public.reactions (user_id, post_id, reaction_type)
  VALUES (voter_id, post_id, 'curious');

  SELECT downvotes, upvotes INTO curious_down, like_up FROM public.posts WHERE id = post_id;
  IF curious_down <> 1 OR like_up <> 0 THEN
    RAISE EXCEPTION 'curious vote did not increment downvotes (down=%, up=%)', curious_down, like_up;
  END IF;

  -- Outsider cannot probe another user's nucleo membership.
  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF public.is_nucleo_member(author_id, nucleo_id) THEN
    RAISE EXCEPTION 'outsider probed nucleo membership';
  END IF;
  IF public.has_premium_access(author_id) THEN
    RAISE EXCEPTION 'outsider probed premium access';
  END IF;

  -- Member can still check their own membership.
  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
  IF NOT public.is_nucleo_member(author_id, nucleo_id) THEN
    RAISE EXCEPTION 'owner membership check failed';
  END IF;
END $$;
