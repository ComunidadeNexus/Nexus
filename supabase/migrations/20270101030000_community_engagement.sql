-- Community engagement: onboarding, polls, streak, XP/levels, weekly missions.
-- Apply AFTER 20270101020000_feed_votes_privacy_rpc.sql (PR #27) when that lands.
-- Do not apply to production from this PR.

-- ---------------------------------------------------------------------------
-- Privacy: private nucleo posts/comments must not leak
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public posts are viewable by everyone" ON public.posts;
CREATE POLICY "Public posts are viewable by everyone"
ON public.posts FOR SELECT
USING (
  is_hidden = false
  AND (
    is_premium_only = false
    OR public.has_premium_access(auth.uid())
  )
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
          OR public.has_role(auth.uid(), 'admin'::public.app_role)
        )
    )
  )
);

DROP POLICY IF EXISTS "Comments are viewable by everyone" ON public.comments;
CREATE POLICY "Comments are viewable by everyone"
ON public.comments FOR SELECT
USING (
  is_hidden = false
  AND EXISTS (
    SELECT 1
    FROM public.posts p
    WHERE p.id = comments.post_id
      AND p.is_hidden = false
      AND (
        p.is_premium_only = false
        OR public.has_premium_access(auth.uid())
      )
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
              OR public.has_role(auth.uid(), 'admin'::public.app_role)
            )
        )
      )
  )
);

-- ---------------------------------------------------------------------------
-- Protect XP / level / karma from client writes
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_profile_stat_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.xp_points IS DISTINCT FROM OLD.xp_points
     OR NEW.level IS DISTINCT FROM OLD.level
     OR NEW.karma IS DISTINCT FROM OLD.karma THEN
    -- Nested trigger writes (posts, comments, votes) are allowed.
    IF pg_trigger_depth() > 1 THEN
      RETURN NEW;
    END IF;
    IF (SELECT auth.uid()) IS NULL
       OR NOT public.has_role((SELECT auth.uid()), 'admin'::public.app_role) THEN
      RAISE EXCEPTION 'only the server can update xp, level or karma'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_stat_tampering ON public.profiles;
CREATE TRIGGER trg_prevent_profile_stat_tampering
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_profile_stat_tampering();

REVOKE ALL ON FUNCTION public.prevent_profile_stat_tampering() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.engagement_today()
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (timezone('America/Sao_Paulo', now()))::date;
$$;

CREATE OR REPLACE FUNCTION public.engagement_week_start(p_day date DEFAULT public.engagement_today())
RETURNS date
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT (p_day - ((EXTRACT(ISODOW FROM p_day)::integer) - 1));
$$;

CREATE OR REPLACE FUNCTION public.engagement_level_for_xp(p_xp integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT GREATEST(1, (GREATEST(COALESCE(p_xp, 0), 0) / 250) + 1);
$$;

CREATE OR REPLACE FUNCTION public.engagement_streak_coins(p_streak integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN COALESCE(p_streak, 0) <= 0 THEN 0
    WHEN p_streak = 1 THEN 5
    WHEN p_streak = 2 THEN 8
    WHEN p_streak = 3 THEN 12
    WHEN p_streak = 4 THEN 16
    WHEN p_streak = 5 THEN 20
    WHEN p_streak = 6 THEN 25
    ELSE 30
  END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_allow_stat_write()
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('nexus.allow_stat_write', '1', true);
END;
$$;

REVOKE ALL ON FUNCTION public.engagement_today() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.engagement_today() TO authenticated;
REVOKE ALL ON FUNCTION public.engagement_week_start(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.engagement_week_start(date) TO authenticated;
REVOKE ALL ON FUNCTION public.engagement_level_for_xp(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.engagement_level_for_xp(integer) TO authenticated;
REVOKE ALL ON FUNCTION public.engagement_streak_coins(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.engagement_streak_coins(integer) TO authenticated;
REVOKE ALL ON FUNCTION public.engagement_allow_stat_write() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_onboarding (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'skipped', 'completed')),
  interests text[] NOT NULL DEFAULT '{}'::text[],
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_onboarding ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own onboarding" ON public.user_onboarding;
CREATE POLICY "Users read own onboarding"
ON public.user_onboarding FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.user_onboarding FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.user_onboarding TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_onboarding(
  p_interests text[] DEFAULT '{}'::text[],
  p_skipped boolean DEFAULT false
)
RETURNS public.user_onboarding
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  cleaned text[];
  result public.user_onboarding;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT trim(value)), '{}'::text[])
  INTO cleaned
  FROM unnest(COALESCE(p_interests, '{}'::text[])) AS value
  WHERE trim(value) <> ''
    AND length(trim(value)) <= 40;

  INSERT INTO public.user_onboarding (user_id, status, interests, completed_at, updated_at)
  VALUES (
    uid,
    CASE WHEN p_skipped THEN 'skipped' ELSE 'completed' END,
    CASE WHEN p_skipped THEN '{}'::text[] ELSE cleaned END,
    now(),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE
    SET status = EXCLUDED.status,
        interests = EXCLUDED.interests,
        completed_at = COALESCE(public.user_onboarding.completed_at, now()),
        updated_at = now()
    WHERE public.user_onboarding.status = 'pending'
  RETURNING * INTO result;

  IF result.user_id IS NULL THEN
    SELECT * INTO result FROM public.user_onboarding WHERE user_id = uid;
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_onboarding(text[], boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_onboarding(text[], boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- Polls
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.post_polls (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.post_poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.post_polls(post_id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 80),
  position integer NOT NULL CHECK (position BETWEEN 1 AND 6),
  votes_count integer NOT NULL DEFAULT 0,
  UNIQUE (post_id, position)
);

CREATE TABLE IF NOT EXISTS public.post_poll_votes (
  post_id uuid NOT NULL REFERENCES public.post_polls(post_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.post_poll_options(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_poll_options_post ON public.post_poll_options(post_id);
CREATE INDEX IF NOT EXISTS idx_post_poll_votes_option ON public.post_poll_votes(option_id);

ALTER TABLE public.post_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_poll_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Polls follow post visibility" ON public.post_polls;
CREATE POLICY "Polls follow post visibility"
ON public.post_polls FOR SELECT
USING (
  EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_polls.post_id)
);

DROP POLICY IF EXISTS "Poll options follow post visibility" ON public.post_poll_options;
CREATE POLICY "Poll options follow post visibility"
ON public.post_poll_options FOR SELECT
USING (
  EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_poll_options.post_id)
);

DROP POLICY IF EXISTS "Users read own poll vote" ON public.post_poll_votes;
CREATE POLICY "Users read own poll vote"
ON public.post_poll_votes FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.post_polls FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.post_poll_options FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.post_poll_votes FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.post_polls TO anon, authenticated;
GRANT SELECT ON TABLE public.post_poll_options TO anon, authenticated;
GRANT SELECT ON TABLE public.post_poll_votes TO authenticated;

CREATE OR REPLACE FUNCTION public.create_post_poll(
  p_post_id uuid,
  p_options text[],
  p_ends_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  option_count integer;
  idx integer;
  cleaned text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.posts WHERE id = p_post_id AND user_id = uid
  ) THEN
    RAISE EXCEPTION 'somente o autor pode criar a enquete' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.post_polls WHERE post_id = p_post_id) THEN
    RAISE EXCEPTION 'este post já tem enquete' USING ERRCODE = '23505';
  END IF;

  option_count := COALESCE(array_length(p_options, 1), 0);
  IF option_count < 2 OR option_count > 6 THEN
    RAISE EXCEPTION 'a enquete precisa de 2 a 6 opções' USING ERRCODE = '22023';
  END IF;

  IF p_ends_at IS NOT NULL AND p_ends_at <= now() THEN
    RAISE EXCEPTION 'a data de encerramento precisa ser no futuro' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.post_polls (post_id, ends_at) VALUES (p_post_id, p_ends_at);

  FOR idx IN 1..option_count LOOP
    cleaned := trim(p_options[idx]);
    IF cleaned IS NULL OR cleaned = '' THEN
      RAISE EXCEPTION 'opção vazia não é permitida' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.post_poll_options (post_id, label, position)
    VALUES (p_post_id, left(cleaned, 80), idx);
  END LOOP;

  RETURN p_post_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.vote_post_poll(
  p_post_id uuid,
  p_option_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  poll public.post_polls;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO poll FROM public.post_polls WHERE post_id = p_post_id;
  IF poll.post_id IS NULL THEN
    RAISE EXCEPTION 'enquete não encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF poll.ends_at IS NOT NULL AND poll.ends_at <= now() THEN
    RAISE EXCEPTION 'esta enquete já encerrou' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.posts p
    WHERE p.id = p_post_id
      AND p.is_hidden = false
      AND (
        p.is_premium_only = false
        OR public.has_premium_access(uid)
      )
      AND (
        p.nucleo_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.nucleos n
          WHERE n.id = p.nucleo_id
            AND (n.is_private = false OR public.is_nucleo_member(uid, n.id))
        )
      )
  ) THEN
    RAISE EXCEPTION 'post indisponível' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.post_poll_options
    WHERE id = p_option_id AND post_id = p_post_id
  ) THEN
    RAISE EXCEPTION 'opção inválida' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.post_poll_votes (post_id, user_id, option_id)
  VALUES (p_post_id, uid, p_option_id);

  UPDATE public.post_poll_options
  SET votes_count = votes_count + 1
  WHERE id = p_option_id;

  PERFORM public.engagement_record_participation(uid, 'vote');
  RETURN true;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'você já votou nesta enquete' USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.create_post_poll(uuid, text[], timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_post_poll(uuid, text[], timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.vote_post_poll(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vote_post_poll(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Streak, XP, missions tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_streaks (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  current_streak integer NOT NULL DEFAULT 0,
  longest_streak integer NOT NULL DEFAULT 0,
  last_activity_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_daily_activity (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date date NOT NULL,
  posted boolean NOT NULL DEFAULT false,
  commented boolean NOT NULL DEFAULT false,
  voted boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, activity_date)
);

CREATE TABLE IF NOT EXISTS public.streak_awards (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date date NOT NULL,
  streak_count integer NOT NULL,
  coins integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, activity_date)
);

CREATE TABLE IF NOT EXISTS public.xp_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id uuid,
  source text NOT NULL CHECK (source IN ('post', 'comment', 'vote_received', 'mission', 'admin')),
  source_id uuid,
  amount integer NOT NULL,
  activity_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_post
  ON public.xp_events (user_id, source_id)
  WHERE source = 'post' AND source_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_comment
  ON public.xp_events (user_id, source_id)
  WHERE source = 'comment' AND source_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_vote
  ON public.xp_events (user_id, actor_id, source_id)
  WHERE source = 'vote_received' AND source_id IS NOT NULL AND actor_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_events_mission
  ON public.xp_events (user_id, source_id)
  WHERE source = 'mission' AND source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_xp_events_user_day
  ON public.xp_events (user_id, activity_date, source);

CREATE TABLE IF NOT EXISTS public.weekly_missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  metric text NOT NULL CHECK (metric IN ('posts', 'comments', 'votes', 'nucleo_joins')),
  target integer NOT NULL CHECK (target > 0),
  coin_reward integer NOT NULL DEFAULT 0 CHECK (coin_reward >= 0),
  xp_reward integer NOT NULL DEFAULT 0 CHECK (xp_reward >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_mission_progress (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id uuid NOT NULL REFERENCES public.weekly_missions(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  progress integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  rewarded_at timestamptz,
  PRIMARY KEY (user_id, mission_id, week_start)
);

ALTER TABLE public.user_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_daily_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.streak_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_mission_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Streaks are viewable" ON public.user_streaks;
CREATE POLICY "Streaks are viewable"
ON public.user_streaks FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Users read own daily activity" ON public.user_daily_activity;
CREATE POLICY "Users read own daily activity"
ON public.user_daily_activity FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own streak awards" ON public.streak_awards;
CREATE POLICY "Users read own streak awards"
ON public.streak_awards FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own xp events" ON public.xp_events;
CREATE POLICY "Users read own xp events"
ON public.xp_events FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Active missions are readable" ON public.weekly_missions;
CREATE POLICY "Active missions are readable"
ON public.weekly_missions FOR SELECT
TO authenticated
USING (is_active = true OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Admins manage missions" ON public.weekly_missions;
CREATE POLICY "Admins manage missions"
ON public.weekly_missions FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Users read own mission progress" ON public.user_mission_progress;
CREATE POLICY "Users read own mission progress"
ON public.user_mission_progress FOR SELECT
TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::public.app_role));

REVOKE ALL ON TABLE public.user_streaks FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.user_daily_activity FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.streak_awards FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.xp_events FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.weekly_missions FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.user_mission_progress FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.user_streaks TO authenticated;
GRANT SELECT ON TABLE public.user_daily_activity TO authenticated;
GRANT SELECT ON TABLE public.streak_awards TO authenticated;
GRANT SELECT ON TABLE public.xp_events TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.weekly_missions TO authenticated;
GRANT SELECT ON TABLE public.user_mission_progress TO authenticated;

INSERT INTO public.weekly_missions (slug, title, description, metric, target, coin_reward, xp_reward, sort_order)
VALUES
  ('weekly-comment-5', 'Comente em 5 posts', 'Deixe 5 comentários nesta semana.', 'comments', 5, 20, 40, 1),
  ('weekly-post-1', 'Publique 1 post', 'Publique pelo menos 1 post nesta semana.', 'posts', 1, 15, 30, 2),
  ('weekly-vote-5', 'Vote em 5 posts', 'Vote em 5 posts da comunidade nesta semana.', 'votes', 5, 10, 20, 3)
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Award helpers (not callable by clients)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.engagement_apply_xp(
  p_user_id uuid,
  p_amount integer,
  p_source text,
  p_source_id uuid DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  today date := public.engagement_today();
  awarded_today integer;
  cap integer;
  new_xp integer;
  new_level integer;
  old_level integer;
BEGIN
  IF p_user_id IS NULL OR p_amount IS NULL OR p_amount = 0 THEN
    RETURN 0;
  END IF;

  cap := CASE p_source
    WHEN 'post' THEN 3
    WHEN 'comment' THEN 10
    WHEN 'vote_received' THEN 20
    ELSE 1000
  END;

  IF p_source IN ('post', 'comment', 'vote_received') THEN
    SELECT COUNT(*) INTO awarded_today
    FROM public.xp_events
    WHERE user_id = p_user_id
      AND activity_date = today
      AND source = p_source
      AND amount > 0;
    IF awarded_today >= cap THEN
      RETURN 0;
    END IF;
  END IF;

  BEGIN
    INSERT INTO public.xp_events (user_id, actor_id, source, source_id, amount, activity_date)
    VALUES (p_user_id, p_actor_id, p_source, p_source_id, p_amount, today);
  EXCEPTION
    WHEN unique_violation THEN
      RETURN 0;
  END;

  PERFORM public.engagement_allow_stat_write();

  SELECT level INTO old_level FROM public.profiles WHERE user_id = p_user_id FOR UPDATE;
  UPDATE public.profiles
  SET xp_points = GREATEST(0, xp_points + p_amount),
      updated_at = now()
  WHERE user_id = p_user_id
  RETURNING xp_points, public.engagement_level_for_xp(xp_points)
  INTO new_xp, new_level;

  UPDATE public.profiles
  SET level = new_level
  WHERE user_id = p_user_id;

  PERFORM set_config('nexus.allow_stat_write', '0', true);

  IF new_level > COALESCE(old_level, 1) THEN
    INSERT INTO public.notifications (user_id, type, title, message)
    VALUES (
      p_user_id,
      'level_up',
      'Você subiu de nível!',
      'Agora você é nível ' || new_level || '.'
    );
  END IF;

  RETURN p_amount;
END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_award_mission(
  p_user_id uuid,
  p_mission public.weekly_missions,
  p_week_start date
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated integer;
BEGIN
  UPDATE public.user_mission_progress
  SET completed_at = COALESCE(completed_at, now()),
      rewarded_at = now()
  WHERE user_id = p_user_id
    AND mission_id = p_mission.id
    AND week_start = p_week_start
    AND rewarded_at IS NULL
    AND progress >= p_mission.target;

  GET DIAGNOSTICS updated = ROW_COUNT;
  IF updated = 0 THEN
    RETURN;
  END IF;

  IF p_mission.coin_reward > 0 THEN
    PERFORM public.process_coin_transaction(
      p_user_id,
      p_mission.coin_reward,
      'reward',
      'Missão da semana: ' || p_mission.title,
      p_mission.id,
      'weekly_mission'
    );
  END IF;

  IF p_mission.xp_reward > 0 THEN
    PERFORM public.engagement_apply_xp(
      p_user_id,
      p_mission.xp_reward,
      'mission',
      p_mission.id,
      NULL
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_bump_missions(
  p_user_id uuid,
  p_metric text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  week date := public.engagement_week_start();
  mission public.weekly_missions;
  new_progress integer;
BEGIN
  FOR mission IN
    SELECT * FROM public.weekly_missions
    WHERE is_active = true AND metric = p_metric
  LOOP
    INSERT INTO public.user_mission_progress (user_id, mission_id, week_start, progress)
    VALUES (p_user_id, mission.id, week, 1)
    ON CONFLICT (user_id, mission_id, week_start) DO UPDATE
      SET progress = public.user_mission_progress.progress + 1
    RETURNING progress INTO new_progress;

    IF new_progress >= mission.target THEN
      PERFORM public.engagement_award_mission(p_user_id, mission, week);
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_record_participation(
  p_user_id uuid,
  p_kind text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  today date := public.engagement_today();
  yesterday date := today - 1;
  streak_row public.user_streaks;
  next_streak integer;
  coins integer;
  inserted integer;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.user_daily_activity (user_id, activity_date, posted, commented, voted)
  VALUES (
    p_user_id,
    today,
    p_kind = 'post',
    p_kind = 'comment',
    p_kind = 'vote'
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE
    SET posted = public.user_daily_activity.posted OR EXCLUDED.posted,
        commented = public.user_daily_activity.commented OR EXCLUDED.commented,
        voted = public.user_daily_activity.voted OR EXCLUDED.voted;

  INSERT INTO public.user_streaks (user_id, current_streak, longest_streak, last_activity_date)
  VALUES (p_user_id, 0, 0, NULL)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO streak_row FROM public.user_streaks WHERE user_id = p_user_id FOR UPDATE;

  IF streak_row.last_activity_date = today THEN
    RETURN;
  END IF;

  IF streak_row.last_activity_date = yesterday THEN
    next_streak := streak_row.current_streak + 1;
  ELSE
    next_streak := 1;
  END IF;

  coins := public.engagement_streak_coins(next_streak);

  INSERT INTO public.streak_awards (user_id, activity_date, streak_count, coins)
  VALUES (p_user_id, today, next_streak, coins)
  ON CONFLICT (user_id, activity_date) DO NOTHING;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted = 0 THEN
    RETURN;
  END IF;

  UPDATE public.user_streaks
  SET current_streak = next_streak,
      longest_streak = GREATEST(longest_streak, next_streak),
      last_activity_date = today,
      updated_at = now()
  WHERE user_id = p_user_id;

  IF coins > 0 THEN
    PERFORM public.process_coin_transaction(
      p_user_id,
      coins,
      'reward',
      'Sequência diária: ' || next_streak || ' dia(s)',
      NULL,
      'daily_streak'
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.engagement_apply_xp(uuid, integer, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.engagement_award_mission(uuid, public.weekly_missions, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.engagement_bump_missions(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.engagement_record_participation(uuid, text) FROM PUBLIC, anon, authenticated;

-- vote_post_poll calls engagement_record_participation, so recreate grant after helper exists
REVOKE ALL ON FUNCTION public.vote_post_poll(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vote_post_poll(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Triggers: participation, XP, missions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.engagement_on_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.engagement_record_participation(NEW.user_id, 'post');
  PERFORM public.engagement_apply_xp(NEW.user_id, 15, 'post', NEW.id, NEW.user_id);
  PERFORM public.engagement_bump_missions(NEW.user_id, 'posts');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.engagement_record_participation(NEW.user_id, 'comment');
  PERFORM public.engagement_apply_xp(NEW.user_id, 5, 'comment', NEW.id, NEW.user_id);
  PERFORM public.engagement_bump_missions(NEW.user_id, 'comments');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_on_reaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  author uuid;
BEGIN
  IF NEW.post_id IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM public.engagement_record_participation(NEW.user_id, 'vote');
  PERFORM public.engagement_bump_missions(NEW.user_id, 'votes');

  IF NEW.reaction_type IN ('like', 'upvote', 'love', 'celebrate', 'insightful') THEN
    SELECT user_id INTO author FROM public.posts WHERE id = NEW.post_id;
    IF author IS NOT NULL AND author <> NEW.user_id THEN
      PERFORM public.engagement_apply_xp(author, 2, 'vote_received', NEW.post_id, NEW.user_id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.engagement_on_nucleo_join()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role = 'member' THEN
    PERFORM public.engagement_bump_missions(NEW.user_id, 'nucleo_joins');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_engagement_on_post ON public.posts;
CREATE TRIGGER trg_engagement_on_post
AFTER INSERT ON public.posts
FOR EACH ROW
EXECUTE FUNCTION public.engagement_on_post();

DROP TRIGGER IF EXISTS trg_engagement_on_comment ON public.comments;
CREATE TRIGGER trg_engagement_on_comment
AFTER INSERT ON public.comments
FOR EACH ROW
EXECUTE FUNCTION public.engagement_on_comment();

DROP TRIGGER IF EXISTS trg_engagement_on_reaction ON public.reactions;
CREATE TRIGGER trg_engagement_on_reaction
AFTER INSERT ON public.reactions
FOR EACH ROW
EXECUTE FUNCTION public.engagement_on_reaction();

DROP TRIGGER IF EXISTS trg_engagement_on_nucleo_join ON public.nucleo_members;
CREATE TRIGGER trg_engagement_on_nucleo_join
AFTER INSERT ON public.nucleo_members
FOR EACH ROW
EXECUTE FUNCTION public.engagement_on_nucleo_join();

REVOKE ALL ON FUNCTION public.engagement_on_post() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.engagement_on_comment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.engagement_on_reaction() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.engagement_on_nucleo_join() FROM PUBLIC, anon, authenticated;

-- Karma updates run inside reaction triggers, so pg_trigger_depth() > 1
-- already lets those writes through the profile guard.
DROP TRIGGER IF EXISTS trg_engagement_prepare_karma_write ON public.reactions;
DROP TRIGGER IF EXISTS zz_engagement_clear_stat_write ON public.reactions;
DROP TRIGGER IF EXISTS trg_engagement_clear_stat_write ON public.reactions;

-- ---------------------------------------------------------------------------
-- Admin RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_adjust_xp(
  p_user_id uuid,
  p_xp integer,
  p_reason text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := (SELECT auth.uid());
  new_xp integer;
BEGIN
  IF uid IS NULL OR NOT public.has_role(uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Sem permissão.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_xp IS NULL THEN
    RAISE EXCEPTION 'Valor inválido.' USING ERRCODE = '22023';
  END IF;

  PERFORM public.engagement_apply_xp(
    p_user_id,
    p_xp,
    'admin',
    gen_random_uuid(),
    uid
  );

  SELECT xp_points INTO new_xp FROM public.profiles WHERE user_id = p_user_id;

  INSERT INTO public.audit_logs (admin_id, action, target_id, details)
  VALUES (
    uid,
    'adjust_xp',
    p_user_id,
    jsonb_build_object('xp', p_xp, 'reason', p_reason, 'xp_points', new_xp)
  );

  RETURN new_xp;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_adjust_xp(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_xp(uuid, integer, text) TO authenticated;

-- Public OG helper: returns a row only for posts the caller may see.
CREATE OR REPLACE FUNCTION public.get_public_post_preview(p_post_id uuid)
RETURNS TABLE (
  id uuid,
  title text,
  content text,
  media_url text,
  nucleo_id uuid,
  is_private boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.title,
    left(p.content, 280),
    p.media_url,
    p.nucleo_id,
    COALESCE(n.is_private, false)
  FROM public.posts p
  LEFT JOIN public.nucleos n ON n.id = p.nucleo_id
  WHERE p.id = p_post_id
    AND p.is_hidden = false
    AND p.is_premium_only = false
    AND (
      p.nucleo_id IS NULL
      OR (n.id IS NOT NULL AND n.is_private = false)
    );
$$;

REVOKE ALL ON FUNCTION public.get_public_post_preview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_post_preview(uuid) TO anon, authenticated;
GRANT SELECT ON TABLE public.posts TO anon, authenticated;
GRANT SELECT ON TABLE public.nucleos TO anon, authenticated;
