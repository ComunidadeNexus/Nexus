-- Rollback for 20270101010000_feed_votes_privacy_rpc.sql
-- Restores the previous vote trigger, likes counter, RPC probes, and RLS text.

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
BEGIN
  SELECT user_id INTO post_author_id FROM public.posts WHERE id = COALESCE(NEW.post_id, OLD.post_id);

  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    IF OLD.reaction_type = 'like' THEN
      old_vote_value := 1;
    ELSIF OLD.reaction_type = 'love' THEN
      old_vote_value := -1;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    IF NEW.reaction_type = 'like' THEN
      new_vote_value := 1;
    ELSIF NEW.reaction_type = 'love' THEN
      new_vote_value := -1;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET
      upvotes = CASE WHEN OLD.reaction_type = 'like' THEN GREATEST(upvotes - 1, 0) ELSE upvotes END,
      downvotes = CASE WHEN OLD.reaction_type = 'love' THEN GREATEST(downvotes - 1, 0) ELSE downvotes END,
      score = score - old_vote_value,
      likes_count = CASE WHEN OLD.reaction_type = 'like' THEN GREATEST(likes_count - 1, 0) ELSE likes_count END
    WHERE id = OLD.post_id;

    IF post_author_id IS NOT NULL THEN
      UPDATE public.profiles SET karma = karma - old_vote_value WHERE user_id = post_author_id;
    END IF;

    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET
      upvotes = CASE WHEN NEW.reaction_type = 'like' THEN upvotes + 1 ELSE upvotes END,
      downvotes = CASE WHEN NEW.reaction_type = 'love' THEN downvotes + 1 ELSE downvotes END,
      score = score + new_vote_value,
      likes_count = CASE WHEN NEW.reaction_type = 'like' THEN likes_count + 1 ELSE likes_count END
    WHERE id = NEW.post_id;

    IF post_author_id IS NOT NULL THEN
      UPDATE public.profiles SET karma = karma + new_vote_value WHERE user_id = post_author_id;
    END IF;

    RETURN NEW;
  ELSE
    UPDATE public.posts SET
      upvotes = upvotes - CASE WHEN OLD.reaction_type = 'like' THEN 1 ELSE 0 END + CASE WHEN NEW.reaction_type = 'like' THEN 1 ELSE 0 END,
      downvotes = downvotes - CASE WHEN OLD.reaction_type = 'love' THEN 1 ELSE 0 END + CASE WHEN NEW.reaction_type = 'love' THEN 1 ELSE 0 END,
      score = score - old_vote_value + new_vote_value,
      likes_count = likes_count - CASE WHEN OLD.reaction_type = 'like' THEN 1 ELSE 0 END + CASE WHEN NEW.reaction_type = 'like' THEN 1 ELSE 0 END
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
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.has_premium_access(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.subscriptions
    WHERE user_id = _user_id
      AND status = 'active'
      AND current_period_end > now()
  ) OR public.has_role(_user_id, 'premium') OR public.has_role(_user_id, 'admin')
$$;

CREATE OR REPLACE FUNCTION public.is_nucleo_member(_user_id uuid, _nucleo_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.nucleo_members
    WHERE user_id = _user_id AND nucleo_id = _nucleo_id
  )
$$;

CREATE OR REPLACE FUNCTION public.is_nucleo_moderator(_user_id uuid, _nucleo_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.nucleo_members
    WHERE user_id = _user_id
      AND nucleo_id = _nucleo_id
      AND role IN ('owner', 'moderator')
  )
$$;

DROP POLICY IF EXISTS "Public posts are viewable by everyone" ON public.posts;
CREATE POLICY "Public posts are viewable by everyone"
ON public.posts
FOR SELECT
USING (
  (is_hidden = false) AND ((is_premium_only = false) OR has_premium_access(auth.uid()))
);

DROP POLICY IF EXISTS "Comments are viewable by everyone" ON public.comments;
CREATE POLICY "Comments are viewable by everyone"
ON public.comments
FOR SELECT
USING (is_hidden = false);
