-- Align vote counters with the like/curious reactions the app writes,
-- hide posts from private nucleos at the RLS layer, and stop anonymous
-- probing of another user's premium or nucleo membership.

CREATE OR REPLACE FUNCTION public.handle_vote_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  post_author_id uuid;
  old_vote_value integer := 0;
  new_vote_value integer := 0;
  old_is_up boolean := false;
  old_is_down boolean := false;
  new_is_up boolean := false;
  new_is_down boolean := false;
BEGIN
  SELECT user_id INTO post_author_id FROM public.posts WHERE id = COALESCE(NEW.post_id, OLD.post_id);

  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    old_is_up := OLD.reaction_type IN ('like', 'upvote');
    old_is_down := OLD.reaction_type IN ('love', 'curious', 'downvote');
    IF old_is_up THEN
      old_vote_value := 1;
    ELSIF old_is_down THEN
      old_vote_value := -1;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    new_is_up := NEW.reaction_type IN ('like', 'upvote');
    new_is_down := NEW.reaction_type IN ('love', 'curious', 'downvote');
    IF new_is_up THEN
      new_vote_value := 1;
    ELSIF new_is_down THEN
      new_vote_value := -1;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET
      upvotes = CASE WHEN old_is_up THEN GREATEST(upvotes - 1, 0) ELSE upvotes END,
      downvotes = CASE WHEN old_is_down THEN GREATEST(downvotes - 1, 0) ELSE downvotes END,
      score = score - old_vote_value,
      likes_count = CASE WHEN old_is_up THEN GREATEST(likes_count - 1, 0) ELSE likes_count END
    WHERE id = OLD.post_id;

    IF post_author_id IS NOT NULL THEN
      UPDATE public.profiles SET karma = karma - old_vote_value WHERE user_id = post_author_id;
    END IF;

    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET
      upvotes = CASE WHEN new_is_up THEN upvotes + 1 ELSE upvotes END,
      downvotes = CASE WHEN new_is_down THEN downvotes + 1 ELSE downvotes END,
      score = score + new_vote_value,
      likes_count = CASE WHEN new_is_up THEN likes_count + 1 ELSE likes_count END
    WHERE id = NEW.post_id;

    IF post_author_id IS NOT NULL THEN
      UPDATE public.profiles SET karma = karma + new_vote_value WHERE user_id = post_author_id;
    END IF;

    RETURN NEW;
  ELSE
    UPDATE public.posts SET
      upvotes = GREATEST(0, upvotes - CASE WHEN old_is_up THEN 1 ELSE 0 END + CASE WHEN new_is_up THEN 1 ELSE 0 END),
      downvotes = GREATEST(0, downvotes - CASE WHEN old_is_down THEN 1 ELSE 0 END + CASE WHEN new_is_down THEN 1 ELSE 0 END),
      score = score - old_vote_value + new_vote_value,
      likes_count = GREATEST(0, likes_count - CASE WHEN old_is_up THEN 1 ELSE 0 END + CASE WHEN new_is_up THEN 1 ELSE 0 END)
    WHERE id = NEW.post_id;

    IF post_author_id IS NOT NULL THEN
      UPDATE public.profiles SET karma = karma - old_vote_value + new_vote_value WHERE user_id = post_author_id;
    END IF;

    RETURN NEW;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_post_likes_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Vote totals already live in handle_vote_change. Keep this trigger as a no-op
  -- so a curious/downvote no longer inflates likes_count.
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

UPDATE public.posts p SET
  upvotes = COALESCE((
    SELECT count(*) FROM public.reactions r
    WHERE r.post_id = p.id AND r.reaction_type IN ('like', 'upvote')
  ), 0),
  downvotes = COALESCE((
    SELECT count(*) FROM public.reactions r
    WHERE r.post_id = p.id AND r.reaction_type IN ('love', 'curious', 'downvote')
  ), 0),
  likes_count = COALESCE((
    SELECT count(*) FROM public.reactions r
    WHERE r.post_id = p.id AND r.reaction_type IN ('like', 'upvote')
  ), 0),
  score = COALESCE((
    SELECT count(*) FROM public.reactions r
    WHERE r.post_id = p.id AND r.reaction_type IN ('like', 'upvote')
  ), 0) - COALESCE((
    SELECT count(*) FROM public.reactions r
    WHERE r.post_id = p.id AND r.reaction_type IN ('love', 'curious', 'downvote')
  ), 0);

CREATE OR REPLACE FUNCTION public.has_premium_access(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _user_id IS NULL THEN false
    WHEN (SELECT auth.uid()) IS DISTINCT FROM _user_id
         AND NOT COALESCE(public.has_role((SELECT auth.uid()), 'admin'::public.app_role), false)
      THEN false
    ELSE (
      EXISTS (
        SELECT 1
        FROM public.subscriptions
        WHERE user_id = _user_id
          AND status = 'active'
          AND current_period_end > now()
      )
      OR public.has_role(_user_id, 'premium'::public.app_role)
      OR public.has_role(_user_id, 'admin'::public.app_role)
    )
  END
$$;

CREATE OR REPLACE FUNCTION public.is_nucleo_member(_user_id uuid, _nucleo_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _user_id IS NULL OR _nucleo_id IS NULL THEN false
    WHEN (SELECT auth.uid()) IS DISTINCT FROM _user_id
         AND NOT COALESCE(public.has_role((SELECT auth.uid()), 'admin'::public.app_role), false)
      THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.nucleo_members
      WHERE user_id = _user_id AND nucleo_id = _nucleo_id
    )
  END
$$;

CREATE OR REPLACE FUNCTION public.is_nucleo_moderator(_user_id uuid, _nucleo_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _user_id IS NULL OR _nucleo_id IS NULL THEN false
    WHEN (SELECT auth.uid()) IS DISTINCT FROM _user_id
         AND NOT COALESCE(public.has_role((SELECT auth.uid()), 'admin'::public.app_role), false)
      THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.nucleo_members
      WHERE user_id = _user_id
        AND nucleo_id = _nucleo_id
        AND role IN ('owner', 'moderator')
    )
  END
$$;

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
