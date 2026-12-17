// Rule-based itinerary engine: Processes 3.0 (budget), 4.0 (generation / adjustment), 5.0 (routes).
import { insert, now, audit } from "@/lib/db";
import { CURS, RULES0, travelerLimit } from "@/lib/consts";
import { filterGroupMeals } from "@/lib/group";
import { costFor, priceOf, tripEstimate } from "@/lib/pricing";
import { dedupe, destinationFor, hasPrice, isDestination, isLodging, regionCatalog, travelerCatalog } from "@/lib/catalog";
import { dayCatalog, destKey, estimateCatalog, normalizeDayPlan, normalizeTargets, rememberPlace, targetCatalog, targetLabel, targetMatches, targetsForDay, tripTargetLabels, tripTargetKeys, targetForPlace } from "@/lib/day-destinations";
import { attributesOf, reviewStats } from "@/lib/attributes";
import { hardDiets, interestsOf, mealFits, preferenceBonus, resolvePreferences, tripFields, dayFields, tripPreferences, unconfirmedNeeds } from "@/lib/preferences";
export { dedupe, hasPrice, isLodging, resolvePreferences, tripPreferences };

export const TBL = { activity: "activity", meal: "meal_option", lodging: "accommodation", transport: "transport_option" };
export const IDF = { activity: "ActivityID", meal: "MealID", lodging: "AccommodationID", transport: "TransportID" };
export const toMin = (t) => { if (t == null || t === "") return NaN; if (typeof t === "number") return t; const [h, m] = String(t).split(":"); return +h * 60 + +m; };
export const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const fT = (t) => { const m = toMin(t), h = Math.floor(m / 60); return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const fD = (m) => (m >= 60 ? Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "") : m + "m");
// PHP and JPY show whole units; USD and EUR keep cents so small amounts stay meaningful (PHP 50 = $0.88, not $1).
export const money = (n, cur = "PHP", rate = 1) => { const c = CURS[cur] || CURS.PHP, v = Number(n) * rate; if (!Number.isFinite(v)) return c.s + "0"; const dec = cur === "USD" || cur === "EUR" || (cur === "PHP" && Math.abs(v - Math.round(v)) > 0.00001) ? 2 : 0; return c.s + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
export const pesoPdf = (n) => "PHP " + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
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
  const boat = a.Accessibility === "Boat" || b.Accessibility === "Boat" || ((a.City==="Siquijor") !== (b.City==="Siquijor"));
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
// Local fares are valid in their own city only. Cross-city catalog services must
// match the actual direction (never assume the reverse route exists).
export const localTransports = (cat) => cat.transports.filter(t => t.TransportLevel !== "Inter-City" && !["Archived","Unavailable"].includes(t.AvailabilityStatus));
const routeStops = (r) => String(r.RouteStops || "").split(",").filter(Boolean).map(Number);
const normalizeCity = (s) => String(s || "").trim().toLowerCase();
export function legOptions(db, cat, aId, bId, date = null) {
  const pa = place(db, aId), pb = place(db, bId);
  if (!pa || !pb || !pa.City || !pb.City) return [];
  const available = (t) => !["Archived","Unavailable"].includes(t.AvailabilityStatus) && (!date || !(db.availability||[]).some(a => a.TransportID===t.TransportID && a.AvailabilityDate===date && a.AvailabilityStatus==="Unavailable"));
  const all=cat.transports.filter(available), local=localTransports({transports:all}).filter(t=>t.TransportType!=="Boat");
  const town = (city) => {
    const rows = local.filter(t=>normalizeCity(place(db,t.DestinationID)?.City)===normalizeCity(city)), m=new Map();
    const routes=rows.filter(t=>t.TransportType==="Jeepney"&&t.RouteStops);
    rows.forEach(t=>{if(!(t.TransportType==="Jeepney"&&routes.length)&&!m.has(t.TransportType))m.set(t.TransportType,t);});
    const r=routes.find((x)=>routeStops(x).includes(aId) && routeStops(x).includes(bId)); if(r)m.set("Jeepney",r);
    return m;
  };
  const A=town(pa.City);
  if(normalizeCity(pa.City)===normalizeCity(pb.City))return [...A.values()];
  const B=town(pb.City), t=A.get("Taxi"), services=all.filter(r=>r.TransportLevel==="Inter-City"&&normalizeCity(r.OriginCity)===normalizeCity(pa.City)&&normalizeCity(r.DestinationCity)===normalizeCity(pb.City));
  // Prefer a priced option if multiple operators list the same mode.
  const modes=new Map((t && B.has("Taxi") ? [t] : []).map(r=>[r.TransportType,r]));
  services.sort((a,b)=>(a.Fare==null)-(b.Fare==null)||Number(a.Fare||0)-Number(b.Fare||0)).forEach(r=>{if(!modes.has(r.TransportType))modes.set(r.TransportType,r);});
  return [...modes.values()];
}
export const legKey = (aId, bId) => `${aId}-${bId}`;
const visitKey = (date, a, b) => `${date}:${a.key}>${b.key}`;
// Self-arranged modes are not fake catalog providers. Walking is free; private-car expense is
// unknown unless an administrator maintains a priced Car option. Never auto-select an unknown fare.
function availableModes(db, cat, aId, bId, date = null) {
  const L = legInfo(db, aId, bId);
  if (L.same) return [];
  const rows = legOptions(db, cat, aId, bId, date);
  if (L.boat) return rows.filter(r=>r.TransportType==="Boat");
  if (L.missing) return rows.filter(r=>r.TransportLevel==="Inter-City"&&Number(r.EstimatedDuration)>0);
  const modes = rows.filter(r=>r.TransportType!=="Boat");
  if (!modes.some(r=>r.TransportType==="Walk") && L.km <= 3) modes.push({ TransportType:"Walk", PricingUnit:"Free", Fare:0, ProviderName:"Self-arranged; check pedestrian access" });
  if (!modes.some(r=>r.TransportType==="Car")) modes.push({ TransportType:"Car", PricingUnit:"PerTrip", Fare:null, ProviderName:"Private car / self-arranged; fuel and parking not included" });
  return modes;
}
// A catalog service duration is a terminal-to-terminal estimate, not a door-to-door promise.
function modeInfo(db,aId,bId,row) {
  const L=legInfo(db,aId,bId,row?.TransportType), service=Number(row?.EstimatedDuration);
  if(row?.TransportLevel==="Inter-City") return {...L, mins:service>0?Math.max(L.mins||0,Math.ceil(service)):L.mins, partial:true};
  return L;
}
function chosenTravel(db,it,date,a,b,key=null) {
  if(!a||!b)return {km:0,mins:0,same:true};
  const opts=availableModes(db,travelerCatalog(db).plannable,a,b,date), row=pickLegMode(db,it,opts,a,b,date,key);
  return modeInfo(db,a,b,row);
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
export function routeDay(db, it, date, cat = travelerCatalog(db).plannable) {
  const dates = daysBetween(it.StartDate, it.EndDate), idx = dates.indexOf(date), items = itemsOf(db, it.ItineraryID);
  const night = (d) => items.find((i) => i.ItemDate === d && i.AccommodationID);
  const lodge=night(date), targets=targetsForDay(db,it,date);
  const stay=visit(db,lodge,"night","return");
  const stops=stopsOn(db,it.ItineraryID,date).map(i=>visit(db,i,String(i.ItineraryItemID))).filter(Boolean);
  let start=null;
  if(idx===0 && lodge && (!targets[0]||targetMatches(db,targets[0],stay?.pl)))start=visit(db,lodge,"base","start");
  if(idx>0){
    // No lodging? Carry the previous day's actual final stop into today's route.
    for(let i=idx-1;i>=0&&!start;i--){
      const overnight=night(dates[i]), last=stopsOn(db,it.ItineraryID,dates[i]).at(-1);
      start=overnight?visit(db,overnight,"base","start"):last?visit(db,last,"prior","previous"):null;
    }
  }
  const routeStops=[...(start?[start]:[]),...stops,...(stay&&(stops.length||!start||start.pl.DestinationID!==stay.pl.DestinationID)?[stay]:[])];
  const legs = [];
  for (let k = 1; k < routeStops.length; k++) {
    const a = routeStops[k - 1], b = routeStops[k], aId = a.pl.DestinationID, bId = b.pl.DestinationID, key = visitKey(date, a, b);
    const opts = availableModes(db, cat, aId, bId, date);
    const chosen = pickLegMode(db, it, opts, aId, bId, date, key);
    const L = modeInfo(db, aId, bId, chosen);
    const options = opts.map((row) => ({ type: row.TransportType, row, ...costFor(row, "transport", it.NumberOfTravelers, db.system_rule), mins: modeInfo(db, aId, bId, row).mins }));
    const fare = chosen && costFor(chosen, "transport", it.NumberOfTravelers, db.system_rule);
    const depart = a.role !== "visit" ? (b.role === "visit" && L.mins != null ? Math.max(0, toMin(b.item.StartTime) - L.mins) : 0) : toMin(a.item.EndTime);
    const arrive = b.role === "return" ? Math.max(toMin(b.item.StartTime), depart + (L.mins || 0)) : toMin(b.item.StartTime);
    legs.push({ from: k - 1, to: k, fromId: aId, toId: bId, key, date, ...L, cost: fare?.cost || 0, known: !!L.same || !!fare?.known, mode: chosen?.TransportType || null, row: chosen, options, depart, arrive, conflict: L.mins != null && (depart + L.mins > arrive || depart + L.mins >= 1440) });
  }
  return { date, stops, routeStops, legs, stay, start, targets, targetLabels: targets.map(k=>targetLabel(db,k)), unvisitedTargets: targets.filter(k=>!stops.some(s=>targetMatches(db,k,s.pl))&&!targetMatches(db,k,stay?.pl)) };
}

// Rebuild only transport/route snapshots, exactly once per priced leg. Self-arranged walking
// needs no fake transport record, and unpriced/unknown legs are explicitly marked as such.
export function rebuildRoutes(db, itId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), cat = travelerCatalog(db).plannable;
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
  return { ...Object.fromEntries(Object.entries(c).map(([k,v]) => [k,v/100])), other: 0, contingency: Number(b.OtherBudget) || 0, sum: sum/100, deficit: -balance/100, remaining: balance/100, unknownItems, unknownLegs: legs.filter((g) => !g.known || g.partial).length, budget: b };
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
    if (g.same) return;
    if (!g.options.length) { all++; unknown++; return; }
    all++;
    const hit = g.options.find((o) => o.type === type), pick = hit || [...g.options].filter((o) => o.known).sort((a, b) => a.cost - b.cost)[0];
    if (hit) rides++;
    if (pick?.known) total += pick.cost; if (!pick?.known || pick?.row?.TransportLevel==="Inter-City") unknown++;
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
  const R=db.system_rule,A=R.alloc,dates=daysBetween(p.start,p.end),n=dates.length,trav=p.trav,rate=CURS[p.cur]?.r||1;
  if(!Number.isInteger(trav)||trav<1||trav>travelerLimit(R)) throw new Error("Traveler count is outside the allowed range.");
  if(!n||n>R.maxDays||!place(db,p.destId))throw new Error("Select a valid trip date range and reference destination.");
  const dayDestinations=normalizeDayPlan(db,p.dayDestinations,dates,destKey(p.destId));
  const source = p.planningMode === "Manual" ? "Manual" : p.prefSource === "Trip" ? "Trip" : "Profile";
  const it = insert(db, "itinerary", { UserID: p.userId, DestinationID: p.destId, ItineraryName: p.title, StartDate: p.start, EndDate: p.end, NumberOfDays: n, Status: "Draft", PlanningMode: p.planningMode || "Automatic", PreferenceSource: source, TripPreferences: { ...(source==="Trip"?tripFields(p.tripPrefs||{}):{}), DayDestinations:dayDestinations }, IsGroupTrip: !!p.isGroupTrip, CreatedAt: now(), UpdatedAt: now(), Origin: p.origin, NumberOfTravelers: trav });
  if (source === "Trip") Object.entries(p.dayPrefs || {}).forEach(([date, o]) => { const f = dayFields(o); if (dates.includes(date) && Object.keys(f).length) insert(db, "trip_day_preference", { ItineraryID: it.ItineraryID, TripDate: date, OverridePreferences: f, AppliesToWholeTrip: false }); });
  const pref = tripPreferences(db, it), warn = (m) => { if (Array.isArray(p.warnings) && !p.warnings.includes(m)) p.warnings.push(m); };
  const r0 = (x) => Math.round(x);
  insert(db, "trip_budget", { ItineraryID: it.ItineraryID, TotalBudget: p.budget, ...allocate(p.budget, A), BudgetStatus: "Within Budget", CreatedAt: now(), UpdatedAt: now(), DisplayCurrency: p.cur, ExchangeRate: rate });
  const groupPrefs = [];
  if (Array.isArray(p.travelers) && p.travelers.length) {
    p.travelers.slice(0,trav).forEach((t, idx) => {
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
  const used=new Set();
  dates.forEach((date,di)=>{
    const result=planDay(db,it,date,{used,avail:p.avail,picks:p.picks,warn,groupPrefs,replaceLodging:true});
    result.warnings.forEach(warn);
  });
  recalc(db, it.ItineraryID);
  audit(db, p.userId, "ITINERARY_GENERATED", `Generated "${p.title}" (${n} days) from ${source === "Trip" ? "this trip's answers" : "saved preferences"}`, "Success", it.ItineraryID);
  return it.ItineraryID;
}
// Cheapest possible trip (lodging every night, breakfast and dinner every day), by each listing's pricing unit.
export const minFeasible=(db,destId,n,trav,dayDestinations=null,dates=null)=>{
  const days=dates||Array.from({length:n},(_,i)=>String(i)), mn=a=>a.length?Math.min(...a):0, cost=(k,r)=>itemCost(db,k,r,trav);
  return days.reduce((sum,date,i)=>{
    const keys=dayDestinations?.[date]?.length?dayDestinations[date]:[destKey(destId)],c=targetCatalog(db,keys);
    return sum+(i<days.length-1?mn(c.stays.map(s=>cost("lodging",s))):0)+mn(c.meals.filter(m=>m.MealType==="Breakfast").map(m=>cost("meal",m)))+mn(c.meals.filter(m=>m.MealType==="Dinner").map(m=>cost("meal",m)));
  },0);
};

// ---- Itinerary view model ----
export function viewTrip(db, itId) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId); if (!it) return null;
  const dest = place(db, it.DestinationID), budget = db.trip_budget.find((b) => b.ItineraryID === itId), cat = travelerCatalog(db).plannable;
  if (!dest || !budget || !daysBetween(it.StartDate,it.EndDate).length) return null;
  const days = daysBetween(it.StartDate, it.EndDate).map((date) => routeDay(db, it, date, cat));
  return { it, dest, destinations:tripTargetLabels(db,it), budget, days, totals: computeBudget(db, itId, days), fmt: (n) => money(n, budget.DisplayCurrency, budget.ExchangeRate) };
}

// ---- Traveler-controlled budget adjustment (ranked alternatives) ----
const editable=(i)=>i&&!["Completed","In progress","Skipped","Cancelled"].includes(i.ItemStatus);
const dateInTrip=(it,date)=>!!it&&date>=it.StartDate&&date<=it.EndDate&&daysBetween(it.StartDate,it.EndDate).includes(date);
const cachedUnavailable=(db,kind,id,date)=>kind!=="meal"&&(db.availability||[]).some(a=>a[IDF[kind]]===id&&a.AvailabilityDate===date&&a.AvailabilityStatus==="Unavailable");
const groupFor=(db,itId)=>(db.trip_traveler||[]).filter(t=>t.ItineraryID===itId).map(t=>({...((db.traveler_preference||[]).find(p=>p.TravelerID===t.TravelerID)||{}),TravelerName:t.TravelerName}));
function mealAllowed(db,it,date,row,pref=tripPreferences(db,it,date)){
  return mealFits(row,pref)&&filterGroupMeals([row],groupFor(db,it.ItineraryID)).compatible.length===1;
}
function listingAllowed(db,it,date,k,row){
  if(!row||!dateInTrip(it,date)||cachedUnavailable(db,k,row[IDF[k]],date))return false;
  const c=travelerCatalog(db).plannable, rows=k==="activity"?c.activities:k==="meal"?c.meals:c.stays;
  return rows.some(r=>r[IDF[k]]===row[IDF[k]])&&(k!=="meal"||mealAllowed(db,it,date,row));
}
function timeGap(db,it,date,a,b){
  const existing=routeDay(db,it,date).legs.find(g=>g.fromId===a&&g.toId===b);
  const L=chosenTravel(db,it,date,a,b,existing?.key);
  return L.mins==null?null:L.mins;
}
function fitsVisit(db,it,date,row,k,start,end,ignoreId=null){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<300||end>1410||end<=start)return false;
  if(k==="activity"&&(start<toMin(row.OpeningTime||"00:00")||end>toMin(row.ClosingTime||"23:59")))return false;
  const others=stopsOn(db,it.ItineraryID,date).filter(x=>x.ItineraryItemID!==ignoreId);
  // Check only nearest neighbours, not each earlier or later stop.
  if(others.some(x=>start<toMin(x.EndTime)&&end>toMin(x.StartTime)))return false;
  const prev=others.filter(x=>toMin(x.EndTime)<=start).at(-1), next=others.find(x=>toMin(x.StartTime)>=end);
  const before=prev?timeGap(db,it,date,rowOf(db,prev)?.DestinationID,row.DestinationID):0, after=next?timeGap(db,it,date,row.DestinationID,rowOf(db,next)?.DestinationID):0;
  if(prev&&(before==null||toMin(prev.EndTime)+before>start))return false;
  if(next&&(after==null||end+after>toMin(next.StartTime)))return false;
  return true;
}
export function fitSlot(db,itId,item,alt,k){
  const it=db.itinerary.find(x=>x.ItineraryID===itId);
  if(!editable(item)||item.ItineraryID!==itId||!listingAllowed(db,it,item.ItemDate,k,alt))return null;
  const dur=k==="activity"?Number(alt.Duration):Number(db.system_rule.mealMinutes);
  const start=Math.max(toMin(item.StartTime),k==="activity"?toMin(alt.OpeningTime||"00:00"):0),end=start+dur;
  return fitsVisit(db,it,item.ItemDate,alt,k,start,end,item.ItineraryItemID)?{s:start,e:end,dur}:null;
}
export function swapOptions(db, itId, itemId) {
  const item = db.itinerary_item.find((i) => i.ItineraryItemID === itemId), k = kindOf(item), cur = rowOf(db, item), it = db.itinerary.find((x) => x.ItineraryID === itId), cat = travelerCatalog(db).plannable;
  const day = itemsOf(db, itId).filter((x) => x.ItemDate === item.ItemDate);
  const dp = tripPreferences(db, it, item.ItemDate);
  const pool = k === "activity" ? cat.activities : cat.meals.filter((m) => m.MealType === cur.MealType && mealFits(m, dp));
  return pool.filter((c) => c[IDF[k]] !== cur[IDF[k]] && !day.some((x) => x[IDF[k]] === c[IDF[k]])).map((c) => ({ row: c, fit: fitSlot(db, itId, item, c, k), name: nameOf(c, k), unit: unitOf(c, k) })).filter((o) => o.fit);
}
const adjustmentCopy=db=>({...db,itinerary:structuredClone(db.itinerary),trip_budget:structuredClone(db.trip_budget),itinerary_item:structuredClone(db.itinerary_item),route:structuredClone(db.route||[]),audit_log:structuredClone(db.audit_log||[])});
function applyOneAdjustment(db,itId,s){
  const i=db.itinerary_item.find(x=>x.ItineraryItemID===s.itemIds[0]&&x.ItineraryID===itId);
  if(!i||!editable(i)||kindOf(i)!==s.kind)return "That stop can no longer be changed.";
  if(s.kind!=="lodging")return swapItem(db,itId,i.ItineraryItemID,s.toId);
  const row=db.accommodation.find(r=>r.AccommodationID===s.toId),it=db.itinerary.find(x=>x.ItineraryID===itId);
  if(!listingAllowed(db,it,i.ItemDate,"lodging",row))return "Lodging is unavailable.";
  i.AccommodationID=s.toId;i.ItemStatus="Adjusted";rememberPlace(db,it,i.ItemDate,row.DestinationID);recalc(db,itId);return null;
}
export function previewAdjustments(db,itId,sugs){
  const copy=adjustmentCopy(db),before=computeBudget(db,itId);
  for(const s of sugs){const error=applyOneAdjustment(copy,itId,s);if(error)return {error};}
  const after=computeBudget(copy,itId);
  const conflicts=daysBetween(copy.itinerary.find(i=>i.ItineraryID===itId).StartDate,copy.itinerary.find(i=>i.ItineraryID===itId).EndDate).flatMap(date=>routeDay(copy,copy.itinerary.find(i=>i.ItineraryID===itId),date).legs).filter(g=>g.conflict);
  if(conflicts.length)return {error:"Selected changes conflict with travel time. Try fewer adjustments."};
  if(after.unknownLegs>before.unknownLegs||after.unknownItems>before.unknownItems)return {error:"Selected changes introduce unpriced costs."};
  return {saving:before.sum-after.sum,totals:after};
}
export function suggestAdjustments(db,itId){
  const it=db.itinerary.find(x=>x.ItineraryID===itId),trav=it.NumberOfTravelers,before=computeBudget(db,itId),out=[];
  for(const i of itemsOf(db,itId).filter(x=>editable(x)&&(x.ActivityID||x.MealID||x.AccommodationID))){
    const k=kindOf(i),cur=rowOf(db,i),cat=dayCatalog(db,it,i.ItemDate),pref=tripPreferences(db,it,i.ItemDate);
    if(!cur)continue;
    const pool=k==="lodging"?cat.stays:k==="meal"?cat.meals.filter(r=>r.MealType===cur.MealType&&mealFits(r,pref)):cat.activities;
    let best=null;
    for(const row of pool){
      if(row[IDF[k]]===cur[IDF[k]]||itemCost(db,k,row,trav)>=itemCost(db,k,cur,trav))continue;
      if(k==="lodging"&&!listingAllowed(db,it,i.ItemDate,k,row))continue;
      const fit=k==="lodging"?null:fitSlot(db,itId,i,row,k);if(k!=="lodging"&&!fit)continue;
      const s={id:"i"+i.ItineraryItemID,kind:k,itemIds:[i.ItineraryItemID],fromName:nameOf(cur,k),toName:nameOf(row,k),toId:row[IDF[k]],fit,nights:k==="lodging",date:i.ItemDate};
      const p=previewAdjustments(db,itId,[s]);if(p.error||p.saving<=0)continue;
      s.saving=p.saving;s.parts={budget:Math.min(1,p.saving/Math.max(1,before.deficit)),pref:preferenceBonus(attributesOf(db,k,row),pref),schedule:1,data:complete(db,k,row),route:1};s.score=s.parts.budget;
      if(!best||s.saving>best.saving)best=s;
    }
    if(best)out.push(best);
  }
  out.sort((a,b)=>b.saving-a.saving);
  const selected=[];for(const s of out){const p=previewAdjustments(db,itId,[...selected,s]);s.preselected=!p.error&&p.saving>0&&(!selected.length||previewAdjustments(db,itId,selected).saving<before.deficit);if(s.preselected)selected.push(s);}
  return out;
}
export function applyAdjustments(db,itId,sugs){
  const preview=previewAdjustments(db,itId,sugs);
  if(preview.error)return preview.error;
  for(const s of sugs){const e=applyOneAdjustment(db,itId,s);if(e)return e;}
  const it=db.itinerary.find(x=>x.ItineraryID===itId);audit(db,it.UserID,"BUDGET_ADJUSTED",`Accepted ${sugs.length} adjustment(s) on "${it.ItineraryName}"`,"Success",itId);return null;
}
export function swapItem(db, itId, itemId, toId) {
  const item = db.itinerary_item.find((i) => i.ItineraryItemID === itemId); if(!item||item.ItineraryID!==itId||!editable(item))return "That stop cannot be changed."; const k = kindOf(item), alt = db[TBL[k]].find((r) => r[IDF[k]] === toId), fit = fitSlot(db, itId, item, alt, k);
  if (!fit) return "That option doesn't fit the schedule.";
  item[IDF[k]] = toId; item.StartTime = toTime(fit.s); item.EndTime = toTime(fit.e); item.ItemStatus = "Adjusted";
  rememberPlace(db,db.itinerary.find(x=>x.ItineraryID===itId),item.ItemDate,alt.DestinationID);
  recalc(db, itId); return null;
}
// Traveler sets their own start time / length for a stop. Keeps opening hours and leaves travel time to the neighbours.
export function retimeItem(db,itId,itemId,start,duration){
  const it=db.itinerary.find(x=>x.ItineraryID===itId),item=db.itinerary_item.find(i=>i.ItineraryItemID===itemId);
  if(!item||item.ItineraryID!==itId||!editable(item))return "That stop cannot be changed.";
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(start||"")))return "Enter a valid start time.";
  const s=toMin(start),dur=Math.round(Number(duration)),e=s+dur,k=kindOf(item),row=rowOf(db,item);
  if(!Number.isFinite(dur)||dur<15||dur>600)return "Length must be between 15 minutes and 10 hours.";
  if(!row||!fitsVisit(db,it,item.ItemDate,row,k,s,e,itemId))return "That time conflicts with another stop, travel time, or opening hours.";
  item.StartTime=toTime(s);item.EndTime=toTime(e);item.ItemStatus="Adjusted";recalc(db,itId);return null;
}
export function addStop(db,itId,date,kind,id,start=null){
  const it=db.itinerary.find(x=>x.ItineraryID===itId);
  if(!["activity","meal"].includes(kind)||!dateInTrip(it,date))return "Choose a valid day and listing.";
  const row=db[TBL[kind]].find(r=>r[IDF[kind]]===id),dur=kind==="activity"?Number(row?.Duration):Number(db.system_rule.mealMinutes);
  if(!listingAllowed(db,it,date,kind,row))return "This listing is unavailable or does not meet your group's dietary requirements.";
  if(stopsOn(db,itId,date).some(i=>i[IDF[kind]]===id))return "That stop is already scheduled on this day.";
  const opening=kind==="activity"?Math.max(300,toMin(row.OpeningTime||"00:00")):300;
  const preferred=kind==="meal"?(row.MealType==="Breakfast"?480:row.MealType==="Lunch"?720:1110):Number(db.system_rule.minMorning);
  const candidates=start!=null?[/^([01]\d|2[0-3]):[0-5]\d$/.test(start)?toMin(start):NaN]:[preferred,...Array.from({length:76},(_,i)=>300+i*15)];
  for(const t of candidates){
    const s=start!=null?t:Math.max(opening,t),e=s+dur;
    if(!fitsVisit(db,it,date,row,kind,s,e))continue;
    addItem(db,itId,date,kind,row,s,e,it.NumberOfTravelers);rememberPlace(db,it,date,row.DestinationID);recalc(db,itId);return null;
  }
  return "No time slot fits opening hours and travel time. Change the schedule or select another day.";
}
export const addActivity=(db,itId,date,id,start=null)=>addStop(db,itId,date,"activity",id,start);
export function removeItem(db,itId,itemId){
  const i=db.itinerary_item.find(x=>x.ItineraryItemID===itemId&&x.ItineraryID===itId);
  if(!editable(i))return "Completed or started stops cannot be removed.";
  db.itinerary_item=db.itinerary_item.filter(x=>x!==i);recalc(db,itId);return null;
}
export function updateTrip(db, itId, v) {
  const it = db.itinerary.find((x) => x.ItineraryID === itId), b = db.trip_budget.find((x) => x.ItineraryID === itId), A = db.system_rule.alloc;
  if(!it||!b)return "Trip not found.";
  if (!Number.isInteger(v.trav) || v.trav < 1 || (v.trav !== it.NumberOfTravelers && v.trav > travelerLimit(db.system_rule))) return "Traveler count is outside the allowed range.";
  if((db.trip_traveler||[]).filter(t=>t.ItineraryID===itId).length>v.trav)return "Remove group travelers before lowering the count.";
  it.ItineraryName = v.title; it.NumberOfTravelers = v.trav; b.TotalBudget = v.budget; Object.assign(b, allocate(v.budget, A));
  if (v.cur !== b.DisplayCurrency) { b.DisplayCurrency = v.cur; b.ExchangeRate = CURS[v.cur].r; }
  recalc(db, itId); audit(db, it.UserID, "ITINERARY_UPDATED", `Updated trip details for "${v.title}"`, "Success", itId);
}
// Estimated cost of a trip to a destination (a city or area). A single place never gets one: its own
// listings carry their own prices (QA review 3.3, the San Sebastian Cathedral example).
export function destinationEstimate(db, dest, opts = {}) {
  if (!dest || !isDestination(dest)) return null;
  return tripEstimate(estimateCatalog(db,destKey(dest.DestinationID)), { days: 3, travelers: 2, rules: db.system_rule, ...opts });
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
function planDay(db,it,date,{used=new Set(),avail={},picks=[],groupPrefs=groupFor(db,it.ItineraryID),warn=()=>{},replaceLodging=false,dayPref=null}={}){
  const R=db.system_rule,dates=daysBetween(it.StartDate,it.EndDate),idx=dates.indexOf(date),targets=targetsForDay(db,it,date),cat=dayCatalog(db,it,date),pref=dayPref||tripPreferences(db,it,date),trav=it.NumberOfTravelers;
  const notes=[],note=m=>{if(!notes.includes(m))notes.push(m);};
  const current=()=>itemsOf(db,it.ItineraryID).filter(i=>i.ItemDate===date);
  const ok=(k,r)=>avail[`${k}:${r[IDF[k]]}:${date}`]!=="Unavailable"&&!cachedUnavailable(db,k,r[IDF[k]],date);
  const distinct=targets.map(key=>({key,...targetCatalog(db,[key])}));
  // Allocate the night independently for this day's last target. If a user already
  // set a lodging manually, only replace it on an explicitly requested city rebuild.
  let lodge=current().find(i=>i.AccommodationID);
  if(idx<dates.length-1&&(!lodge||replaceLodging&&editable(lodge))){
    const final=distinct.at(-1), stay=pickStay(db,(final?.stays||[]).filter(r=>ok("lodging",r)),pref);
    if(stay){
      if(lodge){lodge.AccommodationID=stay.AccommodationID;lodge.EstimatedCost=itemCost(db,"lodging",stay,trav);}
      else lodge=addItem(db,it.ItineraryID,date,"lodging",stay,1230,null,trav);
    }else {
      if(lodge)note(`Day ${idx+1}: no listed lodging in the final destination; existing lodging was kept.`);
      else note(`Day ${idx+1}: no listed lodging in the final destination; choose one manually.`);
    }
  }
  const protectedStops=stopsOn(db,it.ItineraryID,date),last=protectedStops.at(-1);
  const base=routeDay(db,it,date).start;
  let cursor=last?toMin(last.EndTime):300,prev=last?rowOf(db,last)?.DestinationID:base?.pl.DestinationID;
  const seen=new Set(protectedStops.filter(i=>i.ActivityID).map(i=>i.ActivityID));
  const cost=(k,r)=>itemCost(db,k,r,trav), budget=db.trip_budget.find(b=>b.ItineraryID===it.ItineraryID)?.TotalBudget||0;
  const capA=budget*R.alloc.activities/Math.max(1,dates.length)/Math.max(1,distinct.length),capM=budget*R.alloc.meals/Math.max(1,dates.length)/3;
  const travel=r=>prev?chosenTravel(db,it,date,prev,r.DestinationID).mins:0;
  const fit=(k,r,min,latest)=>{
    const dur=k==="activity"?Number(r.Duration):Number(R.mealMinutes),gap=travel(r);
    if(gap==null||!Number.isFinite(dur)||dur<=0)return null;
    const start=Math.max(min,cursor+gap,k==="activity"?toMin(r.OpeningTime||"00:00"):0),end=start+dur;
    if(start>latest||end>1410||(k==="activity"&&end>toMin(r.ClosingTime||"23:59")))return null;
    // If returning to tonight's lodging, reserve the time required to get there.
    const after=lodge?chosenTravel(db,it,date,r.DestinationID,rowOf(db,lodge)?.DestinationID).mins:0;
    if(after!=null&&end+after>=1440)return null;
    return {r,start,end,dur,gap};
  };
  const add=(k,o)=>{addItem(db,it.ItineraryID,date,k,o.r,o.start,o.end,trav);cursor=o.end;prev=o.r.DestinationID;if(k==="activity"){used.add(o.r.ActivityID);seen.add(o.r.ActivityID);}return true;};
  const meal=(c,type,min,latest)=>{
    if(current().some(i=>i.MealID&&rowOf(db,i)?.MealType===type))return false;
    const raw=c.meals.filter(r=>r.MealType===type&&ok("meal",r)&&mealFits(r,pref));
    const allowed=groupPrefs.length?filterGroupMeals(raw,groupPrefs).compatible:raw;
    if(raw.length&&!allowed.length)note(`Day ${idx+1}: no compatible ${type.toLowerCase()} meets all group dietary requirements.`);
    const pool=allowed.map(r=>fit("meal",r,min,latest)).filter(Boolean).sort((a,b)=>(cost("meal",a.r)>capM)-(cost("meal",b.r)>capM)||(a.gap-b.gap)||cost("meal",a.r)-cost("meal",b.r));
    return pool.length?add("meal",pool[0]):false;
  };
  const act=(c,min,latest)=>{
    const pool=c.activities.filter(r=>ok("activity",r)&&!used.has(r.ActivityID)&&!seen.has(r.ActivityID)).map(r=>fit("activity",r,min,latest)).filter(Boolean);
    const score=o=>(picks.includes(o.r.ActivityID)?3:0)+(interestsOf(pref).includes(o.r.ActivityType)?1:0)+preferenceBonus(attributesOf(db,"activity",o.r),pref);
    pool.sort((a,b)=>score(b)-score(a)||(cost("activity",a.r)>capA)-(cost("activity",b.r)>capA)||a.gap-b.gap||cost("activity",a.r)-cost("activity",b.r));
    if(!pool.length)return false;return add("activity",pool[0]);
  };
  const pace=pref.TravelPace||"Moderate";
  if(distinct.length===1){
    const c=distinct[0];
    meal(c,"Breakfast",R.breakfastStart,660);
    if(pace!=="Relaxed")act(c,R.minMorning,690);
    meal(c,"Lunch",720,900);
    act(c,R.minAfternoon,960);
    if(pace==="Fast-Paced")act(c,R.minEvening,1080);
    meal(c,"Dinner",R.dinnerStart,1350);
  }else {
    distinct.forEach((c,i)=>{
      const before=current().length;
      if(i===0)meal(c,"Breakfast",R.breakfastStart,660);
      const activity=act(c,Math.max(R.minMorning,cursor),1200);
      if(cursor>=660&&cursor<=870)meal(c,"Lunch",720,900);
      if(i===distinct.length-1)meal(c,"Dinner",R.dinnerStart,1350);
      if(!activity&&current().length===before&&!protectedStops.some(x=>targetMatches(db,c.key,rowOf(db,x)?.DestinationID)))note(`Day ${idx+1}: ${targetLabel(db,c.key)} could not be filled from the catalog within the schedule; add manually or revise travel time.`);
    });
  }
  const activeCount=current().filter(i=>i.ActivityID).length;
  if(!activeCount||activeCount<2&&distinct.length===1&&pace!=="Relaxed")note(`Day ${idx+1}: too few unique activities available to fill every slot.`);
  if(!current().some(i=>i.ActivityID||i.MealID))note(`Day ${idx+1}: no stops could be generated. Day destinations were saved; add manual stops when catalog data is available.`);
  for(const stop of current().filter(i=>i.ActivityID||i.AccommodationID)){
    const k=kindOf(stop),r=rowOf(db,stop);if(r)for(const need of unconfirmedNeeds(attributesOf(db,k,r),pref))note(`Day ${idx+1}: confirm ${need} with ${nameOf(r,k)} before traveling.`);
  }
  return {warnings:notes};
}
export function setDayDestinations(db,itId,date,keys,{rebuild=false}={}){
  const it=db.itinerary.find(x=>x.ItineraryID===itId);
  if(!dateInTrip(it,date)||it.Status==="Deleted")return {ok:false,error:"Trip day not found."};
  const valid=normalizeTargets(db,keys);
  if(!valid.length)return {ok:false,error:"Choose at least one city or destination."};
  it.TripPreferences={...(it.TripPreferences||{}),DayDestinations:{...(it.TripPreferences?.DayDestinations||{}),[date]:valid}};
  if(rebuild)return regenerateDay(db,itId,date,{replaceLodging:true});
  recalc(db,itId);
  audit(db,it.UserID,"DAY_DESTINATIONS_UPDATED",`Changed ${date} destinations: ${valid.map(k=>targetLabel(db,k)).join(", ")}`,"Success",itId);
  return {ok:true,warnings:[]};
}
export function regenerateDay(db,itId,targetDate,overrides={}){
  const it=db.itinerary.find(x=>x.ItineraryID===itId);
  if(!dateInTrip(it,targetDate)||it.Status==="Deleted")return {ok:false,error:"Trip day not found."};
  // Keep completed, skipped and in-progress stops; replace only unfinished planned stops.
  db.itinerary_item=db.itinerary_item.filter(i=>!(i.ItineraryID===itId&&i.ItemDate===targetDate&&(i.ActivityID||i.MealID)&&editable(i)));
  const used=new Set(itemsOf(db,itId).filter(i=>i.ActivityID).map(i=>i.ActivityID));
  const pref=resolvePreferences(tripPreferences(db,it,targetDate),overrides.trip,overrides.day),result=planDay(db,it,targetDate,{used,replaceLodging:!!overrides.replaceLodging,dayPref:pref});
  recalc(db,itId);
  audit(db,it.UserID,"DAY_REGENERATED",`Regenerated ${targetDate} on "${it.ItineraryName}"`,"Success",itId);
  return {ok:true,warnings:result.warnings};
}
