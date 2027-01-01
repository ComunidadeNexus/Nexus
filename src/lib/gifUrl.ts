const ALLOWED_GIF_HOSTS = new Set([
  "media.giphy.com",
  "i.giphy.com",
  "media0.giphy.com",
  "media1.giphy.com",
  "media2.giphy.com",
  "media3.giphy.com",
  "media4.giphy.com",
  "giphy.com",
  "media.tenor.com",
  "c.tenor.com",
  "tenor.com",
]);

/** Only allow https GIF URLs from the catalogs the app already uses. */
export function isSafeGifUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return false;
    return ALLOWED_GIF_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}
