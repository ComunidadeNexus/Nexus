import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { pollIsClosed } from "@/lib/engagement";
import { toast } from "sonner";

export type PollOption = {
  id: string;
  post_id: string;
  label: string;
  position: number;
  votes_count: number;
};

export type PostPoll = {
  post_id: string;
  ends_at: string | null;
  options: PollOption[];
  userOptionId: string | null;
};

export function usePostPoll(postId: string | null | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["post-poll", postId ?? null, user?.id ?? null],
    enabled: Boolean(postId),
    queryFn: async (): Promise<PostPoll | null> => {
      if (!postId) return null;
      const { data: poll, error } = await supabase
        .from("post_polls")
        .select("post_id, ends_at")
        .eq("post_id", postId)
        .maybeSingle();
      if (error) throw error;
      if (!poll) return null;

      const { data: options, error: optionsError } = await supabase
        .from("post_poll_options")
        .select("id, post_id, label, position, votes_count")
        .eq("post_id", postId)
        .order("position", { ascending: true });
      if (optionsError) throw optionsError;

      let userOptionId: string | null = null;
      if (user) {
        const { data: vote } = await supabase
          .from("post_poll_votes")
          .select("option_id")
          .eq("post_id", postId)
          .eq("user_id", user.id)
          .maybeSingle();
        userOptionId = vote?.option_id ?? null;
      }

      return {
        post_id: poll.post_id,
        ends_at: poll.ends_at,
        options: (options || []) as PollOption[],
        userOptionId,
      };
    },
  });
}

export function useVotePoll(postId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (optionId: string) => {
      const { error } = await supabase.rpc("vote_post_poll", {
        p_post_id: postId,
        p_option_id: optionId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["post-poll", postId] });
      void queryClient.invalidateQueries({ queryKey: ["streak"] });
      void queryClient.invalidateQueries({ queryKey: ["weekly-missions"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Não foi possível votar.");
    },
  });
}

export function pollClosed(poll: PostPoll | null | undefined) {
  return pollIsClosed(poll?.ends_at);
}
