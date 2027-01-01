export const MARKETPLACE_PUBLIC_SETTING = "marketplace_public_enabled";
export const MARKETPLACE_APPROVAL_SETTING = "marketplace_require_approval";

export type MarketplaceAccessInput = {
  isAdmin: boolean;
  publicEnabled: boolean;
};

export function parseSettingFlag(value: unknown, defaultValue = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value
      .trim()
      .replace(/^"+|"+$/g, "")
      .toLowerCase();
    if (["true", "t", "1", "yes"].includes(normalized)) return true;
    if (["false", "f", "0", "no", ""].includes(normalized)) return false;
  }
  return defaultValue;
}

export function canAccessMarketplace({ isAdmin, publicEnabled }: MarketplaceAccessInput): boolean {
  return Boolean(isAdmin || publicEnabled);
}

export function canCreateListing(input: MarketplaceAccessInput): boolean {
  return canAccessMarketplace(input);
}

export function listingGoesLiveOnCreate(requireApproval: boolean, isAdmin: boolean): boolean {
  return isAdmin || !requireApproval;
}

export function ownerCanSetListingStatus(
  currentStatus: string,
  nextStatus: string,
  approved = true,
): boolean {
  if (currentStatus === nextStatus) return true;
  if (currentStatus === "deleted" || currentStatus === "removed") return false;
  if (nextStatus === "deleted") return true;
  if (nextStatus === "removed" || nextStatus === "pending" || nextStatus === "expired")
    return false;
  if (nextStatus === "active" && !approved) return false;
  if (currentStatus === "pending") {
    return nextStatus === "paused" || nextStatus === "deleted";
  }
  if (currentStatus === "expired") {
    return nextStatus === "active" || nextStatus === "sold" || nextStatus === "deleted";
  }
  return ["active", "paused", "sold"].includes(nextStatus);
}

export const LISTING_STATUS_LABELS: Record<string, string> = {
  pending: "Em análise",
  active: "Ativo",
  paused: "Pausado",
  sold: "Vendido",
  deleted: "Excluído",
  removed: "Removido pela moderação",
  expired: "Expirado",
};
