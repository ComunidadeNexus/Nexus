import { genericOgHtml, isListingId, listingOgHtml } from "../src/lib/marketplaceOg.js";

type ListingRow = {
  title: string;
  description: string;
  price: number;
  images: unknown;
  status: string;
};

function env(name: string, fallback = "") {
  return process.env[name] || fallback;
}

async function fetchPublicListing(listingId: string): Promise<ListingRow | null> {
  const url = env("VITE_SUPABASE_URL") || env("SUPABASE_URL");
  const key =
    env("VITE_SUPABASE_PUBLISHABLE_KEY") ||
    env("SUPABASE_ANON_KEY") ||
    env("VITE_SUPABASE_ANON_KEY");
  if (!url || !key) return null;

  const endpoint = `${url.replace(/\/$/, "")}/rest/v1/marketplace_listings?id=eq.${encodeURIComponent(listingId)}&select=title,description,price,images,status`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as ListingRow[];
  return rows[0] || null;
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
  const rawId = req.query?.listingId;
  const listingId = Array.isArray(rawId) ? rawId[0] : rawId;
  const host = req.headers?.host || "localhost";
  const proto = req.headers?.["x-forwarded-proto"] || "https";
  const pageUrl = `${proto}://${host}/marketplace/${listingId || ""}`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60");

  if (!isListingId(listingId)) {
    res.status(200).send(genericOgHtml(pageUrl));
    return;
  }

  try {
    const listing = await fetchPublicListing(listingId);
    if (!listing || listing.status !== "active") {
      res.status(200).send(genericOgHtml(pageUrl));
      return;
    }
    const images = Array.isArray(listing.images) ? listing.images.map((item) => String(item)) : [];
    res.status(200).send(
      listingOgHtml({
        title: listing.title,
        description: listing.description,
        price: Number(listing.price) || 0,
        image: images[0] || null,
        url: pageUrl,
      }),
    );
  } catch {
    res.status(200).send(genericOgHtml(pageUrl));
  }
}
