export const LISTING_IMAGE_LIMIT = 5;
export const LISTING_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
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
  if (file.size > LISTING_IMAGE_MAX_BYTES) {
    return "Cada foto deve ter no máximo 5 MB.";
  }
  return null;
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

export function listingImageObjectPath(userId: string, fileName: string) {
  const ext = fileName.split(".").pop()?.toLowerCase() || "jpg";
  const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
  return `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${safeExt}`;
}
