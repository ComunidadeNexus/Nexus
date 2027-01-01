export const NEXUS_OG_TITLE = "Nexus | A Maior Comunidade Tech";
export const NEXUS_OG_DESCRIPTION =
  "Bem-vindo ao seu lar digital. A rede social gamificada onde tudo se conecta.";
export const NEXUS_OG_IMAGE =
  "https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=1200&auto=format&fit=crop";

const CRAWLER_PATTERN =
  /facebookexternalhit|Facebot|WhatsApp|Twitterbot|Slackbot|TelegramBot|LinkedInBot|Discordbot|SkypeUriPreview|Googlebot|bingbot|Applebot|Iframely|Embedly|Pinterest|vkShare|redditbot/i;

export function isLinkPreviewCrawler(userAgent: string | null | undefined) {
  return Boolean(userAgent && CRAWLER_PATTERN.test(userAgent));
}

export function isListingId(value: string | null | undefined) {
  return Boolean(
    value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
  );
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatOgPrice(price: number) {
  if (price <= 0) return "Grátis";
  return price.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: price % 1 === 0 ? 0 : 2,
  });
}

export type ListingOgInput = {
  title: string;
  description: string;
  price: number;
  image?: string | null;
  url: string;
};

export function genericOgHtml(url: string) {
  return renderOgHtml({
    title: NEXUS_OG_TITLE,
    description: NEXUS_OG_DESCRIPTION,
    image: NEXUS_OG_IMAGE,
    url,
  });
}

export function listingOgHtml(listing: ListingOgInput) {
  const price = formatOgPrice(listing.price);
  const description = `${price} · ${listing.description}`.slice(0, 180);
  return renderOgHtml({
    title: `${listing.title} · ${price}`,
    description,
    image: listing.image || NEXUS_OG_IMAGE,
    url: listing.url,
  });
}

function renderOgHtml(input: { title: string; description: string; image: string; url: string }) {
  const title = escapeHtml(input.title);
  const description = escapeHtml(input.description);
  const image = escapeHtml(input.image);
  const url = escapeHtml(input.url);
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
  </head>
  <body>
    <p>${title}</p>
  </body>
</html>`;
}
