import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import PostCard from "@/components/feed/PostCard";
import CommentSection from "@/components/feed/CommentSection";
import { displayPostAuthor, displayPostTitle, mapFeedPost } from "@/lib/feedPosts";
import { Button } from "@/components/ui/button";
import { isUuid } from "@/lib/engagement";

const PostDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [post, setPost] = useState<ReturnType<typeof mapFeedPost>>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!isUuid(id)) {
        setError("Post não encontrado.");
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data, error: postError } = await supabase
        .from("posts")
        .select(
          "id, user_id, nucleo_id, category_id, title, content, media_url, media_type, upvotes, downvotes, comments_count, created_at, is_hidden, is_premium_only",
        )
        .eq("id", id)
        .maybeSingle();

      if (cancelled) return;
      if (postError || !data || data.is_hidden) {
        setError("Post não encontrado.");
        setPost(null);
        setLoading(false);
        return;
      }

      if (data.is_premium_only) {
        if (!user?.id) {
          setError("Este post é exclusivo para membros premium.");
          setPost(null);
          setLoading(false);
          return;
        }
        const { data: premium } = await supabase.rpc("has_premium_access", {
          _user_id: user.id,
        });
        if (!premium) {
          setError("Este post é exclusivo para membros premium.");
          setPost(null);
          setLoading(false);
          return;
        }
      }

      if (data.nucleo_id) {
        const { data: nucleo } = await supabase
          .from("nucleos")
          .select("id, slug, name, is_private")
          .eq("id", data.nucleo_id)
          .maybeSingle();
        if (!nucleo) {
          setError("Este post não está disponível.");
          setPost(null);
          setLoading(false);
          return;
        }
        if (nucleo.is_private) {
          const { data: membership } = await supabase
            .from("nucleo_members")
            .select("id")
            .eq("nucleo_id", nucleo.id)
            .eq("user_id", user?.id ?? "")
            .maybeSingle();
          if (!membership) {
            setError("Este post pertence a um núcleo privado.");
            setPost(null);
            setLoading(false);
            return;
          }
        }
      }

      const [{ data: profile }, { data: nucleo }, { data: vote }] = await Promise.all([
        supabase
          .from("profiles")
          .select("user_id, name, username, avatar_url, is_verified")
          .eq("user_id", data.user_id)
          .maybeSingle(),
        data.nucleo_id
          ? supabase.from("nucleos").select("id, slug, name").eq("id", data.nucleo_id).maybeSingle()
          : Promise.resolve({ data: null }),
        user
          ? supabase
              .from("reactions")
              .select("reaction_type")
              .eq("post_id", data.id)
              .eq("user_id", user.id)
              .in("reaction_type", ["like", "curious"])
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const mapped = mapFeedPost(data, {
        profiles: profile
          ? {
              [profile.user_id]: {
                name: profile.name,
                username: profile.username,
                avatar_url: profile.avatar_url,
                is_verified: profile.is_verified,
              },
            }
          : {},
        nucleos: nucleo ? { [nucleo.id]: { slug: nucleo.slug, name: nucleo.name } } : {},
        votes:
          vote?.reaction_type === "like"
            ? { [data.id]: "upvote" }
            : vote?.reaction_type === "curious"
              ? { [data.id]: "downvote" }
              : {},
      });

      setPost(mapped);
      setError(mapped ? null : "Post não encontrado.");
      setLoading(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [id, user]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="px-4 py-12 text-center space-y-4">
        <h1 className="text-xl font-bold">{error || "Post não encontrado."}</h1>
        <Button onClick={() => navigate("/comunidade")}>Voltar para a comunidade</Button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[720px] mx-auto">
      <div className="px-3 md:px-0 py-3">
        <Link
          to="/comunidade"
          className="inline-flex items-center gap-2 min-h-11 text-sm font-semibold text-gray-600 dark:text-gray-300"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Link>
      </div>
      <PostCard
        postId={post.id}
        nucleus={post.nucleo?.slug || "geral"}
        author={displayPostAuthor(post)}
        authorId={post.user_id}
        authorAvatar={post.author?.avatar_url}
        authorVerified={post.author?.is_verified}
        timeAgo={new Date(post.created_at).toLocaleDateString()}
        title={displayPostTitle(post)}
        content={typeof post.content === "string" ? post.content : ""}
        votes={(post.upvotes_count ?? 0) - (post.downvotes_count ?? 0)}
        comments={post.comments_count ?? 0}
        mediaUrl={post.media_url || undefined}
        mediaType={post.media_type || undefined}
        userVote={post.user_vote}
        expanded
      />
      <CommentSection postId={post.id} />
    </div>
  );
};

export default PostDetail;
