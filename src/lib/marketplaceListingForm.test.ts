import {
  listingImageObjectPath,
  validateListingDraft,
  validateListingImage,
} from "./marketplaceListingForm";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(validateListingImage({ type: "image/jpeg", size: 1024 }) === null, "jpeg is allowed");
assert(validateListingImage({ type: "image/gif", size: 1024 }) !== null, "gif is blocked");
assert(
  validateListingImage({ type: "image/png", size: 6 * 1024 * 1024 }) !== null,
  "files over 5 MB are blocked",
);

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
