import { supabase } from "@/integrations/supabase/client";

export interface PostAuthorProfile {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar_url: string | null;
  is_verified: boolean | null;
}

export async function loadPostAuthors(
  userIds: Array<string | null | undefined>,
): Promise<Record<string, PostAuthorProfile>> {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return {};

  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, name, username, avatar_url, is_verified")
    .in("user_id", ids);

  if (error) {
    console.error("Error fetching post authors:", error);
    return {};
  }

  const map: Record<string, PostAuthorProfile> = {};
  for (const profile of data || []) {
    map[profile.user_id] = profile;
  }
  return map;
}
