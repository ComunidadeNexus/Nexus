export const LISTING_IMAGE_LIMIT = 5;
export const LISTING_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const LISTING_IMAGE_SOURCE_MAX_BYTES = 20 * 1024 * 1024;
export const LISTING_IMAGE_MAX_EDGE = 1600;
export const LISTING_THUMB_MAX_EDGE = 480;
export const LISTING_IMAGE_QUALITY = 0.8;
export const LISTING_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type ListingDraft = {
  title: string;
  description: string;
  price: number;
  category: string;
  images: string[];
};

export function validateListingImage(file: { type: string; size: number }): string | null {
  if (!LISTING_IMAGE_TYPES.includes(file.type as (typeof LISTING_IMAGE_TYPES)[number])) {
    return "Envie fotos em JPG, PNG ou WebP.";
  }
  if (file.size > LISTING_IMAGE_SOURCE_MAX_BYTES) {
    return "Cada foto original deve ter no máximo 20 MB.";
  }
  return null;
}

export function validateCompressedListingImage(file: { size: number }): string | null {
  if (file.size > LISTING_IMAGE_MAX_BYTES) {
    return "Cada foto deve ter no máximo 5 MB depois da compressão.";
  }
  return null;
}

export function listingThumbUrl(url: string) {
  if (!url || url.includes("_thumb.")) return url;
  return url.replace(/(\.[a-zA-Z0-9]+)(\?.*)?$/, "_thumb$1$2");
}

export function fitWithinMaxEdge(width: number, height: number, maxEdge: number) {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function validateListingDraft(draft: ListingDraft): string | null {
  const title = draft.title.trim();
  const description = draft.description.trim();
  if (title.length < 5) return "Título deve ter pelo menos 5 caracteres.";
  if (title.length > 100) return "Título deve ter no máximo 100 caracteres.";
  if (description.length < 20) return "Descrição deve ter pelo menos 20 caracteres.";
  if (description.length > 2000) return "Descrição deve ter no máximo 2000 caracteres.";
  if (!Number.isFinite(draft.price) || draft.price < 0) return "Preço deve ser positivo.";
  if (!draft.category.trim()) return "Selecione uma categoria.";
  if (draft.images.length < 1) return "Adicione pelo menos uma imagem.";
  if (draft.images.length > LISTING_IMAGE_LIMIT) return "Máximo de 5 imagens permitido.";
  return null;
}

export function listingImageObjectPath(userId: string, fileName: string, thumb = false) {
  const ext = fileName.split(".").pop()?.toLowerCase() || "jpg";
  const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
  const suffix = thumb ? "_thumb" : "";
  return `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}${suffix}.${safeExt}`;
}

export function listingImagePairPaths(userId: string, ext: "webp" | "jpg" = "webp") {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  return {
    full: `${userId}/${id}.${ext}`,
    thumb: `${userId}/${id}_thumb.${ext}`,
  };
}
