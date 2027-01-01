import {
  canAccessMarketplace,
  canCreateListing,
  listingGoesLiveOnCreate,
  ownerCanSetListingStatus,
  parseSettingFlag,
} from "./marketplaceAccess";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

assert(parseSettingFlag(false) === false, "boolean false stays closed");
assert(parseSettingFlag(true) === true, "boolean true opens");
assert(parseSettingFlag("false") === false, "string false stays closed");
assert(parseSettingFlag("true") === true, "string true opens");
assert(parseSettingFlag(undefined, false) === false, "missing flag uses default");

assert(
  canAccessMarketplace({ isAdmin: true, publicEnabled: false }) === true,
  "admin can preview while the board is closed",
);
assert(
  canAccessMarketplace({ isAdmin: false, publicEnabled: false }) === false,
  "members stay on Em breve while the flag is off",
);
assert(
  canAccessMarketplace({ isAdmin: false, publicEnabled: true }) === true,
  "members enter when the public flag is on",
);
assert(
  canCreateListing({ isAdmin: false, publicEnabled: true }) === true,
  "members can list after the board opens",
);
assert(listingGoesLiveOnCreate(false, false) === true, "new listings go live when approval is off");
assert(listingGoesLiveOnCreate(true, false) === false, "new listings wait when approval is on");
assert(
  listingGoesLiveOnCreate(true, true) === true,
  "admin listings can go live even with approval on",
);
assert(ownerCanSetListingStatus("active", "paused") === true, "owner can pause");
assert(
  ownerCanSetListingStatus("paused", "active") === true,
  "owner can reactivate an approved listing",
);
assert(ownerCanSetListingStatus("active", "sold") === true, "owner can mark sold");
assert(ownerCanSetListingStatus("pending", "active") === false, "owner cannot self-approve");
assert(
  ownerCanSetListingStatus("paused", "active", false) === false,
  "owner cannot activate a listing that was never approved",
);
assert(ownerCanSetListingStatus("deleted", "active") === false, "deleted listings stay gone");
assert(ownerCanSetListingStatus("removed", "active") === false, "moderated listings stay closed");
assert(
  ownerCanSetListingStatus("expired", "active") === true,
  "owner can renew an expired listing",
);
assert(
  ownerCanSetListingStatus("active", "expired") === false,
  "owner cannot expire a listing by hand",
);
assert(
  ownerCanSetListingStatus("removed", "paused") === false,
  "owner cannot touch a moderated listing",
);

console.log("marketplace access tests passed");
