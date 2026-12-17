// One traveler-facing catalog (QA review 3.3, 16.1): Explore, Browse, destination pages, the map, the
// planner and the admin "shown to travelers" column all read these selectors, so the same record
// is shown or hidden everywhere for the same reason.
// Plain relative imports only, so node:test can load this file directly.
import { pricingOf } from "./pricing.js";

// ---- Destinations (cities or areas you plan a trip to) vs places (single attractions or establishments) ----
export const KIND = { DESTINATION: "Destination", PLACE: "Place" };
const MAIN_NOTE = /\s*\(main destination\)$/;

/** True for a trip destination (a city or area). Older rows without DestinationKind use the "(main destination)" note. */
export const isDestination = (d) => (d?.DestinationKind ? d.DestinationKind === KIND.DESTINATION : MAIN_NOTE.test(d?.Description || ""));
export const isPlace = (d) => !!d && !isDestination(d);
export const cleanDescription = (d) => String(d?.Description || "").replace(MAIN_NOTE, "");

export const placeById = (db, id) => db.destination.find((d) => d.DestinationID === id);

/**
 * The trip destination a record belongs to: itself if it is a destination, else its parent destination,
 * else a destination in the same city. Returns null rather than guessing from a shared region name.
 */
export function destinationFor(db, recordOrId) {
  const d = typeof recordOrId === "object" ? recordOrId : placeById(db, recordOrId);
  if (!d) return null;
  if (isDestination(d)) return d;
  const parent = d.ParentDestinationID != null ? placeById(db, d.ParentDestinationID) : null;
  if (parent && isDestination(parent)) return parent;
  return db.destination.find((x) => isDestination(x) && x.Status !== "Archived" && d.City && x.City === d.City) || null;
}

/** Places that belong to a destination: children by parent link, plus same-city places with no parent set. */
export function placesIn(db, dest) {
  return db.destination.filter((p) => isPlace(p) && p.Status !== "Archived" && destinationFor(db, p)?.DestinationID === dest.DestinationID);
}

// ---- Data guards: the same rows are hidden for the same reasons on every screen ----
const NOT_LODGING = /zip ?line|canopy|tour\b|adventure|falls|trek|hik(e|ing)|kayak|div(e|ing)|snorkel|rafting|museum|cathedral|church|island hopping|spa day|\bpark\b(?! inn)/i;
export const isLodging = (s) => !NOT_LODGING.test(`${s.AccommodationName || ""} ${s.AccommodationType || ""}`);
export const hasPrice = (r, k, rules = null) => pricingOf(r, k, rules).price !== null && pricingOf(r, k, rules).price >= 0;

const normName = (n) => String(n || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Keeps one row per place and name (prefers rows with coordinates and without "duplicate" in the name). */
export function dedupe(rows, nameKey) {
  const best = new Map();
  for (const r of rows) {
    const key = `${r.DestinationID}|${normName(r[nameKey])}`, cur = best.get(key);
    const score = (x) => (x.AvailabilityStatus==="Unavailable"?-5:0) + (x.Latitude != null ? 1 : 0) + (/duplicate/i.test(x[nameKey] || "") ? -2 : 0);
    if (!cur || score(r) > score(cur)) best.set(key, r);
  }
  return rows.filter((r) => best.get(`${r.DestinationID}|${normName(r[nameKey])}`) === r);
}

export const LISTINGS = {
  activity: { table: "activity", pk: "ActivityID", name: "ActivityName", status: "AvailabilityStatus" },
  meal: { table: "meal_option", pk: "MealID", name: "MealName", status: "AvailabilityStatus" },
  lodging: { table: "accommodation", pk: "AccommodationID", name: "AccommodationName", status: "AvailabilityStatus" },
  transport: { table: "transport_option", pk: "TransportID", name: "TransportType", status: "AvailabilityStatus" },
};
export const KIND_OF_TABLE = Object.fromEntries(Object.entries(LISTINGS).map(([k, v]) => [v.table, k]));

const memo = new WeakMap();

/**
 * Every listing travelers can see, with the reason any other row is hidden.
 * shown: visible in Explore, Browse, destination pages and the map.
 * plannable: shown, available and priced (or free), so the planner may schedule it.
 */
export function travelerCatalog(db) {
  if (memo.has(db)) return memo.get(db);
  const rules = db.system_rule;
  const hidden = new Map(); // `${table}:${id}` -> reason
  const placeOk = (id) => { const p = placeById(db, id), parent = p && destinationFor(db, p); return !!p && p.Status !== "Archived" && (!parent || parent.Status !== "Archived"); };

  const destinations = db.destination.filter((d) => d.Status !== "Archived" && isDestination(d));
  const places = db.destination.filter((d) => placeOk(d.DestinationID) && isPlace(d));
  db.destination.filter((d) => d.Status === "Archived").forEach((d) => hidden.set(`destination:${d.DestinationID}`, "Archived"));

  const build = (kind) => {
    const L = LISTINGS[kind];
    const rows = db[L.table].filter((r) => {
      const why = r[L.status] === "Archived" ? "Archived" : !placeOk(r.DestinationID) ? "Its place is archived or missing" : kind === "lodging" && !isLodging(r) ? "Looks like an activity, not a place to stay" : null;
      if (why) hidden.set(`${L.table}:${r[L.pk]}`, why);
      return !why;
    });
    const kept = kind === "transport" ? rows : dedupe(rows, L.name);
    rows.filter((r) => !kept.includes(r)).forEach((r) => hidden.set(`${L.table}:${r[L.pk]}`, "Duplicate of another listing"));
    return kept;
  };
  const shown = { activities: build("activity"), meals: build("meal"), stays: build("lodging"), transports: build("transport") };

  const canPlan = (r, kind) => r.AvailabilityStatus !== "Unavailable" && hasPrice(r, kind, rules);
  const plannable = {
    activities: shown.activities.filter((r) => canPlan(r, "activity")),
    meals: shown.meals.filter((r) => canPlan(r, "meal")),
    stays: shown.stays.filter((r) => canPlan(r, "lodging")),
    transports: shown.transports.filter((r) => r.AvailabilityStatus !== "Unavailable"),
  };
  const out = { destinations, places, ...shown, plannable, hidden };
  memo.set(db, out);
  return out;
}

/** Why a listing can't be scheduled by the planner, or null when it can. */
export function notPlannableReason(db, row, kind) {
  const L = LISTINGS[kind], c = travelerCatalog(db), why = c.hidden.get(`${L.table}:${row[L.pk]}`);
  if (why) return why;
  if (row.AvailabilityStatus === "Unavailable") return "Unavailable";
  if (!hasPrice(row, kind, db.system_rule)) return "Price not listed";
  return null;
}

/** Plannable listings for one region (the cluster the planner and routes work in). */
export function regionCatalog(db, region) {
  const c = travelerCatalog(db).plannable, inR = (r) => placeById(db, r.DestinationID)?.Region === region;
  return { activities: c.activities.filter(inR), meals: c.meals.filter(inR), stays: c.stays.filter(inR), transports: c.transports.filter(inR) };
}
