import {
  escapeHtml,
  genericOgHtml,
  isLinkPreviewCrawler,
  isListingId,
  listingOgHtml,
} from "./marketplaceOg";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(isLinkPreviewCrawler("WhatsApp/2.0"), "WhatsApp crawler is detected");
assert(isLinkPreviewCrawler("facebookexternalhit/1.1"), "Instagram/Facebook crawler is detected");
assert(!isLinkPreviewCrawler("Mozilla/5.0 Chrome/120"), "normal browsers keep the SPA");
assert(isListingId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"), "uuid listing ids are accepted");
assert(!isListingId("novo"), "reserved marketplace paths are ignored");
assert(escapeHtml(`<script>"x"</script>`).includes("&lt;script&gt;"), "html is escaped");
assert(
  genericOgHtml("https://nexus.example/marketplace/x").includes("Nexus | A Maior Comunidade Tech"),
  "closed board uses generic preview",
);
assert(
  listingOgHtml({
    title: "Headset",
    description: "Pouco uso",
    price: 80,
    image: "https://example.com/a.webp",
    url: "https://nexus.example/marketplace/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  }).includes("R$"),
  "public listing preview includes the price",
);

console.log("marketplace og tests passed");
