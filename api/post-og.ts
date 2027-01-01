import { genericPostOgHtml, isPostId, postOgHtml } from "../src/lib/postOg.js";

type PreviewRow = {
  id: string;
  title: string | null;
  content: string;
  media_url: string | null;
  nucleo_id: string | null;
  is_private: boolean;
};

function env(name: string, fallback = "") {
  return process.env[name] || fallback;
}

async function fetchPublicPost(postId: string): Promise<PreviewRow | null> {
  const url = env("VITE_SUPABASE_URL") || env("SUPABASE_URL");
  const key =
    env("VITE_SUPABASE_PUBLISHABLE_KEY") ||
    env("SUPABASE_ANON_KEY") ||
    env("VITE_SUPABASE_ANON_KEY");
  if (!url || !key) return null;

  const endpoint = `${url.replace(/\/$/, "")}/rest/v1/rpc/get_public_post_preview`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_post_id: postId }),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as PreviewRow[];
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || row.is_private) return null;
  return row;
}

export default async function handler(
  req: {
    query?: Record<string, string | string[] | undefined>;
    headers?: { host?: string; "x-forwarded-proto"?: string };
  },
  res: {
    status: (code: number) => {
      setHeader: (key: string, value: string) => void;
      send: (body: string) => void;
    };
    setHeader: (key: string, value: string) => void;
    send: (body: string) => void;
  },
) {
  const rawId = req.query?.postId;
  const postId = Array.isArray(rawId) ? rawId[0] : rawId;
  const host = req.headers?.host || "localhost";
  const proto = req.headers?.["x-forwarded-proto"] || "https";
  const pageUrl = `${proto}://${host}/post/${postId || ""}`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60");

  if (!isPostId(postId)) {
    res.status(200).send(genericPostOgHtml(pageUrl));
    return;
  }

  try {
    const post = await fetchPublicPost(postId);
    if (!post) {
      res.status(200).send(genericPostOgHtml(pageUrl));
      return;
    }
    res.status(200).send(
      postOgHtml({
        title: post.title || "Post na Nexus",
        description: post.content || "",
        image: post.media_url,
        url: pageUrl,
      }),
    );
  } catch {
    res.status(200).send(genericPostOgHtml(pageUrl));
  }
}
