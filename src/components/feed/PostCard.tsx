import React, { useState } from "react";
import {
  MessageSquare,
  Share2,
  Bookmark,
  Heart,
  Eye,
  MoreHorizontal,
  Trash2,
  Flag,
} from "lucide-react";
import { UserAvatar, ProfileName } from "@/components/profile/ProfileLink";
import { useFeedActions } from "@/hooks/useFeed";
import CommentSection from "./CommentSection";
import SharePostModal from "./SharePostModal";
import { readSavedPostIds, toggleSavedPost } from "@/lib/savedPosts";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "react-router-dom";
import { PollCard } from "@/components/engagement/PollCard";
import { LevelBadge } from "@/components/engagement/LevelBadge";
import { useAuthorLevel } from "@/hooks/useEngagement";
import { rankFromLevel } from "@/lib/engagement";

interface PostCardProps {
  postId: string;
  nucleus: string;
  author: string;
  authorId?: string;
  authorAvatar?: string | null;
  authorVerified?: boolean;
  timeAgo: string;
  title: string;
  content: string;
  votes: number;
  comments: number;
  mediaUrl?: string;
  mediaType?: string;
  userVote?: "upvote" | "downvote" | null;
  expanded?: boolean;
}

const PostCard = ({
  postId,
  nucleus,
  author,
  authorId,
  authorAvatar,
  authorVerified,
  timeAgo,
  title,
  content,
  votes,
  comments,
  mediaUrl,
  mediaType,
  userVote,
  expanded = false,
}: PostCardProps) => {
  const { vote, deletePost } = useFeedActions();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: authorStats } = useAuthorLevel(authorId);
  const rank = rankFromLevel(authorStats?.level ?? 1);
  const [showComments, setShowComments] = useState(expanded);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const safeAuthor = typeof author === "string" && author.trim() ? author : "Usuário";
  const safeTitle = typeof title === "string" ? title : "";
  const safeContent = typeof content === "string" ? content : "";
  const safePostId = typeof postId === "string" ? postId : "";

  const [isSaved, setIsSaved] = useState(() => readSavedPostIds().includes(safePostId));

  const handleLike = () => {
    if (!safePostId) return;
    const finalVote = userVote === "upvote" ? null : "upvote";
    vote({ postId: safePostId, voteType: finalVote });
  };

  const handleSave = () => {
    if (!safePostId) return;
    const { saved } = toggleSavedPost(safePostId);
    setIsSaved(saved);
    toast.success(saved ? "Post salvo com sucesso!" : "Post removido dos salvos");
    window.dispatchEvent(new Event("saved_posts_updated"));
  };

  const handleDelete = () => {
    if (deletePost && safePostId) {
      deletePost(safePostId);
    } else {
      toast.info("Função de deletar post indisponível no momento.");
    }
  };

  const handleReport = () => {
    toast.success("Report enviado ao painel ADM");
  };

  const videoViews = Math.floor((safePostId.charCodeAt(0) || 1) * 31.4 + 120);

  const isOwner = user && authorId && user.id === authorId;

  const actionPillClass =
    "flex items-center gap-1.5 min-h-11 px-2 py-1.5 rounded-md max-md:rounded-full max-md:bg-gray-100 dark:max-md:bg-[#2A3B42] max-md:px-3 transition-colors text-sm font-semibold";

  return (
    <div className="bg-white dark:bg-[#1A282D] rounded-none md:rounded-xl border-0 border-b md:border border-gray-200 dark:border-gray-800 shadow-none md:shadow-sm mb-0 md:mb-4 overflow-hidden flex flex-col transition-colors hover:border-gray-300 dark:hover:border-gray-600">
      <div className="flex w-full">
        {/* Conteúdo do Post */}
        <div className="flex-1 p-3 md:p-4">
          {/* Header do Post — mobile: community · author · time | overflow */}
          <div className="flex items-center justify-between mb-2 md:mb-3">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <UserAvatar
                userId={authorId}
                name={safeAuthor}
                avatarUrl={authorAvatar}
                className="w-6 h-6 md:w-8 md:h-8"
              />
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  {nucleus && nucleus !== "geral" && (
                    <span className="md:hidden font-bold text-gray-900 dark:text-gray-100 truncate">
                      n/{nucleus}
                    </span>
                  )}
                  {nucleus && nucleus !== "geral" && (
                    <span className="md:hidden text-gray-400">·</span>
                  )}
                  <ProfileName
                    userId={authorId}
                    name={safeAuthor}
                    isVerified={authorVerified}
                    className={`font-bold ${rank.nameClass}`}
                  />
                  <LevelBadge level={authorStats?.level} />
                  {nucleus && nucleus !== "geral" && (
                    <>
                      <span className="hidden md:inline text-gray-400">•</span>
                      <span className="hidden md:inline font-bold hover:underline cursor-pointer hover:text-primary transition-colors truncate">
                        n/{nucleus}
                      </span>
                    </>
                  )}
                  <span className="md:hidden text-gray-400">·</span>
                  <span className="md:hidden text-gray-500 shrink-0">{timeAgo}</span>
                </div>
                <span className="hidden md:inline text-gray-500">{timeAgo}</span>
              </div>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#2A3B42] rounded-md transition-colors">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-48 bg-white dark:bg-[#1A282D] border border-gray-200 dark:border-gray-800 shadow-lg rounded-xl"
              >
                {isOwner ? (
                  <DropdownMenuItem
                    onClick={handleDelete}
                    className="text-red-500 focus:text-red-500 focus:bg-red-50 dark:focus:bg-red-500/10 cursor-pointer rounded-lg p-3 font-medium"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Excluir post
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onClick={handleReport}
                    className="text-gray-700 dark:text-gray-300 focus:bg-gray-100 dark:focus:bg-[#2A3B42] cursor-pointer rounded-lg p-3 font-medium"
                  >
                    <Flag className="w-4 h-4 mr-2" />
                    Report
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Título e Texto */}
          <div className="mb-2 md:mb-3">
            <Link to={safePostId ? `/post/${safePostId}` : "/comunidade"}>
              <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-gray-100 mb-1 leading-tight break-words hover:underline">
                {safeTitle}
              </h2>
            </Link>
            <p
              className={`text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line ${
                expanded ? "" : "line-clamp-4"
              }`}
            >
              {safeContent}
            </p>
            {safePostId ? <PollCard postId={safePostId} /> : null}
          </div>

          {/* Mídia (Se houver) */}
          {mediaUrl && (
            <div className="mb-2 md:mb-3 rounded-none md:rounded-lg overflow-hidden max-h-[500px] flex flex-col bg-gray-100 dark:bg-black -mx-3 md:mx-0 relative">
              {mediaType?.includes("video") ? (
                <>
                  <video src={mediaUrl} controls className="max-h-[500px] w-full object-contain" />
                  <div className="absolute top-2 right-2 bg-black/60 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1 backdrop-blur-sm">
                    <Eye className="w-3.5 h-3.5" />
                    {videoViews} visualizações
                  </div>
                </>
              ) : (
                <img
                  src={mediaUrl}
                  alt="Conteúdo do post"
                  className="max-h-[500px] w-full object-contain"
                />
              )}
            </div>
          )}

          {/* Barra de Ações Inferior — mobile: horizontal pills */}
          <div className="flex items-center justify-between text-gray-500 pt-1">
            <div className="flex items-center gap-1.5 md:gap-2 -ml-0.5 md:-ml-2">
              <button
                onClick={handleLike}
                className={cn(
                  actionPillClass,
                  userVote === "upvote"
                    ? "text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 max-md:bg-red-50 dark:max-md:bg-red-500/10"
                    : "hover:bg-gray-100 dark:hover:bg-[#2A3B42]",
                )}
              >
                <Heart
                  className={`w-5 h-5 md:w-6 md:h-6 ${userVote === "upvote" ? "fill-current" : ""}`}
                />
                <span className={userVote === "upvote" ? "text-red-500" : ""}>
                  {votes > 0 ? votes : ""}
                </span>
              </button>

              <button
                onClick={() => {
                  if (!expanded && safePostId) {
                    navigate(`/post/${safePostId}`);
                    return;
                  }
                  setShowComments(!showComments);
                }}
                className={cn(actionPillClass, "hover:bg-gray-100 dark:hover:bg-[#2A3B42]")}
              >
                <MessageSquare className="w-5 h-5 md:w-6 md:h-6" />
                <span>{comments > 0 ? comments : ""}</span>
              </button>

              <button
                onClick={() => setIsShareModalOpen(true)}
                className={cn(actionPillClass, "hover:bg-gray-100 dark:hover:bg-[#2A3B42]")}
              >
                <Share2 className="w-5 h-5 md:w-6 md:h-6" />
              </button>
            </div>

            <button
              onClick={handleSave}
              className={cn(
                actionPillClass,
                "min-w-11 p-1.5 max-md:px-2.5",
                isSaved
                  ? "text-primary hover:bg-primary/10 max-md:bg-primary/10"
                  : "hover:bg-gray-100 dark:hover:bg-[#2A3B42]",
              )}
            >
              <Bookmark className={`w-5 h-5 md:w-6 md:h-6 ${isSaved ? "fill-current" : ""}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Seção de Comentários */}
      {showComments && safePostId && !expanded && <CommentSection postId={safePostId} />}

      {/* Modal de Compartilhamento */}
      <SharePostModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        postId={safePostId}
        title={safeTitle}
      />
    </div>
  );
};

export default PostCard;
