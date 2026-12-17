// One vocabulary for listing details, filters, preferences and generation.
// Codes match private.attribute_codes() in migration 0012. A listing's tags come from three places:
//   1. its own data (price, type, cuisine, dietary flags, boat access): status "listed"
//   2. listing_attribute rows an administrator confirmed: status "verified"
//   3. listing_attribute rows from the Dec 2026 dataset that nobody has confirmed yet: status "unverified"
// Missing tags mean "not known", never "no".
// Plain relative imports only, so node:test can load this file directly.
import { classifyListingPrice } from "./budget.js";
import { pricingOf, tripEstimate } from "./pricing.js";
import { estimateCatalog,destKey } from "./day-destinations.js";
import { destinationFor, isDestination, regionCatalog, travelerCatalog } from "./catalog.js";

export const ATTRIBUTE_GROUPS = ["Category", "Cost", "Good for", "Accessibility", "Amenities", "Dietary", "Setting", "Atmosphere", "Intensity", "Booking"];

export const ATTRIBUTES = {
  heritage: { label: "Heritage", group: "Category" },
  culinary: { label: "Culinary", group: "Category" },
  nature: { label: "Nature", group: "Category" },
  coastal: { label: "Coastal", group: "Category" },
  free_entry: { label: "Free entry", group: "Cost" },
  budget_friendly: { label: "Budget-friendly", group: "Cost", derivedOnly: true },
  mid_range: { label: "Mid-range", group: "Cost", derivedOnly: true },
  high_end: { label: "High-end", group: "Cost", derivedOnly: true },
  family_friendly: { label: "Family friendly", group: "Good for" },
  pet_friendly: { label: "Pet friendly", group: "Good for" },
  senior_friendly: { label: "Senior friendly", group: "Good for" },
  wheelchair_accessible: { label: "Wheelchair accessible", group: "Accessibility" },
  boat_access: { label: "Boat access only", group: "Accessibility", derivedOnly: true },
  wifi: { label: "Wi-Fi", group: "Amenities" },
  air_conditioned: { label: "Air-conditioned", group: "Amenities" },
  parking: { label: "Parking", group: "Amenities" },
  pool: { label: "Pool", group: "Amenities" },
  breakfast_included: { label: "Breakfast included", group: "Amenities" },
  beachfront: { label: "Beachfront", group: "Amenities" },
  vegan: { label: "Vegan options", group: "Dietary" },
  vegetarian: { label: "Vegetarian options", group: "Dietary" },
  halal: { label: "Halal", group: "Dietary" },
  seafood: { label: "Seafood", group: "Dietary" },
  indoor: { label: "Indoor", group: "Setting" },
  outdoor: { label: "Outdoor", group: "Setting" },
  urban: { label: "Urban", group: "Setting" },
  countryside: { label: "Countryside", group: "Setting" },
  mountain: { label: "Mountain", group: "Setting" },
  quiet: { label: "Quiet", group: "Atmosphere" },
  romantic: { label: "Romantic", group: "Atmosphere" },
  social: { label: "Social", group: "Atmosphere" },
  lively: { label: "Lively", group: "Atmosphere" },
  relaxing: { label: "Relaxing", group: "Atmosphere" },
  low_intensity: { label: "Low intensity", group: "Intensity" },
  moderate_intensity: { label: "Moderate intensity", group: "Intensity" },
  high_intensity: { label: "High intensity", group: "Intensity" },
  reservation_required: { label: "Reservation needed", group: "Booking" },
};
/** Codes an administrator can store (the rest are always worked out from the listing's own data). */
export const STORED_CODES = Object.keys(ATTRIBUTES).filter((c) => !ATTRIBUTES[c].derivedOnly);
export const label = (code) => ATTRIBUTES[code]?.label || code;

// Preference values (lib/consts.js) to attribute codes, so preferences and filters speak the same language.
export const INTEREST_CODE = { Heritage: "heritage", Culinary: "culinary", Nature: "nature", Coastal: "coastal" };
export const ENVIRONMENT_CODE = { Indoor: "indoor", Outdoor: "outdoor", Nature: "nature", Urban: "urban", Countryside: "countryside", Mountain: "mountain", Coastal: "coastal" };
export const ATMOSPHERE_CODE = { Quiet: "quiet", Romantic: "romantic", Social: "social", Lively: "lively", Relaxing: "relaxing" };
export const INTENSITY_CODE = { Low: "low_intensity", Moderate: "moderate_intensity", High: "high_intensity" };
export const DIET_CODE = { Vegan: "vegan", Vegetarian: "vegetarian", Halal: "halal", Seafood: "seafood" };
const TIER_CODE = { "Budget-Friendly": "budget_friendly", "Mid-Range": "mid_range", "High-End": "high_end" };
const SERVICE = { activity: "Activity", meal: "Restaurant", lodging: "Accommodation", transport: "Transportation" };
export const PK_OF = { destination: "DestinationID", activity: "ActivityID", meal: "MealID", lodging: "AccommodationID", transport: "TransportID" };

/**
 * Dietary facts for a food listing from its own columns: true (listed), false (listed as not offered),
 * null (not specified). Fully vegan places also count as vegetarian.
 */
export function dietOf(meal) {
  const v = (x) => (x === true || x === false ? x : null);
  const vegan = meal?.IsFullyVegan === true ? true : v(meal?.VeganOptions);
  const vegetarian = vegan === true ? true : v(meal?.VegetarianOptions);
  return { vegan, vegetarian, halal: v(meal?.HalalVerified), seafood: v(meal?.SeafoodOptions) };
}

const destinationTierMemo = new WeakMap();
function destinationTier(db, dest) {
  let m = destinationTierMemo.get(db);
  if (!m) destinationTierMemo.set(db, (m = new Map()));
  if (m.has(dest.DestinationID)) return m.get(dest.DestinationID);
  // Cheapest sensible 3-day trip for two, per person per day; same bands as the trip planner.
  const e = tripEstimate(estimateCatalog(db,destKey(dest.DestinationID)), { days: 3, travelers: 2, rules: db.system_rule });
  const ppd = e ? e.total / (e.travelers * e.days) : null;
  const tier = ppd == null ? null : ppd < 2000 ? "budget_friendly" : ppd < 4500 ? "mid_range" : "high_end";
  m.set(dest.DestinationID, tier);
  return tier;
}

/** Categories a destination offers, from the activities at its places. */
export function destinationCategories(db, dest) {
  const acts = travelerCatalog(db).activities.filter((a) => destinationFor(db, a.DestinationID)?.DestinationID === dest.DestinationID);
  return [...new Set(acts.map((a) => INTEREST_CODE[a.ActivityType]).filter(Boolean))];
}

/**
 * Every known tag for a listing: [{ code, label, group, status: "listed" | "verified" | "unverified" }].
 * kind is destination | activity | meal | lodging | transport.
 */
export function attributesOf(db, kind, row) {
  if (!row) return [];
  const out = new Map();
  const add = (code, status) => {
    if (!ATTRIBUTES[code]) return;
    const rank = { listed: 3, verified: 2, unverified: 1 };
    const cur = out.get(code);
    if (!cur || rank[status] > rank[cur.status]) out.set(code, { code, label: ATTRIBUTES[code].label, group: ATTRIBUTES[code].group, status });
  };
  if (kind === "destination") {
    destinationCategories(db, row).forEach((c) => add(c, "listed"));
    if (isDestination(row)) { const t = destinationTier(db, row); if (t) add(t, "listed"); }
    if (row.Accessibility === "Boat") add("boat_access", "listed");
  } else {
    const { price } = pricingOf(row, kind, db?.system_rule);
    if (kind === "activity" && price === 0) add("free_entry", "listed");
    const tier = price === 0 ? null : classifyListingPrice(SERVICE[kind], price);
    if (tier && TIER_CODE[tier]) add(TIER_CODE[tier], "listed");
    if (kind === "activity" && INTEREST_CODE[row.ActivityType]) add(INTEREST_CODE[row.ActivityType], "listed");
    if (kind === "meal") {
      add("culinary", "listed");
      const d = dietOf(row);
      Object.entries(d).forEach(([k, v]) => { if (v === true) add(k, "listed"); });
    }
    const place = db?.destination?.find((d) => d.DestinationID === row.DestinationID);
    if (place?.Accessibility === "Boat") add("boat_access", "listed");
  }
  const id = row[PK_OF[kind]];
  (db?.listing_attribute || []).forEach((a) => {
    if (a.TargetType === kind && Number(a.TargetID) === Number(id)) add(a.AttributeCode, a.VerificationStatus === "Verified" ? "verified" : "unverified");
  });
  return [...out.values()].sort((a, b) => ATTRIBUTE_GROUPS.indexOf(a.group) - ATTRIBUTE_GROUPS.indexOf(b.group) || a.label.localeCompare(b.label));
}

/** Tag codes of a listing, optionally only confirmed ones (listed or verified). */
export function codesOf(db, kind, row, { confirmedOnly = false } = {}) {
  return new Set(attributesOf(db, kind, row).filter((a) => !confirmedOnly || a.status !== "unverified").map((a) => a.code));
}

/** True when the listing has every one of the codes. */
export function hasAll(db, kind, row, codes = [], opts) {
  if (!codes.length) return true;
  const have = codesOf(db, kind, row, opts);
  return codes.every((c) => have.has(c));
}

// ---- Reviews (listing_review) ----
/** Published reviews of a listing, newest first, with the average and how many people rated it. */
export function reviewStats(db, kind, id) {
  const rows = (db?.listing_review || [])
    .filter((r) => r.TargetType === kind && Number(r.TargetID) === Number(id) && r.Status === "Published")
    .sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)));
  const count = rows.length;
  const avg = count ? Math.round((rows.reduce((s, r) => s + Number(r.Rating), 0) / count) * 10) / 10 : null;
  const dist = [5, 4, 3, 2, 1].map((n) => [n, rows.filter((r) => Number(r.Rating) === n).length]);
  return { count, avg, dist, reviews: rows };
}
export const myReview = (db, uid, kind, id) => (db?.listing_review || []).find((r) => r.UserID === uid && r.TargetType === kind && Number(r.TargetID) === Number(id)) || null;

/**
 * Same rule as private.has_used_listing(): one of the user's trips used the listing on a day that has
 * already come, and the stop wasn't skipped. Destinations count when a trip went there.
 */
export function canReview(db, uid, kind, id, today = new Date().toISOString().slice(0, 10)) {
  const mine = new Map((db?.itinerary || []).filter((i) => i.UserID === uid && i.Status !== "Deleted").map((i) => [i.ItineraryID, i]));
  const col = { activity: "ActivityID", meal: "MealID", lodging: "AccommodationID", transport: "TransportID" }[kind];
  const placeOf = (x) => {
    const t = x.ActivityID ? ["activity", "ActivityID"] : x.MealID ? ["meal_option", "MealID"] : x.AccommodationID ? ["accommodation", "AccommodationID"] : null;
    return t ? (db[t[0]] || []).find((r) => r[t[1]] === x[t[1]])?.DestinationID : null;
  };
  return (db?.itinerary_item || []).some((x) => {
    const it = mine.get(x.ItineraryID);
    if (!it || x.ItemDate > today || ["Skipped", "Cancelled"].includes(x.ItemStatus)) return false;
    if (kind === "destination") return it.DestinationID === Number(id) || placeOf(x) === Number(id);
    return x[col] === Number(id);
  });
}
