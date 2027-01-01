import {
  fitWithinMaxEdge,
  listingImageObjectPath,
  listingThumbUrl,
  validateCompressedListingImage,
  validateListingDraft,
  validateListingImage,
} from "./marketplaceListingForm";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(validateListingImage({ type: "image/jpeg", size: 1024 }) === null, "jpeg is allowed");
assert(validateListingImage({ type: "image/gif", size: 1024 }) !== null, "gif is blocked");
assert(
  validateListingImage({ type: "image/png", size: 6 * 1024 * 1024 }) === null,
  "original photos up to 20 MB can be compressed before upload",
);
assert(
  validateListingImage({ type: "image/png", size: 21 * 1024 * 1024 }) !== null,
  "original photos over 20 MB are blocked",
);
assert(
  validateCompressedListingImage({ size: 6 * 1024 * 1024 }) !== null,
  "compressed files over 5 MB are blocked",
);
assert(
  listingThumbUrl("https://cdn.example/user/foto.webp") ===
    "https://cdn.example/user/foto_thumb.webp",
  "card photos use the generated thumbnail",
);
assert(fitWithinMaxEdge(3200, 1600, 1600).width === 1600, "wide photos shrink to 1600px");

assert(
  validateListingDraft({
    title: "Conta Steam rara",
    description: "Conta com biblioteca completa e email original incluso.",
    price: 120,
    category: "jogos",
    images: ["https://example.com/a.jpg"],
  }) === null,
  "complete draft is valid",
);
assert(
  validateListingDraft({
    title: "Oi",
    description: "Conta com biblioteca completa e email original incluso.",
    price: 120,
    category: "jogos",
    images: ["https://example.com/a.jpg"],
  }) !== null,
  "short title is rejected",
);
assert(
  validateListingDraft({
    title: "Conta Steam rara",
    description: "Conta com biblioteca completa e email original incluso.",
    price: 120,
    category: "jogos",
    images: [],
  }) !== null,
  "listing needs at least one photo",
);
assert(
  listingImageObjectPath("user-1", "foto.PNG").startsWith("user-1/"),
  "uploads stay inside the owner folder",
);

console.log("marketplace listing form tests passed");
