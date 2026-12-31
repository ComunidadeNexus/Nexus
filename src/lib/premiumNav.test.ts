import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const sidebar = readFileSync(resolve("src/components/feed/LeftSidebar.tsx"), "utf8");
const header = readFileSync(resolve("src/components/feed/FeedHeader.tsx"), "utf8");
const premiumPage = readFileSync(resolve("src/pages/PremiumArea.tsx"), "utf8");
const marketplacePage = readFileSync(resolve("src/pages/Marketplace.tsx"), "utf8");
const appLayout = readFileSync(resolve("src/components/layout/AppLayout.tsx"), "utf8");
const adminMarketplace = readFileSync(resolve("src/components/admin/AdminMarketplace.tsx"), "utf8");
const adminSidebar = readFileSync(resolve("src/components/admin/AdminSidebar.tsx"), "utf8");
const app = readFileSync(resolve("src/App.tsx"), "utf8");
const accessHook = readFileSync(resolve("src/hooks/useMarketplaceAccess.tsx"), "utf8");

assert(sidebar.includes("Área Premium"), "feed sidebar still lists Área Premium");
assert(
  sidebar.includes("ComingSoonRow") && sidebar.includes('label="Área Premium"'),
  "feed sidebar must mark Área Premium as Em breve",
);
assert(!sidebar.includes('to="/premium"'), "coming-soon Premium must not be a live sidebar link");
assert(
  sidebar.includes("ComingSoonRow") && sidebar.includes('label="Marketplace"'),
  "closed marketplace still marks Marketplace as Em breve",
);
assert(
  sidebar.includes("canAccessMarketplace") && sidebar.includes('to="/marketplace"'),
  "sidebar opens marketplace when the public flag or admin preview allows it",
);
assert(
  sidebar.includes("ComingSoonRow") && sidebar.includes('label="Produtos"'),
  "feed sidebar must mark Produtos as Em breve",
);
assert(!sidebar.includes('to="/produtos"'), "coming-soon Produtos must not be a live sidebar link");
assert(!sidebar.includes("Começar a vender"), "Começar a vender must leave the user sidebar");
assert(!sidebar.includes("Painel do Produtor"), "producer panel must leave the user sidebar");
assert(
  sidebar.includes('useState(variant !== "drawer")'),
  "mobile drawer must start with Assuntos collapsed so Plataforma is visible",
);
assert(
  sidebar.includes("isDrawer ?") && sidebar.includes("{plataformaSection}"),
  "mobile drawer must show Plataforma before Assuntos",
);

assert(!header.includes('navigate("/premium")'), "header must not open live Premium");
assert(!header.includes('to="/premium"'), "header must not link to live Premium");
assert(premiumPage.includes("Em breve"), "premium page itself is coming soon");
assert(
  marketplacePage.includes("Em breve") ||
    marketplacePage.includes("MarketplaceComingSoon") ||
    marketplacePage.includes("MarketplaceGate"),
  "closed marketplace still has a coming soon path",
);
assert(marketplacePage.includes("Categorias"), "storefront opens the categories panel");
assert(marketplacePage.includes("MarketplaceCategoriesDialog"), "categories dialog is wired");
assert(
  !appLayout.includes("hideLeftSidebar={isMarketplace}"),
  "marketplace must keep the left community sidebar",
);
assert(
  adminMarketplace.includes("Categorias da loja") &&
    adminMarketplace.includes("AdminMarketplaceCategories"),
  "admin marketplace must configure storefront categories",
);
assert(
  adminMarketplace.includes("marketplace_public_enabled") ||
    adminMarketplace.includes("MARKETPLACE_PUBLIC_SETTING"),
  "admin can open the marketplace with the public flag",
);
assert(
  accessHook.includes("marketplace_is_public"),
  "storefront reads the public flag from the database",
);
assert(
  app.includes("NewListing"),
  "members can open the new listing form when the board is available",
);
assert(app.includes("MyListings"), "my listings route is mounted");
assert(app.includes("MarketplaceChat"), "listing chat route is mounted");
assert(app.includes("lazy(() => import"), "heavy pages are code-split");
assert(
  /path="\/marketplace\/novo"[\s\S]{0,80}<NewListing/.test(app),
  "creating a listing stays mounted",
);
assert(!adminSidebar.includes("/admin/cakto"), "Cakto leaves the admin menu");
assert(app.includes("CaktoComingSoon"), "Cakto routes show Em breve");
assert(!app.includes('path="/produtor"'), "producer panel is no longer a live nested route");

console.log("premiumNav tests passed");
