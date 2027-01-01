import {
  NEXUS_OG_DESCRIPTION,
  NEXUS_OG_IMAGE,
  NEXUS_OG_TITLE,
  escapeHtml,
  isListingId,
} from "./marketplaceOg";

export function isPostId(value: string | null | undefined) {
  return isListingId(value);
}

export type PostOgInput = {
  title: string;
  description: string;
  image?: string | null;
  url: string;
};

export function genericPostOgHtml(url: string) {
  return renderPostOgHtml({
    title: NEXUS_OG_TITLE,
    description: NEXUS_OG_DESCRIPTION,
    image: NEXUS_OG_IMAGE,
    url,
  });
}

export function postOgHtml(post: PostOgInput) {
  const title = post.title.trim() || "Post na Nexus";
  const description = (post.description || "Veja este post na Comunidade Nexus.").slice(0, 180);
  return renderPostOgHtml({
    title: `${title} · Nexus`,
    description,
    image: post.image || NEXUS_OG_IMAGE,
    url: post.url,
  });
}

function renderPostOgHtml(input: {
  title: string;
  description: string;
  image: string;
  url: string;
}) {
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
    <meta property="og:type" content="article" />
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
