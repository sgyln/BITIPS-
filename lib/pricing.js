// Pricing units (QA review 6.2): every catalog price says what it is charged for, and costs are
// computed from that unit instead of multiplying every price by the number of travelers.
// The same rules run in the database (public.unit_cost in migration 0009), which prices bookings.
// Plain relative imports only, so node:test can load this file directly.

export const PRICING_UNITS = {
  PerPerson: { label: "per person", short: "/ person" },
  PerRoomPerNight: { label: "per room per night", short: "/ room / night" },
  PerVehicle: { label: "per vehicle", short: "/ vehicle" },
  PerGroup: { label: "per group", short: "/ group" },
  PerTrip: { label: "per trip (fixed)", short: "/ trip" },
  Free: { label: "free", short: "" },
};
export const UNIT_KEYS = Object.keys(PRICING_UNITS);

// Units an admin may pick for each kind of listing.
export const UNITS_FOR = {
  activity: ["PerPerson", "PerGroup", "PerTrip", "Free"],
  meal: ["PerPerson", "PerGroup", "PerTrip", "Free"],
  lodging: ["PerRoomPerNight", "PerTrip"],
  transport: ["PerPerson", "PerVehicle", "PerTrip", "Free"],
};

// Default people per room when a stay doesn't say (matches the old "two per room" rule).
export const DEFAULT_ROOM_CAPACITY = 2;

export const priceOf = (row, kind) =>
  kind === "activity" ? row?.ActivityCost : kind === "meal" ? row?.Price : kind === "lodging" ? row?.PricePerNight : row?.Fare;

const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

// Rows saved before migration 0009 have no PricingUnit. Read the older PricingBasis / FareBasis text instead.
export function legacyUnit(row, kind) {
  if (kind === "lodging") return "PerRoomPerNight";
  if (kind === "transport") {
    if (/vehicle/i.test(row?.FareBasis || "")) return "PerVehicle";
    if (/trip/i.test(row?.FareBasis || "")) return "PerTrip";
    // The app has always charged tricycles and taxis per vehicle. FareBasis defaults to "Per Person",
    // so a tricycle or taxi added by an admin may carry that default by mistake.
    if (/tricycle|taxi/i.test(row?.TransportType || "")) return "PerVehicle";
    return "PerPerson";
  }
  const basis = row?.PricingBasis || "";
  if (/group/i.test(basis)) return "PerGroup";
  if (/trip|fixed/i.test(basis)) return "PerTrip";
  if (/free/i.test(basis)) return "Free";
  return "PerPerson";
}

// Seats per vehicle when the transport row doesn't list a capacity: the admin's system rules, else 4.
const vehicleSeats = (row, rules) => {
  const t = String(row?.TransportType || "");
  if (/tricycle/i.test(t)) return num(rules?.tricycleCapacity) || 3;
  return num(rules?.taxiCapacity) || 4;
};

/** Normalized pricing for one catalog row: { price, unit, capacity }. price is null when unknown. */
export function pricingOf(row, kind, rules = null) {
  const price = num(priceOf(row, kind));
  let unit = UNIT_KEYS.includes(row?.PricingUnit) ? row.PricingUnit : legacyUnit(row, kind);
  let capacity = num(row?.UnitCapacity);
  if (capacity === null && kind === "transport") capacity = num(row?.PassengerCapacity);
  if (unit === "PerRoomPerNight" && !(capacity > 0)) capacity = DEFAULT_ROOM_CAPACITY;
  if (unit === "PerVehicle" && !(capacity > 0)) capacity = vehicleSeats(row, rules);
  if (!(capacity > 0)) capacity = null;
  return { price: unit === "Free" ? 0 : price, unit, capacity };
}

/** How many units a party needs: people, rooms, vehicles, groups, or one fixed charge. */
export function unitsNeeded(unit, capacity, travelers) {
  const n = Math.max(1, Math.floor(Number(travelers) || 1));
  switch (unit) {
    case "Free": return 0;
    case "PerTrip": return 1;
    case "PerPerson": return n;
    case "PerRoomPerNight": return Math.ceil(n / (capacity || DEFAULT_ROOM_CAPACITY));
    case "PerVehicle":
    case "PerGroup": return capacity ? Math.ceil(n / capacity) : 1;
    default: return n;
  }
}

/**
 * Cost of one use of a listing for a party (one night for lodging, one ride for transport).
 * Returns { cost, units, unit, price, known }. cost is 0 and known is false when the price is unknown.
 */
export function unitCost(pricing, travelers) {
  const { price, unit, capacity } = pricing;
  const units = unitsNeeded(unit, capacity, travelers);
  if (unit === "Free") return { cost: 0, units: 0, unit, price: 0, known: true };
  if (price === null) return { cost: 0, units, unit, price: null, known: false };
  return { cost: Math.round(price * units * 100) / 100, units, unit, price, known: true };
}

export const costFor = (row, kind, travelers, rules) => unitCost(pricingOf(row, kind, rules), travelers);

/** Short traveler-facing price text, e.g. "₱120 per person", "Free", "Price not listed". */
export function priceText(row, kind, fmt, rules = null) {
  const p = pricingOf(row, kind, rules);
  if (p.unit === "Free" || p.price === 0) return "Free";
  if (p.price === null) return "Price not listed";
  const u = PRICING_UNITS[p.unit];
  const cap = (p.unit === "PerGroup" || p.unit === "PerVehicle") && p.capacity ? ` (up to ${p.capacity})` : "";
  return `${fmt(p.price)} ${u.label}${cap}`;
}

/** Explains how a cost was reached, e.g. "₱1,200 × 2 rooms". Empty for free items. */
export function costBreakdown(row, kind, travelers, fmt, rules = null) {
  const c = costFor(row, kind, travelers, rules);
  if (!c.known) return "Price not listed";
  if (c.unit === "Free" || c.cost === 0) return "Free";
  const noun = { PerPerson: ["traveler", "travelers"], PerRoomPerNight: ["room", "rooms"], PerVehicle: ["vehicle", "vehicles"], PerGroup: ["group", "groups"] }[c.unit];
  if (!noun) return `${fmt(c.price)} fixed`;
  return `${fmt(c.price)} × ${c.units} ${c.units === 1 ? noun[0] : noun[1]}`;
}

/**
 * Estimated cost of a trip to a destination (a city or area, never a single place), from the cheapest
 * plannable options in its catalog. Meant as a guide on destination cards, not a quote.
 */
export function tripEstimate(cat, { days = 3, travelers = 2, rules = null } = {}) {
  const n = Math.max(1, days), nights = n - 1, trav = Math.max(1, travelers);
  const cheapest = (rows, kind) => {
    const costs = rows.map((r) => costFor(r, kind, trav, rules)).filter((c) => c.known).map((c) => c.cost);
    return costs.length ? Math.min(...costs) : null;
  };
  const median = (rows, kind) => {
    const costs = rows.map((r) => costFor(r, kind, trav, rules)).filter((c) => c.known).map((c) => c.cost).sort((a, b) => a - b);
    return costs.length ? costs[Math.floor(costs.length / 2)] : null;
  };
  const breakfast = cheapest(cat.meals.filter((m) => m.MealType === "Breakfast"), "meal");
  const dinner = cheapest(cat.meals.filter((m) => m.MealType === "Dinner"), "meal");
  const stay = median(cat.stays, "lodging");
  const activity = median(cat.activities, "activity");
  const ride = cheapest(cat.transports, "transport");
  if (stay === null && breakfast === null && dinner === null && activity === null) return null;
  const parts = {
    lodging: (stay || 0) * nights,
    meals: ((breakfast || 0) + (dinner || 0)) * n,
    activities: (activity || 0) * 2 * n,
    transport: (ride || 0) * 4 * n,
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { total: Math.round(total), parts, days: n, nights, travelers: trav };
}
