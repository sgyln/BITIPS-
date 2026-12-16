// Default (profile) preferences, trip preferences and per-day preferences, and how generation uses them.
// All three levels are stored in the user_preference column shape (PreferredActivityType, TravelPace, ...):
//   profile  -> user_preference row (the defaults every trip can reuse)
//   trip     -> itinerary.TripPreferences (answers given while planning this trip)
//   day      -> trip_day_preference.OverridePreferences (answers for one day of the trip)
// A trip answer beats the default, and a day answer beats both (Requirement: trip-specific wins).
// Dietary needs and accessibility are hard needs; everything else only changes the ranking.
// Plain relative imports only, so node:test can load this file directly.
import { ATMOSPHERE_CODE, DIET_CODE, ENVIRONMENT_CODE, INTENSITY_CODE, dietOf } from "./attributes.js";

// The fields a trip or a day can set. Anything else stays with the profile.
export const TRIP_FIELDS = [
  "PreferredActivityType", "TravelPace", "ActivityIntensity", "PreferredAccommodationType", "PreferredBudgetLevel",
  "PreferredMealPreference", "DietaryPreferences", "PreferredTransportType", "PreferredTravelStyle",
  "PreferredEnvironment", "PreferredAtmosphere", "AccessibilityRequirements", "FamilyFriendlyRequired", "PetFriendlyRequired",
];
// A day can change what you do and the pace; stays and needs belong to the whole trip.
export const DAY_FIELDS = ["PreferredActivityType", "TravelPace", "ActivityIntensity", "PreferredMealPreference", "PreferredTransportType", "PreferredEnvironment", "PreferredAtmosphere"];

const pick = (row, fields) => Object.fromEntries(fields.filter((f) => row && row[f] !== undefined && row[f] !== null && row[f] !== "").map((f) => [f, row[f]]));
export const tripFields = (row) => pick(row, TRIP_FIELDS);
export const dayFields = (row) => pick(row, DAY_FIELDS);

/** Default -> trip -> day. Empty answers never erase a saved default. */
export function resolvePreferences(defaultPref, tripOverrides = {}, dayOverrides = {}) {
  return { ...(defaultPref || {}), ...pick(tripOverrides, TRIP_FIELDS), ...pick(dayOverrides, DAY_FIELDS) };
}

/** Preferences that apply to one trip (and one day of it, when a date is given). */
export function tripPreferences(db, it, date = null) {
  const base = (db.user_preference || []).find((p) => p.UserID === it.UserID) || {};
  // A trip built from the profile still keeps the way of getting around chosen on its Getting around screen.
  const trip = it.PreferenceSource === "Trip" ? it.TripPreferences || {} : pick(it.TripPreferences || {}, ["PreferredTransportType"]);
  const day = date ? (db.trip_day_preference || []).find((d) => d.ItineraryID === it.ItineraryID && d.TripDate === date)?.OverridePreferences || {} : {};
  return resolvePreferences(base, trip, day);
}

const list = (s) => String(s || "").split(",").map((x) => x.trim()).filter((x) => x && x !== "None");
export const interestsOf = (pref) => list(pref?.PreferredActivityType);
/** Diets every meal must meet. Seafood is a liking, not a restriction, so it only ranks. */
export const hardDiets = (pref) => list(pref?.DietaryPreferences).filter((d) => d !== "Seafood" && DIET_CODE[d]);
export const needsWheelchair = (pref) => /wheel|mobility|accessible/i.test(String(pref?.AccessibilityRequirements || ""));

/** True when the food listing says it meets every hard diet. "Not specified" doesn't count as yes. */
export function mealFits(meal, pref) {
  const d = dietOf(meal);
  return hardDiets(pref).every((x) => d[DIET_CODE[x]] === true);
}

/**
 * Ranking bonus for a listing from the softer preferences, using the listing's tag codes
 * (from attributesOf). Unconfirmed tags count half, so confirmed matches come first.
 */
export function preferenceBonus(attrs, pref) {
  const has = new Map(attrs.map((a) => [a.code, a.status === "unverified" ? 0.5 : 1]));
  const w = (code, weight) => (code && has.has(code) ? weight * has.get(code) : 0);
  let s = 0;
  s += w(ENVIRONMENT_CODE[pref?.PreferredEnvironment], 0.2);
  s += w(ATMOSPHERE_CODE[pref?.PreferredAtmosphere], 0.1);
  const want = INTENSITY_CODE[pref?.ActivityIntensity];
  if (want) {
    s += w(want, 0.15);
    if (pref.ActivityIntensity === "Low") s -= w("high_intensity", 0.3);
  }
  if (pref?.FamilyFriendlyRequired) s += w("family_friendly", 0.25);
  if (pref?.PetFriendlyRequired) s += w("pet_friendly", 0.25);
  if (needsWheelchair(pref)) s += w("wheelchair_accessible", 0.35);
  if (list(pref?.DietaryPreferences).includes("Seafood")) s += w("seafood", 0.2);
  return s;
}

/** Needs the trip has that a listing doesn't confirm, for an honest note on the plan. */
export function unconfirmedNeeds(attrs, pref) {
  const ok = new Set(attrs.filter((a) => a.status !== "unverified").map((a) => a.code)), out = [];
  if (needsWheelchair(pref) && !ok.has("wheelchair_accessible")) out.push("wheelchair access");
  if (pref?.PetFriendlyRequired && !ok.has("pet_friendly")) out.push("pets");
  if (pref?.FamilyFriendlyRequired && !ok.has("family_friendly")) out.push("families");
  return out;
}

/** Short, readable lines describing a set of preferences (review screen, trip page). */
export function describePreferences(pref) {
  const out = [];
  const ints = interestsOf(pref);
  if (ints.length) out.push(["Interests", ints.join(", ")]);
  if (pref?.TravelPace) out.push(["Pace", pref.TravelPace + (pref.ActivityIntensity ? ` · ${pref.ActivityIntensity} intensity` : "")]);
  if (pref?.PreferredAccommodationType) out.push(["Stay", pref.PreferredAccommodationType + (pref.PreferredBudgetLevel ? ` · ${pref.PreferredBudgetLevel} budget` : "")]);
  const diet = list(pref?.DietaryPreferences);
  if (pref?.PreferredMealPreference || diet.length) out.push(["Food", [pref?.PreferredMealPreference, diet.length ? diet.join(", ") : null].filter(Boolean).join(" · ")]);
  if (pref?.PreferredTransportType) out.push(["Getting around", pref.PreferredTransportType]);
  const setting = [pref?.PreferredEnvironment, pref?.PreferredAtmosphere].filter(Boolean);
  if (setting.length) out.push(["Setting", setting.join(" · ")]);
  const needs = [pref?.AccessibilityRequirements, pref?.FamilyFriendlyRequired ? "Family friendly" : null, pref?.PetFriendlyRequired ? "Pet friendly" : null].filter(Boolean);
  if (needs.length) out.push(["Needs", needs.join(" · ")]);
  return out;
}
