import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { weekStartSaoPaulo } from "@/lib/engagement";

export type OnboardingRow = {
  user_id: string;
  status: "pending" | "skipped" | "completed";
  interests: string[];
  completed_at: string | null;
};

export type StreakRow = {
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_activity_date: string | null;
};

export type WeeklyMission = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  metric: string;
  target: number;
  coin_reward: number;
  xp_reward: number;
  is_active: boolean;
  sort_order: number;
};

export type MissionProgress = {
  mission_id: string;
  week_start: string;
  progress: number;
  completed_at: string | null;
  rewarded_at: string | null;
};

export function useOnboarding() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["onboarding", user?.id ?? null],
    enabled: Boolean(user?.id),
    queryFn: async (): Promise<OnboardingRow | null> => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("user_onboarding")
        .select("user_id, status, interests, completed_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return (data as OnboardingRow | null) ?? null;
    },
  });
}

export function useStreak(userId?: string | null) {
  const { user } = useAuth();
  const targetId = userId ?? user?.id ?? null;
  return useQuery({
    queryKey: ["streak", targetId],
    enabled: Boolean(targetId),
    queryFn: async (): Promise<StreakRow | null> => {
      if (!targetId) return null;
      const { data, error } = await supabase
        .from("user_streaks")
        .select("user_id, current_streak, longest_streak, last_activity_date")
        .eq("user_id", targetId)
        .maybeSingle();
      if (error) throw error;
      return (data as StreakRow | null) ?? null;
    },
  });
}

export function useWeeklyMissions() {
  const { user } = useAuth();
  const weekStart = weekStartSaoPaulo();
  return useQuery({
    queryKey: ["weekly-missions", user?.id ?? null, weekStart],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data: missions, error } = await supabase
        .from("weekly_missions")
        .select(
          "id, slug, title, description, metric, target, coin_reward, xp_reward, is_active, sort_order",
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (error) throw error;

      const { data: progress, error: progressError } = await supabase
        .from("user_mission_progress")
        .select("mission_id, week_start, progress, completed_at, rewarded_at")
        .eq("user_id", user!.id)
        .eq("week_start", weekStart);
      if (progressError) throw progressError;

      const progressMap = new Map(
        ((progress || []) as MissionProgress[]).map((row) => [row.mission_id, row]),
      );

      return ((missions || []) as WeeklyMission[]).map((mission) => ({
        ...mission,
        progress: progressMap.get(mission.id)?.progress ?? 0,
        rewarded_at: progressMap.get(mission.id)?.rewarded_at ?? null,
      }));
    },
  });
}

export function useAuthorLevel(userId?: string | null) {
  return useQuery({
    queryKey: ["author-level", userId ?? null],
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async () => {
      if (!userId) return { level: 1, xp_points: 0 };
      const { data, error } = await supabase
        .from("profiles")
        .select("level, xp_points")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return { level: data?.level ?? 1, xp_points: data?.xp_points ?? 0 };
    },
  });
}

export function useInvalidateEngagement() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["streak"] });
    void queryClient.invalidateQueries({ queryKey: ["weekly-missions"] });
    void queryClient.invalidateQueries({ queryKey: ["author-level"] });
    void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
  };
}
