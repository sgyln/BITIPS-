// Admin analytics over the traveler side of the app. Pure functions over the loaded tables so the
// pages stay thin and the numbers can be tested. No imports, so node --test can load it directly.
const place = (db, id) => (db.destination || []).find((d) => d.DestinationID === id);
// Same sums as computeBudget in lib/engine.js: planned spend is every item's estimated cost on the trip.
const plannedSum = (db, itId) => (db.itinerary_item || []).filter((i) => i.ItineraryID === itId).reduce((s, i) => s + (Number(i.EstimatedCost) || 0), 0);

const day = (s) => String(s || "").slice(0, 10);
const DAY_MS = 86400000;
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
export const countBy = (arr) => Object.entries(arr.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
export const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export const growth = (cur, prev) => (prev ? (cur - prev) / prev : cur ? 1 : 0);

/** Who wrote an audit row: a traveler, an administrator, or the system (no user). */
export function auditSide(db, row) {
  if (row.UserID == null) return "system";
  const u = (db.user || []).find((x) => x.UserID === row.UserID);
  return u?.UserRole === "Traveler" ? "traveler" : "admin";
}
export const travelerAudit = (db) => (db.audit_log || []).filter((a) => auditSide(db, a) === "traveler");
export const adminAudit = (db) => (db.audit_log || []).filter((a) => auditSide(db, a) !== "traveler");

/** Philippine time (UTC+8, no daylight saving) for the activity heatmap. */
export function manilaSlot(iso) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return null;
  const d = new Date(t + 8 * 3600000);
  return { dow: (d.getUTCDay() + 6) % 7, hour: d.getUTCHours() };
}
export const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The range the filters describe, and the same-length range just before it (for growth figures). */
export function ranges(from, to, today = new Date().toISOString().slice(0, 10)) {
  const end = to || today, start = from || addDays(end, -89), len = Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1);
  return { start, end, prevStart: addDays(start, -len), prevEnd: addDays(start, -1), len };
}

/**
 * Everything the Travelers > Analytics page draws. Filters: date range (on when the trip or event was
 * created), region (the trip's destination region) and destination type.
 */
export function travelerAnalytics(db, { from = "", to = "", region = "All", today } = {}) {
  const R = ranges(from, to, today), inR = (s, a = R.start, b = R.end) => day(s) >= a && day(s) <= b;
  const travelers = (db.user || []).filter((u) => u.UserRole === "Traveler"), tIds = new Set(travelers.map((u) => u.UserID));
  const regionOf = (it) => place(db, it.DestinationID)?.Region || "Other";
  const allTrips = (db.itinerary || []).filter((i) => tIds.has(i.UserID) && i.Status !== "Deleted" && (region === "All" || regionOf(i) === region));
  const trips = allTrips.filter((i) => inR(i.CreatedAt)), prevTrips = allTrips.filter((i) => inR(i.CreatedAt, R.prevStart, R.prevEnd));
  const newT = travelers.filter((u) => inR(u.CreatedAt)).length, prevNewT = travelers.filter((u) => inR(u.CreatedAt, R.prevStart, R.prevEnd)).length;
  const booked = (list) => list.filter((i) => i.Status === "Booked" || (db.booking || []).some((b) => b.ItineraryID === i.ItineraryID && b.BookingStatus !== "Cancelled")).length;

  const money = trips.map((i) => {
    const b = (db.trip_budget || []).find((x) => x.ItineraryID === i.ItineraryID);
    if (!b) return null;
    return { id: i.ItineraryID, label: i.ItineraryName, budget: Number(b.TotalBudget) || 0, planned: plannedSum(db, i.ItineraryID), people: i.NumberOfTravelers || 1, region: regionOf(i) };
  }).filter(Boolean);
  const prevBudgets = prevTrips.map((i) => Number((db.trip_budget || []).find((b) => b.ItineraryID === i.ItineraryID)?.TotalBudget) || 0).filter(Boolean);

  // Ratings travelers gave: end-of-day and trip feedback plus listing reviews (dataset rows have no user).
  const tripIds = new Set(allTrips.map((i) => i.ItineraryID));
  const ratings = [
    ...(db.itinerary_feedback || []).filter((f) => f.Rating && tripIds.has(f.ItineraryID) && inR(f.CreatedAt)).map((f) => f.Rating),
    ...(db.listing_review || []).filter((r) => tIds.has(r.UserID) && inR(r.CreatedAt)).map((r) => r.Rating),
  ];

  // Trips created over time: by week for ranges up to ~4 months, by month beyond.
  const byWeek = R.len <= 120, key = (s) => { if (!byWeek) return day(s).slice(0, 7); const t = Date.parse(day(s)), d = new Date(t), off = (d.getUTCDay() + 6) % 7; return new Date(t - off * DAY_MS).toISOString().slice(0, 10); };
  const buckets = []; for (let d = R.start; d <= R.end; d = addDays(d, byWeek ? 7 : 28)) { const k = key(d); if (!buckets.includes(k)) buckets.push(k); }
  const kEnd = key(R.end); if (!buckets.includes(kEnd)) buckets.push(kEnd);
  const perBucket = countBy(trips.map((i) => key(i.CreatedAt))), trend = buckets.map((k) => [k, perBucket.find((x) => x[0] === k)?.[1] || 0]);

  // Traveler activity by weekday and hour (Philippine time) from their own audit rows.
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  travelerAudit(db).filter((a) => inR(a.ActionDateTime)).forEach((a) => { const s = manilaSlot(a.ActionDateTime); if (s) heat[s.dow][s.hour]++; });

  const prefs = (db.user_preference || []).filter((p) => tIds.has(p.UserID));
  const tripPrefs = allTrips.map((i) => i.TripPreferences || {}).filter((p) => p && Object.keys(p).length);
  const actTypes = countBy([...prefs, ...tripPrefs].flatMap((p) => String(p.PreferredActivityType || "").split(",").map((x) => x.trim()).filter(Boolean)));

  const overBudget = money.filter((m) => m.planned > m.budget);
  return {
    R, travelers, trips, money, heat, trend, byWeek,
    kpi: {
      travelers: travelers.filter((u) => u.AccountStatus === "Active").length,
      newTravelers: newT, newGrowth: growth(newT, prevNewT),
      trips: trips.length, tripGrowth: growth(trips.length, prevTrips.length),
      avgBudget: avg(money.map((m) => m.budget)), budgetGrowth: growth(avg(money.map((m) => m.budget)), avg(prevBudgets)),
      bookingRate: trips.length ? booked(trips) / trips.length : 0, prevBookingRate: prevTrips.length ? booked(prevTrips) / prevTrips.length : 0,
      avgRating: avg(ratings), ratings: ratings.length,
      overBudget: overBudget.length,
    },
    destinations: countBy(trips.map((i) => place(db, i.DestinationID)?.DestinationName || "Unknown")),
    regions: countBy(trips.map(regionOf)),
    status: countBy(trips.map((i) => i.Status)),
    activityTypes: actTypes,
    stays: countBy([...prefs, ...tripPrefs].map((p) => p.PreferredAccommodationType).filter(Boolean)),
    budgets: money.map((m) => m.budget),
    overBudget,
  };
}

/** Plain-language notes drawn only from the numbers shown: top and bottom, outliers, big changes. */
export function insights(A, fmt) {
  const out = {};
  const d = A.destinations;
  if (d.length) out.destinations = d.length === 1 ? `All ${d[0][1]} trips in this range went to ${d[0][0]}.` : `${d[0][0]} leads with ${d[0][1]} of ${A.trips.length} trips (${Math.round((d[0][1] / A.trips.length) * 100)}%). ${d[d.length - 1][0]} has the fewest (${d[d.length - 1][1]}).`;
  const t = A.trend.filter((x) => x[1] > 0);
  if (A.trend.length > 1) {
    const peak = [...A.trend].sort((a, b) => b[1] - a[1])[0], quiet = A.trend.filter((x) => !x[1]).length;
    out.trend = `Busiest ${A.byWeek ? "week" : "month"} was ${peak[0]} with ${peak[1]} new trip${peak[1] === 1 ? "" : "s"}.${quiet ? ` ${quiet} of ${A.trend.length} ${A.byWeek ? "weeks" : "months"} had none.` : ""}${Math.abs(A.kpi.tripGrowth) >= 0.25 && t.length ? ` Trips are ${A.kpi.tripGrowth > 0 ? "up" : "down"} ${Math.round(Math.abs(A.kpi.tripGrowth) * 100)}% on the previous period.` : ""}`;
  }
  if (A.budgets.length) {
    const s = [...A.budgets].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)], q1 = s[Math.floor(s.length / 4)], q3 = s[Math.floor((s.length * 3) / 4)], hi = q3 + 1.5 * (q3 - q1);
    const outl = s.filter((x) => x > hi && q3 > q1);
    out.budgets = `Median budget is ${fmt(med)}; half of trips fall between ${fmt(q1)} and ${fmt(q3)}.${outl.length ? ` ${outl.length} trip${outl.length > 1 ? "s are" : " is"} unusually high (above ${fmt(hi)}).` : ""}`;
  }
  if (A.money.length) out.scatter = A.overBudget.length ? `${A.overBudget.length} of ${A.money.length} trips plan to spend more than their budget (orange dots above the line). The largest gap is ${fmt(Math.max(...A.overBudget.map((m) => m.planned - m.budget)))}.` : `Every trip's planned spend fits inside its budget.`;
  const flat = A.heat.flatMap((r, di) => r.map((n, h) => [n, di, h])).filter((x) => x[0]).sort((a, b) => b[0] - a[0]);
  if (flat.length) { const [n, di, h] = flat[0]; const wk = A.heat.slice(5).flat().reduce((s, x) => s + x, 0), all = A.heat.flat().reduce((s, x) => s + x, 0); out.heat = `Peak traveler activity is ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][di]} around ${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"} (${n} actions). Weekends carry ${Math.round((wk / all) * 100)}% of activity.`; }
  if (A.status.length) { const total = A.status.reduce((s, x) => s + x[1], 0); out.status = `${A.status[0][0]} is the most common state (${Math.round((A.status[0][1] / total) * 100)}%). ${Math.round(A.kpi.bookingRate * 100)}% of trips reached a booking.`; }
  if (A.activityTypes.length) out.prefs = `${A.activityTypes[0][0]} is the most requested activity type${A.activityTypes.length > 1 ? `; ${A.activityTypes[A.activityTypes.length - 1][0]} the least` : ""}. Trip planning ranks listings with these preferences.`;
  return out;
}
