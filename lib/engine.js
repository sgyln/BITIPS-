// Rule-based itinerary engine: Processes 3.0 (budget), 4.0 (generation / adjustment), 5.0 (routes).
import { insert, now, audit } from "@/lib/db";
import { CURS, RULES0, travelerLimit } from "@/lib/consts";
import { filterGroupMeals } from "@/lib/group";
import { costFor, priceOf, tripEstimate } from "@/lib/pricing";
import { dedupe, destinationFor, hasPrice, isDestination, isLodging, regionCatalog, travelerCatalog } from "@/lib/catalog";
import { attributesOf, reviewStats } from "@/lib/attributes";
import { hardDiets, interestsOf, mealFits, preferenceBonus, resolvePreferences, tripFields, dayFields, tripPreferences, unconfirmedNeeds } from "@/lib/preferences";
export { dedupe, hasPrice, isLodging, resolvePreferences, tripPreferences };

export const TBL = { activity: "activity", meal: "meal_option", lodging: "accommodation", transport: "transport_option" };
export const IDF = { activity: "ActivityID", meal: "MealID", lodging: "AccommodationID", transport: "TransportID" };
export const toMin = (t) => { if (typeof t === "number") return t; const [h, m] = String(t).split(":"); return +h * 60 + +m; };
export const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const fT = (t) => { const m = toMin(t), h = Math.floor(m / 60); return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const fD = (m) => (m >= 60 ? Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "") : m + "m");
// PHP and JPY show whole units; USD and EUR keep cents so small amounts stay meaningful (PHP 50 = $0.88, not $1).
export const money = (n, cur = "PHP", rate = 1) => { const c = CURS[cur] || CURS.PHP, v = Number(n) * rate; if (!Number.isFinite(v)) return c.s + "0"; const dec = cur === "USD" || cur === "EUR" ? 2 : 0; return c.s + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
export const pesoPdf = (n) => "PHP " + Math.round(n).toLocaleString("en-US");
export const daysBetween = (a, b) => { const out = []; const d = new Date(a + "T00:00:00Z"), e = new Date(b + "T00:00:00Z"); for (; d <= e; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10)); return out; };
export const fDate = (s, o = { month: "short", day: "numeric" }) => new Date(s + "T00:00:00").toLocaleDateString("en-US", o);
export const dateRange = (a, b) => { const x = new Date(a + "T00:00:00"), y = new Date(b + "T00:00:00"); return x.getMonth() === y.getMonth() ? `${fDate(a)} – ${y.getDate()}, ${y.getFullYear()}` : `${fDate(a)} – ${fDate(b)}, ${y.getFullYear()}`; };
export const hav = (a, b, c, d) => { const r = (x) => (x * Math.PI) / 180, dl = r(c - a), dg = r(d - b), h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dg / 2) ** 2; return 12742 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h)))); };

export const place = (db, id) => db.destination.find((d) => d.DestinationID === id);
export const kindOf = (i) => (i.ActivityID ? "activity" : i.MealID ? "meal" : i.AccommodationID ? "lodging" : "transport");
export const rowOf = (db, i) => { const k = kindOf(i); return db[TBL[k]].find((r) => r[IDF[k]] === i[IDF[k]]); };
// unitOf is the listed price (null when unknown); what it is charged for comes from lib/pricing.js.
export const unitOf = (r, k) => priceOf(r, k);
export const nameOf = (r, k) => (k === "activity" ? r.ActivityName : k === "meal" ? r.MealName : k === "lodging" ? r.AccommodationName : r.TransportType);
// Cost of one use of a listing for the party (one night for lodging, one ride for transport), by its pricing unit.
export const itemCost = (db, k, r, trav) => costFor(r, k, trav, db.system_rule).cost;
export const prefOf = (db, uid) => db.user_preference.find((p) => p.UserID === uid) || {};
export const regionOf = (db, it) => place(db, it.DestinationID)?.Region;
// Plannable listings in a region, from the shared traveler catalog (lib/catalog.js).
export function catalog(db, region) {
  return regionCatalog(db, region);
}
const complete = (db, k, r) => {
  const f = k === "activity" ? [r.Description, r.OpeningTime, r.ClosingTime, r.Duration] : k === "meal" ? [r.Description, r.Price, r.Cuisine] : [r.Rating, r.PricePerNight, r.AccommodationType];
  const p = place(db, r.DestinationID); f.push(p && p.Latitude != null);
  return f.filter((x) => x !== undefined && x !== null && x !== "").length / f.length;
};
export const hasCoordinates = (p) => p?.Latitude != null && p?.Longitude != null && p.Latitude !== "" && p.Longitude !== "" && Number.isFinite(+p.Latitude) && Number.isFinite(+p.Longitude) && Math.abs(+p.Latitude) <= 90 && Math.abs(+p.Longitude) <= 180;
export const legInfo = (db, aId, bId, mode = null) => {
  const R = { ...RULES0, ...db.system_rule }, a = place(db, aId), b = place(db, bId);
  if (!hasCoordinates(a) || !hasCoordinates(b)) return { km: null, mins: null, boat: false, missing: true };
  if (aId === bId || (+a.Latitude === +b.Latitude && +a.Longitude === +b.Longitude)) return { km: 0, mins: 0, boat: false, same: true };
  const boat = a.Accessibility === "Boat" || b.Accessibility === "Boat";
  if (boat) return { km: null, mins: null, boat: true };
  const km = Math.round(hav(+a.Latitude, +a.Longitude, +b.Latitude, +b.Longitude) * Math.max(1, Number(R.circuity)) * 100) / 100;
  const speed = mode === "Walk" ? 4 : mode === "Car" || mode === "Taxi" ? Math.max(30, Number(R.speedKmh)) : Number(R.speedKmh);
  return { km, mins: Math.max(1, Math.ceil(km / speed * 60)), boat: false };
};
const TYPE_RANK = { "Budget Inn": 0, Hotel: 1, Resort: 2 };
// Closest stay type first, then the one that best fits the trip's needs, then real traveler reviews.
const pickStay = (db, stays, pref) => {
  if (!stays.length) return null;
  const r = TYPE_RANK[pref.PreferredAccommodationType] ?? 1;
  const fit = (s) => preferenceBonus(attributesOf(db, "lodging", s), pref), stars = (s) => reviewStats(db, "lodging", s.AccommodationID).avg || 0;
  return [...stays].sort((a, b) => Math.abs((TYPE_RANK[a.AccommodationType] ?? 1) - r) - Math.abs((TYPE_RANK[b.AccommodationType] ?? 1) - r) || fit(b) - fit(a) || stars(b) - stars(a))[0];
};
// Rides between stops use local fares only; trips between cities are shown separately on the Getting around screen.
export const localTransports = (cat) => cat.transports.filter((t) => t.TransportLevel !== "Inter-City" && t.AvailabilityStatus !== "Archived" && t.AvailabilityStatus !== "Unavailable");

// Local transport that can serve ONE ride, judged from the towns of its two stops (not from the whole region).
// A town only offers what runs there. Where a town lists jeepney routes, a jeepney needs a route through both stops.
// Between two towns only a taxi / Grab that both towns list can do the ride; buses and vans are on the Getting there and back list.
const routeStops = (r) => String(r.RouteStops || "").split(",").filter(Boolean).map(Number);
export function legOptions(db, cat, aId, bId) {
  const pa = place(db, aId), pb = place(db, bId);
  if (!pa || !pb || !pa.City || !pb.City) return [];
  const local = localTransports(cat).filter((t) => t.TransportType !== "Boat");
  const town = (city) => {
    const rows = local.filter((t) => place(db, t.DestinationID)?.City === city), m = new Map();
    const routes = rows.filter((t) => t.TransportType === "Jeepney" && t.RouteStops);
    rows.forEach((t) => { if (!(t.TransportType === "Jeepney" && routes.length) && !m.has(t.TransportType)) m.set(t.TransportType, t); });
    const r = routes.find((x) => routeStops(x).includes(aId) && routeStops(x).includes(bId));
    if (r) m.set("Jeepney", r);
    return m;
  };
  const A = town(pa.City);
  if (pa.City === pb.City) return [...A.values()];
  const B = town(pb.City), t = A.get("Taxi");
  return t && B.has("Taxi") ? [t] : [];
}
export const legKey = (aId, bId) => `${aId}-${bId}`;
const visitKey = (date, a, b) => `${date}:${a.key}>${b.key}`;
// Self-arranged modes are not fake catalog providers. Walking is free; private-car expense is
// unknown unless an administrator maintains a priced Car option. Never auto-select an unknown fare.
function availableModes(db, cat, aId, bId) {
  const L = legInfo(db, aId, bId);
  if (L.same || L.boat || L.missing) return [];
  const rows = legOptions(db, cat, aId, bId);
  const modes = [...rows];
  if (!rows.some((r) => r.TransportType === "Walk") && L.km <= 3) modes.push({ TransportType: "Walk", PricingUnit: "Free", Fare: 0, ProviderName: "Self-arranged; check pedestrian access" });
  if (!rows.some((r) => r.TransportType === "Car")) modes.push({ TransportType: "Car", PricingUnit: "PerTrip", Fare: null, ProviderName: "Private car / self-arranged; fuel and parking not included" });
  return modes;
}
export function pickLegMode(db, it, opts, aId, bId, date = null, key = null) {
  if (!opts.length) return null;
  const forced = (key && it.TripPreferences?.LegModes?.[key]) || it.TripPreferences?.LegModes?.[legKey(aId, bId)], pref = tripPreferences(db, it, date).PreferredTransportType;
  const priced = opts.filter((t) => costFor(t, "transport", it.NumberOfTravelers, db.system_rule).known);
  const cost = (t) => itemCost(db, "transport", t, it.NumberOfTravelers);
  return opts.find((t) => t.TransportType === forced) || opts.find((t) => t.TransportType === pref) || [...priced].sort((x, y) => cost(x) - cost(y))[0] || null;
}

function addItem(db, itId, date, k, row, start, end, trav, status = "Planned") {
  return insert(db, "itinerary_item", { ItineraryID: itId, ActivityID: k === "activity" ? row.ActivityID : null, AccommodationID: k === "lodging" ? row.AccommodationID : null, MealID: k === "meal" ? row.MealID : null, TransportID: k === "transport" ? row.TransportID : null, ItemDate: date, StartTime: toTime(start), EndTime: end == null ? null : toTime(end), SequenceNumber: 0, EstimatedCost: itemCost(db, k, row, trav), ItemStatus: status });
}
export const itemsOf = (db, itId) => db.itinerary_item.filter((i) => i.ItineraryID === itId);
const stopsOn = (db, itId, date) => itemsOf(db, itId).filter((i) => i.ItemDate === date && (i.ActivityID || i.MealID)).sort((a, b) => toMin(a.StartTime) - toMin(b.StartTime));

// A single canonical ordered route for each day: overnight base -> visits -> tonight's lodging.
const visit = (db, i, key, role = "visit") => {
  if (!i) return null;
  const kind = kindOf(i), row = rowOf(db, i), pl = row && place(db, row.DestinationID);
  if (!row || !pl) return null;
  return { item: i, kind, row, pl, name: nameOf(row, kind), unit: unitOf(row, kind), key, role };
};
export function routeDay(db, it, date, cat = catalog(db, regionOf(db, it))) {
  const dates = daysBetween(it.StartDate, it.EndDate), idx = dates.indexOf(date), items = itemsOf(db, it.ItineraryID);
  const night = (d) => items.find((i) => i.ItemDate === d && i.AccommodationID);
  const lodge = night(date), previous = idx > 0 ? night(dates[idx - 1]) : lodge;
  const stay = visit(db, lodge, "night", "return"), start = visit(db, previous, "base", "start");
  const stops = stopsOn(db, it.ItineraryID, date).map((i) => visit(db, i, String(i.ItineraryItemID))).filter(Boolean);
  const routeStops = [...(start ? [start] : []), ...stops, ...(stay && stops.length ? [stay] : [])];
  const legs = [];
  for (let k = 1; k < routeStops.length; k++) {
    const a = routeStops[k - 1], b = routeStops[k], aId = a.pl.DestinationID, bId = b.pl.DestinationID, key = visitKey(date, a, b);
    const opts = availableModes(db, cat, aId, bId);
    const chosen = pickLegMode(db, it, opts, aId, bId, date, key);
    const L = legInfo(db, aId, bId, chosen?.TransportType);
    const options = opts.map((row) => ({ type: row.TransportType, row, ...costFor(row, "transport", it.NumberOfTravelers, db.system_rule), mins: legInfo(db, aId, bId, row.TransportType).mins }));
    const fare = chosen && costFor(chosen, "transport", it.NumberOfTravelers, db.system_rule);
    const depart = a.role === "start" ? (b.role === "visit" && L.mins != null ? Math.max(0, toMin(b.item.StartTime) - L.mins) : 0) : toMin(a.item.EndTime);
    const arrive = b.role === "return" ? Math.max(toMin(b.item.StartTime), depart + (L.mins || 0)) : toMin(b.item.StartTime);
    legs.push({ from: k - 1, to: k, fromId: aId, toId: bId, key, date, ...L, cost: fare?.cost || 0, known: !!L.same || !!fare?.known, mode: chosen?.TransportType || null, row: chosen, options, depart, arrive, conflict: L.mins != null && (depart + L.mins > arrive || depart + L.mins >= 1440) });
  }
  return { date, stops, routeStops, legs, stay, start };
}

// Rebuild only transport/route snapshots, exactly once per priced leg. Self-arranged walking
// needs no fake transport record, and unpriced/unknown legs are explicitly marked as such.
export function rebuildRoutes(db, itId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), cat = catalog(db, regionOf(db, it));
  db.itinerary_item = db.itinerary_item.filter((i) => !(i.ItineraryID === itId && i.TransportID));
  db.route = db.route.filter((r) => r.ItineraryID !== itId);
  for (const date of daysBetween(it.StartDate, it.EndDate)) {
    const d = routeDay(db, it, date, cat);
    for (const g of d.legs) {
      const a = d.routeStops[g.from], b = d.routeStops[g.to];
      // Unknown distances cannot be stored as null in the existing route schema. Omit the
      // snapshot instead of persisting fabricated zero kilometres; UI still shows the leg.
      if (g.km != null) insert(db, "route", { ItineraryID: itId, StartLocation: a.name, EndLocation: b.name, Distance: g.km, EstimatedTravelTime: g.mins, RouteDescription: `${date} · ${g.same ? "Same location" : g.mode || "Transport not selected"} · estimated`, CreatedAt: now() });
      if (g.row?.TransportID && g.known && g.mins != null && !g.same && Number.isFinite(g.depart) && g.depart < 1440) addItem(db, itId, date, "transport", g.row, g.depart, g.depart + g.mins < 1440 ? g.depart + g.mins : null, it.NumberOfTravelers);
    }
    itemsOf(db, itId).filter((i) => i.ItemDate === date).sort((a, b) => toMin(a.StartTime) - toMin(b.StartTime)).forEach((i, n) => (i.SequenceNumber = n + 1));
  }
}
const cents = (v) => Math.round((Number(v) || 0) * 100);
export function computeBudget(db, itId, days = null) {
  const b = db.trip_budget.find((x) => x.ItineraryID === itId), it = db.itinerary.find((x) => x.ItineraryID === itId), c = { transport: 0, lodging: 0, meals: 0, activities: 0 };
  let unknownItems = 0;
  itemsOf(db, itId).filter((i) => !i.TransportID).forEach((i) => {
    const k = kindOf(i), row = rowOf(db, i), fare = row && costFor(row, k, it.NumberOfTravelers, db.system_rule);
    if (!fare?.known) unknownItems++;
    c[k === "meal" ? "meals" : k === "activity" ? "activities" : k] += cents(fare?.cost);
  });
  const ds = days || daysBetween(it.StartDate, it.EndDate).map((date) => routeDay(db, it, date));
  const legs = ds.flatMap((d) => d.legs);
  c.transport = legs.reduce((n, g) => n + cents(g.cost), 0);
  const sum = Object.values(c).reduce((a, v) => a + v, 0), balance = cents(b.TotalBudget) - sum;
  return { ...Object.fromEntries(Object.entries(c).map(([k,v]) => [k,v/100])), other: 0, contingency: Number(b.OtherBudget) || 0, sum: sum/100, deficit: -balance/100, remaining: balance/100, unknownItems, unknownLegs: legs.filter((g) => !g.known).length, budget: b };
}
export function refreshBudget(db, itId) {
  const c = computeBudget(db, itId), it = db.itinerary.find((x) => x.ItineraryID === itId);
  c.budget.BudgetStatus = c.deficit > 0 ? "Over Budget" : "Within Budget"; c.budget.UpdatedAt = now();
  if (["Draft", "Validated", "Over Budget"].includes(it.Status)) it.Status = c.deficit > 0 ? "Over Budget" : "Validated";
  it.UpdatedAt = now();
}
export function recalc(db, itId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  itemsOf(db, itId).forEach((i) => { const k = kindOf(i), r = rowOf(db, i); if (r) i.EstimatedCost = itemCost(db, k, r, it.NumberOfTravelers); });
  rebuildRoutes(db, itId); itemsOf(db, itId).forEach((i) => { const k = kindOf(i), r = rowOf(db, i); if (r) i.EstimatedCost = itemCost(db, k, r, it.NumberOfTravelers); });
  refreshBudget(db, itId);
}

/**
 * How the travelers get around between stops for the whole trip, chosen on the trip's Getting around screen.
 * Stored with the trip's preferences (so generation and fares follow it); a day's own choice is cleared.
 * Returns an error message, or null when saved.
 */
export function setTripTransport(db, itId, type) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  if (!it) return "Trip not found";
  if (!viewTrip(db, itId).days.some((d) => d.legs.some((g) => g.options.some((o) => o.type === type)))) return `${type} isn't listed for this area.`;
  const { LegModes, ...rest } = it.TripPreferences || {}; // a trip-wide choice replaces choices made for single rides
  it.TripPreferences = { ...rest, PreferredTransportType: type };
  (db.trip_day_preference || []).filter((d) => d.ItineraryID === itId && d.OverridePreferences?.PreferredTransportType).forEach((d) => {
    const o = { ...d.OverridePreferences }; delete o.PreferredTransportType; d.OverridePreferences = o;
  });
  recalc(db, itId);
  audit(db, it.UserID, "TRANSPORT_CHANGED", `Getting around set to ${type} for "${it.ItineraryName}"`, "Success", itId);
  return null;
}

/** One ride's own choice on the Getting around screen. Only modes that run between the two stops are accepted. */
export function setLegTransport(db, itId, key, type) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  if (!it) return "Trip not found";
  const leg = viewTrip(db, itId).days.flatMap((d) => d.legs).find((g) => g.key === key);
  if (!leg?.options.some((t) => t.type === type)) return `${type} isn't available for this leg.`;
  it.TripPreferences = { ...(it.TripPreferences || {}), LegModes: { ...(it.TripPreferences?.LegModes || {}), [key]: type } };
  recalc(db, itId);
  audit(db, it.UserID, "TRANSPORT_CHANGED", `Ride set to ${type} for "${it.ItineraryName}"`, "Success", itId);
  return null;
}
/** What the whole trip would cost, and on how many rides it runs, if `type` were the usual way of getting around. */
export function tripModeCost(db, itId, type) {
  const v = viewTrip(db, itId); let total = 0, rides = 0, all = 0, unknown = 0;
  v.days.forEach((d) => d.legs.forEach((g) => {
    if (g.boat || !g.options.length) return;
    all++;
    const hit = g.options.find((o) => o.type === type), pick = hit || [...g.options].filter((o) => o.known).sort((a, b) => a.cost - b.cost)[0];
    if (hit) rides++;
    if (pick?.known) total += pick.cost; else unknown++;
  }));
  return { total, rides, all, unknown };
}

// ---- Process 4.0: preference filtering, daily generation, budget validation ----
// Splits a budget by the allocation rule; rounding leftovers go to Other so the parts always add up to the total.
export function allocate(total, A) {
  const t = Math.max(0, cents(total)), keys = ["lodging","meals","activities","transport","other"], shares = keys.map((k) => Math.max(0, Number(A[k]) || 0)), shareTotal = shares.reduce((a,b)=>a+b,0) || 1, exact = shares.map(v=>t*v/shareTotal), amounts = exact.map(Math.floor);
  const order = keys.map((k,i) => [i,exact[i]-amounts[i]]).sort((a,b) => b[1]-a[1]);
  for (let i=0, left=t-amounts.reduce((a,b)=>a+b,0); i<left; i++) amounts[order[i%keys.length][0]]++;
  const [AccommodationBudget, MealBudget, ActivityBudget, TransportationBudget, OtherBudget] = amounts.map(v=>v/100);
  return { AccommodationBudget, MealBudget, ActivityBudget, TransportationBudget, OtherBudget };
}
/**
 * p.prefSource: "Profile" (saved default preferences), "Trip" (answers given for this trip, p.tripPrefs,
 * optionally per day in p.dayPrefs = { "YYYY-MM-DD": {...} }) or "Manual" (empty itinerary).
 * Notes about needs the catalog can't meet are pushed to p.warnings so the planner can show them.
 */
export function generate(db, p) {
  const R = db.system_rule, A = R.alloc, region = place(db, p.destId).Region, cat = catalog(db, region);
  const dates = daysBetween(p.start, p.end), n = dates.length, trav = p.trav, rate = CURS[p.cur]?.r || 1;
  if (!Number.isInteger(trav) || trav < 1 || trav > travelerLimit(R)) throw new Error("Traveler count is outside the allowed range.");
  const source = p.planningMode === "Manual" ? "Manual" : p.prefSource === "Trip" ? "Trip" : "Profile";
  const it = insert(db, "itinerary", { UserID: p.userId, DestinationID: p.destId, ItineraryName: p.title, StartDate: p.start, EndDate: p.end, NumberOfDays: n, Status: "Draft", PlanningMode: p.planningMode || "Automatic", PreferenceSource: source, TripPreferences: source === "Trip" ? tripFields(p.tripPrefs || {}) : {}, IsGroupTrip: !!p.isGroupTrip, CreatedAt: now(), UpdatedAt: now(), Origin: p.origin, NumberOfTravelers: trav });
  if (source === "Trip") Object.entries(p.dayPrefs || {}).forEach(([date, o]) => { const f = dayFields(o); if (dates.includes(date) && Object.keys(f).length) insert(db, "trip_day_preference", { ItineraryID: it.ItineraryID, TripDate: date, OverridePreferences: f, AppliesToWholeTrip: false }); });
  const pref = tripPreferences(db, it), warn = (m) => { if (Array.isArray(p.warnings) && !p.warnings.includes(m)) p.warnings.push(m); };
  const r0 = (x) => Math.round(x);
  insert(db, "trip_budget", { ItineraryID: it.ItineraryID, TotalBudget: p.budget, ...allocate(p.budget, A), BudgetStatus: "Within Budget", CreatedAt: now(), UpdatedAt: now(), DisplayCurrency: p.cur, ExchangeRate: rate });
  const groupPrefs = [];
  if (Array.isArray(p.travelers) && p.travelers.length) {
    p.travelers.forEach((t, idx) => {
      const trRow = insert(db, "trip_traveler", { ItineraryID: it.ItineraryID, UserID: idx === 0 ? p.userId : null, TravelerName: t.name || `Traveler ${idx + 1}`, IsOrganizer: idx === 0, AgeGroup: "Adult", SubmissionStatus: "Organizer-Entered", IsSynthetic: false, CreatedAt: now() });
      const tpRow = insert(db, "traveler_preference", { TravelerID: trRow.TravelerID, DietaryRequirements: t.dietary || "None", AccessibilityRequirements: t.accessibility || null, MandatoryConstraints: t.mandatory || [], FlexiblePreferences: [], UpdatedAt: now() });
      groupPrefs.push({ ...tpRow, TravelerName: trRow.TravelerName });
    });
  }
  if (p.planningMode === "Manual") {
    recalc(db, it.ItineraryID);
    audit(db, p.userId, "MANUAL_ITINERARY_CREATED", `Created manual itinerary "${p.title}" (${n} days)`, "Success", it.ItineraryID);
    return it.ItineraryID;
  }
  const ok = (k, id, d) => p.avail?.[`${k}:${id}:${d}`] !== "Unavailable";
  const used = { a: new Set(), m: new Set() }, capA = (p.budget * A.activities) / n, capM = (p.budget * A.meals) / n / 2;
  const cost = (k, row) => itemCost(db, k, row, trav);
  const stay = pickStay(db, cat.stays.filter((s) => ok("lodging", s.AccommodationID, dates[0])), pref);
  const diets = hardDiets(pref), unconfirmed = new Set();
  if (stay) unconfirmedNeeds(attributesOf(db, "lodging", stay), pref).forEach((x) => unconfirmed.add(x));
  dates.forEach((date, di) => {
    const dp = tripPreferences(db, it, date), types = interestsOf(dp), pace = dp.TravelPace || "Moderate";
    const queue = (p.picks || []).filter((_, k) => k % n === di);
    let cursor = 0, prev = stay?.DestinationID || null; const stops = [];
    const tm = (pl) => { if (!prev) return 0; const pick = pickLegMode(db, it, availableModes(db, cat, prev, pl), prev, pl, date); return legInfo(db, prev, pl, pick?.TransportType).mins || 0; };
    const add = (k, row, start, dur) => { stops.push({ k, row, start, dur }); cursor = start + dur; prev = row.DestinationID; };
    const meal = (type, min) => {
      const all = cat.meals.filter((m) => m.MealType === type && ok("meal", m.MealID, date)), raw = all.filter((m) => mealFits(m, dp));
      if (all.length && !raw.length) { warn(`No ${type.toLowerCase()} place near ${place(db, p.destId).DestinationName} lists ${diets.join(" and ").toLowerCase()} options yet, so ${type.toLowerCase()} is left open for you to add.`); return; }
      const c = groupPrefs.length ? (filterGroupMeals(raw, groupPrefs).compatible.length ? filterGroupMeals(raw, groupPrefs).compatible : raw) : raw;
      if (!c.length) return;
      const fr = c.filter((m) => !used.m.has(m.MealID)), pool = fr.length ? fr : c, sc = (m) => (dp.PreferredMealPreference === m.Cuisine ? 1 : 0.3) + preferenceBonus(attributesOf(db, "meal", m), dp);
      pool.sort((a, b) => sc(b) - sc(a) || cost("meal", a) - cost("meal", b));
      const best = pool.find((m) => cost("meal", m) <= capM) || [...pool].sort((a, b) => cost("meal", a) - cost("meal", b))[0];
      used.m.add(best.MealID); add("meal", best, Math.max(min, cursor + tm(best.DestinationID)), R.mealMinutes);
    };
    const act = (base, latest) => {
      const c = cat.activities.filter((a) => ok("activity", a.ActivityID, date)).map((a) => {
        const s = Math.max(base, cursor + tm(a.DestinationID), toMin(a.OpeningTime || "00:00"));
        return s <= latest && s + a.Duration <= toMin(a.ClosingTime || "23:59") ? { a, s, sc: (types.includes(a.ActivityType) ? 1 : 0.2) + preferenceBonus(attributesOf(db, "activity", a), dp) } : null;
      }).filter(Boolean);
      if (!c.length) return;
      const forced = c.find((x) => queue.includes(x.a.ActivityID) && !used.a.has(x.a.ActivityID));
      const pool = c.filter((x) => !used.a.has(x.a.ActivityID)); if (!pool.length) { warn("The destination has too few unique activities to fill every time slot. Add activities in the catalog or choose stops manually."); return; }
      pool.sort((x, y) => y.sc - x.sc || cost("activity", x.a) - cost("activity", y.a));
      const best = forced || pool.find((x) => cost("activity", x.a) <= capA) || [...pool].sort((x, y) => cost("activity", x.a) - cost("activity", y.a))[0];
      used.a.add(best.a.ActivityID); add("activity", best.a, best.s, best.a.Duration);
      unconfirmedNeeds(attributesOf(db, "activity", best.a), dp).forEach((x) => unconfirmed.add(x));
    };
    meal("Breakfast", R.breakfastStart);
    if (pace !== "Relaxed") act(R.minMorning, 660);
    act(R.minAfternoon, 960);
    if (pace === "Fast-Paced") act(R.minEvening, 1080);
    meal("Dinner", R.dinnerStart);
    stops.forEach((s) => addItem(db, it.ItineraryID, date, s.k, s.row, s.start, s.start + s.dur, trav));
    if (stay && di < n - 1) addItem(db, it.ItineraryID, date, "lodging", stay, 1230, null, trav);
  });
  unconfirmed.forEach((x) => warn(`Some stops don't confirm they suit ${x}. Check each stop's details before you go.`));
  recalc(db, it.ItineraryID);
  audit(db, p.userId, "ITINERARY_GENERATED", `Generated "${p.title}" (${n} days) from ${source === "Trip" ? "this trip's answers" : "saved preferences"}`, "Success", it.ItineraryID);
  return it.ItineraryID;
}
// Cheapest possible trip (lodging every night, breakfast and dinner every day), by each listing's pricing unit.
export const minFeasible = (db, destId, n, trav) => {
  const c = catalog(db, place(db, destId).Region), mn = (a) => (a.length ? Math.min(...a) : 0), cost = (k, r) => itemCost(db, k, r, trav);
  return mn(c.stays.map((s) => cost("lodging", s))) * (n - 1) + (mn(c.meals.filter((m) => m.MealType === "Breakfast").map((m) => cost("meal", m))) + mn(c.meals.filter((m) => m.MealType === "Dinner").map((m) => cost("meal", m)))) * n;
};

// ---- Itinerary view model ----
export function viewTrip(db, itId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId); if (!it) return null;
  const dest = place(db, it.DestinationID), budget = db.trip_budget.find((b) => b.ItineraryID === itId), items = itemsOf(db, itId), cat = catalog(db, regionOf(db, it));
  const days = daysBetween(it.StartDate, it.EndDate).map((date) => routeDay(db, it, date, cat));
  return { it, dest, budget, days, totals: computeBudget(db, itId, days), fmt: (n) => money(n, budget.DisplayCurrency, budget.ExchangeRate) };
}

// ---- Traveler-controlled budget adjustment (ranked alternatives) ----
export function fitSlot(db, itId, item, alt, k) {
  const R = db.system_rule, st = toMin(item.StartTime), day = stopsOn(db, itId, item.ItemDate), idx = day.findIndex((x) => x.ItineraryItemID === item.ItineraryItemID);
  const prev = day[idx - 1], next = day[idx + 1], dur = k === "activity" ? alt.Duration : R.mealMinutes;
  const s = Math.max(st, k === "activity" ? toMin(alt.OpeningTime || "00:00") : 0), e = s + dur;
  if (k === "activity" && e > toMin(alt.ClosingTime || "23:59")) return null;
  if (prev && s < toMin(prev.EndTime) + legInfo(db, rowOf(db, prev).DestinationID, alt.DestinationID).mins) return null;
  if (next && e + legInfo(db, alt.DestinationID, rowOf(db, next).DestinationID).mins > toMin(next.StartTime)) return null;
  return { s, e, dur };
}
export function swapOptions(db, itId, itemId) {
  const item = db.itinerary_item.find((i) => i.ItineraryItemID === itemId), k = kindOf(item), cur = rowOf(db, item), it = db.itinerary.find((x) => x.ItineraryID === itId), cat = catalog(db, regionOf(db, it));
  const day = itemsOf(db, itId).filter((x) => x.ItemDate === item.ItemDate);
  const dp = tripPreferences(db, it, item.ItemDate);
  const pool = k === "activity" ? cat.activities : cat.meals.filter((m) => m.MealType === cur.MealType && mealFits(m, dp));
  return pool.filter((c) => c[IDF[k]] !== cur[IDF[k]] && !day.some((x) => x[IDF[k]] === c[IDF[k]])).map((c) => ({ row: c, fit: fitSlot(db, itId, item, c, k), name: nameOf(c, k), unit: unitOf(c, k) })).filter((o) => o.fit);
}
export function suggestAdjustments(db, itId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), R = db.system_rule, W = R.weights, pref = tripPreferences(db, it), trav = it.NumberOfTravelers, cat = catalog(db, regionOf(db, it));
  const { deficit } = computeBudget(db, itId), types = (pref.PreferredActivityType || "").split(",").filter(Boolean), out = [];
  const need = deficit > 0 ? deficit : 1;
  itemsOf(db, itId).filter((i) => i.ActivityID || i.MealID).forEach((i) => {
    const k = kindOf(i), cur = rowOf(db, i), cu = itemCost(db, k, cur, trav), day = stopsOn(db, itId, i.ItemDate), idx = day.findIndex((x) => x.ItineraryItemID === i.ItineraryItemID);
    const pv = day[idx - 1] && rowOf(db, day[idx - 1]), nx = day[idx + 1] && rowOf(db, day[idx + 1]);
    const km = (a, b) => (a && b ? legInfo(db, a.DestinationID, b.DestinationID).km : 0), before = km(pv, cur) + km(cur, nx);
    const pool = (k === "activity" ? cat.activities : cat.meals.filter((m) => m.MealType === cur.MealType && mealFits(m, tripPreferences(db, it, i.ItemDate)))).filter((c) => itemCost(db, k, c, trav) < cu && !day.some((x) => x[IDF[k]] === c[IDF[k]]));
    let best = null;
    pool.forEach((c) => {
      const fit = fitSlot(db, itId, i, c, k); if (!fit) return;
      const parts = { pref: k === "activity" ? (types.includes(c.ActivityType) ? 1 : 0.2) : pref.PreferredMealPreference === c.Cuisine ? 1 : 0.3, budget: Math.min(1, (cu - itemCost(db, k, c, trav)) / need), schedule: Math.max(0, 1 - Math.abs(fit.dur - (k === "activity" ? cur.Duration : R.mealMinutes)) / 120 - (fit.s - toMin(i.StartTime)) / 240), data: complete(db, k, c), route: 1 / (1 + Math.max(0, km(pv, c) + km(c, nx) - before) / 5) };
      const score = Object.keys(parts).reduce((s, x) => s + W[x] * parts[x], 0);
      if (!best || score > best.score) best = { id: `i${i.ItineraryItemID}`, kind: k, itemIds: [i.ItineraryItemID], fromName: nameOf(cur, k), toName: nameOf(c, k), toId: c[IDF[k]], fit, saving: cu - itemCost(db, k, c, trav), parts, score };
    });
    if (best) out.push(best);
  });
  const lodging = itemsOf(db, itId).filter((i) => i.AccommodationID);
  if (lodging.length) {
    const cur = rowOf(db, lodging[0]), acts = db.itinerary_item.filter((i) => i.ItineraryID === itId && i.ActivityID).map((i) => place(db, rowOf(db, i).DestinationID));
    let best = null;
    const night = (s) => itemCost(db, "lodging", s, trav);
    cat.stays.filter((s) => night(s) < night(cur)).forEach((s) => {
      const sp = place(db, s.DestinationID), avg = acts.length ? acts.reduce((t, a) => t + hav(sp.Latitude, sp.Longitude, a.Latitude, a.Longitude), 0) / acts.length : 0;
      const sv = (night(cur) - night(s)) * lodging.length;
      const parts = { pref: pref.PreferredAccommodationType === s.AccommodationType ? 1 : 0.4, budget: Math.min(1, sv / need), schedule: 1, data: complete(db, "lodging", s), route: 1 / (1 + avg / 5) };
      const score = Object.keys(parts).reduce((t, x) => t + W[x] * parts[x], 0);
      if (!best || score > best.score) best = { id: "lodging", kind: "lodging", itemIds: lodging.map((l) => l.ItineraryItemID), fromName: cur.AccommodationName, toName: s.AccommodationName, toId: s.AccommodationID, saving: sv, parts, score, nights: true };
    });
    if (best) out.push(best);
  }
  out.sort((a, b) => b.score - a.score);
  let left = deficit; out.forEach((s) => { s.preselected = left > 0; if (left > 0) left -= s.saving; });
  return out;
}
export function applyAdjustments(db, itId, sugs) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  sugs.forEach((s) => {
    s.itemIds.forEach((id) => {
      const i = db.itinerary_item.find((x) => x.ItineraryItemID === id); if (!i) return;
      if (s.kind === "lodging") i.AccommodationID = s.toId;
      else { i[IDF[s.kind]] = s.toId; i.StartTime = toTime(s.fit.s); i.EndTime = toTime(s.fit.e); }
      i.ItemStatus = "Adjusted";
    });
  });
  recalc(db, itId);
  audit(db, it.UserID, "BUDGET_ADJUSTED", `Accepted ${sugs.length} adjustment(s) on "${it.ItineraryName}"`, "Success", itId);
}
export function swapItem(db, itId, itemId, toId) {
  const item = db.itinerary_item.find((i) => i.ItineraryItemID === itemId), k = kindOf(item), alt = db[TBL[k]].find((r) => r[IDF[k]] === toId), fit = fitSlot(db, itId, item, alt, k);
  if (!fit) return "That option doesn't fit the schedule.";
  item[IDF[k]] = toId; item.StartTime = toTime(fit.s); item.EndTime = toTime(fit.e); item.ItemStatus = "Adjusted";
  recalc(db, itId); return null;
}
// Traveler sets their own start time / length for a stop. Keeps opening hours and leaves travel time to the neighbours.
export function retimeItem(db, itId, itemId, start, duration) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  const item = db.itinerary_item.find((i) => i.ItineraryItemID === itemId); if (!item) return "That stop no longer exists.";
  if (!/^\d{1,2}:\d{2}$/.test(String(start || ""))) return "Enter a start time.";
  const s = toMin(start), dur = Math.round(Number(duration)), e = s + dur;
  if (!Number.isFinite(dur) || dur < 15 || dur > 600) return "Length must be between 15 minutes and 10 hours.";
  if (s < 300 || e > 1410) return "Stops must start after 5:00 AM and end by 11:30 PM.";
  const k = kindOf(item), row = rowOf(db, item);
  if (k === "activity" && row) {
    if (row.OpeningTime && s < toMin(row.OpeningTime)) return `${row.ActivityName} opens at ${fT(row.OpeningTime)}.`;
    if (row.ClosingTime && e > toMin(row.ClosingTime)) return `${row.ActivityName} closes at ${fT(row.ClosingTime)}.`;
  }
  const others = stopsOn(db, itId, item.ItemDate).filter((x) => x.ItineraryItemID !== itemId);
  for (const x of others) {
    const A = toMin(x.StartTime), B = toMin(x.EndTime), xr = rowOf(db, x), gap = row && xr ? legInfo(db, (B <= s ? xr : row).DestinationID, (B <= s ? row : xr).DestinationID).mins || 0 : 0;
    if (s < B + (B <= s ? gap : 0) && e + (A >= e ? gap : 0) > A) return `That overlaps ${nameOf(xr, kindOf(x)) || "another stop"} (${fT(x.StartTime)}–${fT(x.EndTime)}), including travel time.`;
  }
  item.StartTime = toTime(s); item.EndTime = toTime(e); item.ItemStatus = item.ItemStatus === "Planned" ? "Adjusted" : item.ItemStatus;
  recalc(db, itId); return null;
}
export function addActivity(db, itId, date, actId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), R = db.system_rule, a = db.activity.find((x) => x.ActivityID === actId), day = stopsOn(db, itId, date);
  for (const base of [R.minMorning, R.minAfternoon, R.minEvening, 600, 840, 960, 1200]) {
    const s = Math.max(base, toMin(a.OpeningTime || "00:00")), e = s + a.Duration;
    if (e > toMin(a.ClosingTime || "23:59")) continue;
    const clash = day.some((x) => { const A = toMin(x.StartTime), B = toMin(x.EndTime), r = rowOf(db, x); return s < B + (B <= s ? legInfo(db, r.DestinationID, a.DestinationID).mins || 0 : 0) && e + (A >= e ? legInfo(db, a.DestinationID, r.DestinationID).mins || 0 : 0) > A; });
    if (clash) continue;
    addItem(db, itId, date, "activity", a, s, e, it.NumberOfTravelers); recalc(db, itId); return null;
  }
  return "No free time slot fits this activity's opening hours on that day.";
}
export function removeItem(db, itId, itemId) { db.itinerary_item = db.itinerary_item.filter((i) => i.ItineraryItemID !== itemId); recalc(db, itId); }
export function updateTrip(db, itId, v) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), b = db.trip_budget.find((x) => x.ItineraryID === itId), A = db.system_rule.alloc;
  if (!Number.isInteger(v.trav) || v.trav < 1 || (v.trav !== it.NumberOfTravelers && v.trav > travelerLimit(db.system_rule))) return "Traveler count is outside the allowed range.";
  it.ItineraryName = v.title; it.NumberOfTravelers = v.trav; b.TotalBudget = v.budget; Object.assign(b, allocate(v.budget, A));
  if (v.cur !== b.DisplayCurrency) { b.DisplayCurrency = v.cur; b.ExchangeRate = CURS[v.cur].r; }
  recalc(db, itId); audit(db, it.UserID, "ITINERARY_UPDATED", `Updated trip details for "${v.title}"`, "Success", itId);
}
// Estimated cost of a trip to a destination (a city or area). A single place never gets one: its own
// listings carry their own prices (QA review 3.3, the San Sebastian Cathedral example).
export function destinationEstimate(db, dest, opts = {}) {
  if (!dest || !isDestination(dest)) return null;
  return tripEstimate(catalog(db, dest.Region), { days: 3, travelers: 2, rules: db.system_rule, ...opts });
}
// Kept for older callers. Returns the same estimate for the region's destination, with avg as the total.
export function benchmark(db, region) {
  const dest = travelerCatalog(db).destinations.find((d) => d.Region === region), e = dest && destinationEstimate(db, dest);
  const c = catalog(db, region), avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  return { avg: e ? e.total : 0, estimate: e, rating: avg(c.stays.map((s) => Number(s.Rating) || 0)) };
}
export const isMain = (d) => isDestination(d);
export const mainDestinations = (db) => travelerCatalog(db).destinations;
export const destinationOf = (db, recordOrId) => destinationFor(db, recordOrId);
export const activeActivities = (db) => travelerCatalog(db).activities;
// ---- Extended BITIPS Engine Helpers (Phases 3-4) ----
import { NEGROS_OCCIDENTAL_LGUS } from "@/lib/consts";

export function isValidNegrosOccidentalPlace(d) {
  if (!d) return false;
  if (d.Province && d.Province !== "Negros Occidental") return false;
  if (d.City && !NEGROS_OCCIDENTAL_LGUS.includes(d.City)) return false;
  if (/basay/i.test(d.DestinationName || "") || /basay/i.test(d.City || "")) return false;
  return true;
}

/**
 * Confidence-aware ranking score: prevents a single 5-star review from
 * outranking well-reviewed listings.
 */
export function confidenceWeightedScore(avgRating, reviewCount, priorMean = 3.8, minConfidenceVotes = 5) {
  const n = Math.max(0, Number(reviewCount) || 0);
  const r = Number(avgRating) || priorMean;
  return (n / (n + minConfidenceVotes)) * r + (minConfidenceVotes / (n + minConfidenceVotes)) * priorMean;
}

/**
 * Partially regenerates a single day's activities/meals without wiping other days,
 * then recalculates routes, schedules, and budget.
 */
export function regenerateDay(db, itId, targetDate, overrides = {}) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId);
  if (!it) return { ok: false, error: "Itinerary not found." };
  const R = db.system_rule, region = regionOf(db, it), cat = catalog(db, region);
  const effPref = resolvePreferences(tripPreferences(db, it, targetDate), overrides.trip, overrides.day);
  const types = interestsOf(effPref);
  const pace = effPref.TravelPace || "Moderate";

  // Preserve lodging & completed/in-progress items on targetDate; replace only Planned/Adjusted activities & meals
  db.itinerary_item = db.itinerary_item.filter(
    (i) => !(i.ItineraryID === itId && i.ItemDate === targetDate && (i.ActivityID || i.MealID) && ["Planned", "Adjusted"].includes(i.ItemStatus))
  );

  const usedOtherDays = new Set(itemsOf(db, itId).filter((i) => i.ActivityID).map((i) => i.ActivityID));
  const trav = it.NumberOfTravelers || 1;
  let cursor = 0, prev = null;
  const tm = (pl) => (prev ? legInfo(db, prev, pl).mins : 0);

  const pickMeal = (type, min) => {
    const pool = cat.meals.filter((m) => m.MealType === type && mealFits(m, effPref));
    if (!pool.length) return;
    pool.sort((a, b) => (effPref.PreferredMealPreference === b.Cuisine ? 1 : 0) - (effPref.PreferredMealPreference === a.Cuisine ? 1 : 0) || itemCost(db, "meal", a, trav) - itemCost(db, "meal", b, trav));
    const chosen = pool[0];
    const start = Math.max(min, cursor + tm(chosen.DestinationID));
    addItem(db, itId, targetDate, "meal", chosen, start, start + R.mealMinutes, trav);
    cursor = start + R.mealMinutes; prev = chosen.DestinationID;
  };

  const pickAct = (base, latest) => {
    const pool = cat.activities.filter((a) => !usedOtherDays.has(a.ActivityID)).map((a) => {
      const s = Math.max(base, cursor + tm(a.DestinationID), toMin(a.OpeningTime || "00:00"));
      return s <= latest && s + a.Duration <= toMin(a.ClosingTime || "23:59") ? { a, s, sc: (types.includes(a.ActivityType) ? 1 : 0.2) + preferenceBonus(attributesOf(db, "activity", a), effPref) } : null;
    }).filter(Boolean);
    if (!pool.length) return;
    pool.sort((x, y) => y.sc - x.sc || itemCost(db, "activity", x.a, trav) - itemCost(db, "activity", y.a, trav));
    const chosen = pool[0];
    usedOtherDays.add(chosen.a.ActivityID);
    addItem(db, itId, targetDate, "activity", chosen.a, chosen.s, chosen.s + chosen.a.Duration, trav);
    cursor = chosen.s + chosen.a.Duration; prev = chosen.a.DestinationID;
  };

  pickMeal("Breakfast", R.breakfastStart);
  if (pace !== "Relaxed") pickAct(R.minMorning, 660);
  pickAct(R.minAfternoon, 960);
  if (pace === "Fast-Paced") pickAct(R.minEvening, 1080);
  pickMeal("Dinner", R.dinnerStart);

  recalc(db, itId);
  audit(db, it.UserID, "DAY_REGENERATED", `Regenerated ${targetDate} on "${it.ItineraryName}"`, "Success", itId);
  return { ok: true };
}
