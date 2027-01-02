import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import PostCard from "@/components/feed/PostCard";
import { Loader2, Hash } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { loadPostAuthors, type PostAuthorProfile } from "@/lib/loadPostAuthors";
import { displayPostTitle, mapReactionToVote } from "@/lib/feedPosts";

interface Post {
  id: string;
  title: string | null;
  content: string;
  media_url: string | null;
  media_type: string | null;
  created_at: string;
  comments_count: number;
  user_id: string;
  upvotes: number;
  downvotes: number;
}

const HASHTAG_PAGE_SIZE = 50;

const HashtagExplore = () => {
  const { tag } = useParams<{ tag: string }>();
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [profiles, setProfiles] = useState<Record<string, PostAuthorProfile>>({});
  const [userVotes, setUserVotes] = useState<Record<string, "upvote" | "downvote">>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPosts = async () => {
      if (!tag) return;

      setIsLoading(true);
      setError(null);
      try {
        const { data: postsData, error: postsError } = await supabase
          .from("posts")
          .select(
            "id, title, content, media_url, media_type, created_at, comments_count, user_id, upvotes, downvotes",
          )
          .ilike("content", `%#${tag}%`)
          .eq("is_hidden", false)
          .order("created_at", { ascending: false })
          .limit(HASHTAG_PAGE_SIZE);

        if (postsError) throw postsError;
        setPosts(postsData || []);

        const authors = await loadPostAuthors((postsData || []).map((p) => p.user_id));
        setProfiles(authors);

        if (user?.id && postsData && postsData.length > 0) {
          const { data: votesData } = await supabase
            .from("reactions")
            .select("post_id, reaction_type")
            .eq("user_id", user.id)
            .in("reaction_type", ["like", "curious"])
            .in(
              "post_id",
              postsData.map((p) => p.id),
            );

          const votesMap: Record<string, "upvote" | "downvote"> = {};
          votesData?.forEach((row) => {
            const vote = mapReactionToVote(row.reaction_type);
            if (row.post_id && vote) votesMap[row.post_id] = vote;
          });
          setUserVotes(votesMap);
        } else {
          setUserVotes({});
        }
      } catch (err) {
        console.error("Error fetching hashtag posts:", err);
        setError("Não foi possível carregar os posts desta hashtag.");
        setPosts([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPosts();
  }, [tag, user?.id]);

  return (
    <div className="w-full min-w-0 pb-4">
      <div className="flex items-center gap-3 mb-6 px-1">
        <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
          <Hash className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">#{tag}</h1>
          <p className="text-sm text-muted-foreground">
            {posts.length} post{posts.length !== 1 ? "s" : ""} encontrado
            {posts.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 p-8 text-center">
          <p className="text-red-500 mb-2">{error}</p>
          <p className="text-sm text-muted-foreground">Tente de novo em instantes.</p>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white dark:bg-[#1A282D] rounded-xl border border-gray-200 dark:border-gray-800 p-12 text-center">
          <Hash className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h3 className="text-lg font-medium mb-2">Nenhum post encontrado</h3>
          <p className="text-muted-foreground">Não há posts com a hashtag #{tag} ainda.</p>
        </div>
      ) : (
        <div className="space-y-0 md:space-y-4">
          {posts.map((post) => {
            const author = profiles[post.user_id];
            return (
              <PostCard
                key={post.id}
                postId={post.id}
                nucleus={"geral"}
                author={author?.name || author?.username || "Usuário"}
                authorId={post.user_id}
                authorAvatar={author?.avatar_url}
                authorVerified={author?.is_verified ?? undefined}
                timeAgo={new Date(post.created_at).toLocaleDateString()}
                title={displayPostTitle(post)}
                content={post.content || ""}
                votes={(post.upvotes || 0) - (post.downvotes || 0)}
                comments={post.comments_count || 0}
                mediaUrl={post.media_url || undefined}
                mediaType={post.media_type || undefined}
                userVote={userVotes[post.id] ?? null}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export default HashtagExplore;
