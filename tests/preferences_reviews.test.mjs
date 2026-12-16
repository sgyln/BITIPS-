// Trip and day preferences, listing tags, dietary rules and in-app reviews.
import test from "node:test";
import assert from "node:assert/strict";
import { attributesOf, canReview, dietOf, hasAll, reviewStats } from "../lib/attributes.js";
import { describePreferences, hardDiets, mealFits, preferenceBonus, resolvePreferences, tripPreferences, unconfirmedNeeds } from "../lib/preferences.js";

const base = { UserID: 1, PreferredActivityType: "Heritage", TravelPace: "Moderate", PreferredTransportType: "Jeepney", DietaryPreferences: "" };

test("preferences: trip answers beat defaults, day answers beat both, blanks keep defaults", () => {
  const r = resolvePreferences(base, { TravelPace: "Relaxed", PreferredTransportType: "" }, { PreferredActivityType: "Nature", PreferredAccommodationType: "Resort" });
  assert.equal(r.TravelPace, "Relaxed");
  assert.equal(r.PreferredTransportType, "Jeepney");
  assert.equal(r.PreferredActivityType, "Nature");
  assert.equal(r.PreferredAccommodationType, undefined, "a day can't change the stay");
});

test("preferences: tripPreferences uses trip answers only when the trip was planned from them", () => {
  const db = { user_preference: [base], trip_day_preference: [{ ItineraryID: 9, TripDate: "2027-01-02", OverridePreferences: { TravelPace: "Fast" } }] };
  const own = { ItineraryID: 9, UserID: 1, PreferenceSource: "Trip", TripPreferences: { TravelPace: "Relaxed" } };
  assert.equal(tripPreferences(db, own).TravelPace, "Relaxed");
  assert.equal(tripPreferences(db, own, "2027-01-02").TravelPace, "Fast");
  assert.equal(tripPreferences(db, { ...own, PreferenceSource: "Profile" }).TravelPace, "Moderate");
});

test("dietary: vegan, vegetarian and halal are required; not specified is not a yes; seafood only ranks", () => {
  assert.deepEqual(dietOf({ IsFullyVegan: true }), { vegan: true, vegetarian: true, halal: null, seafood: null });
  assert.deepEqual(hardDiets({ DietaryPreferences: "Vegan, Seafood" }), ["Vegan"]);
  assert.equal(mealFits({ VeganOptions: true }, { DietaryPreferences: "Vegan" }), true);
  assert.equal(mealFits({ VeganOptions: null }, { DietaryPreferences: "Vegan" }), false);
  assert.equal(mealFits({ HalalVerified: false }, { DietaryPreferences: "Halal" }), false);
  assert.equal(mealFits({}, { DietaryPreferences: "Seafood" }), true);
});

test("tags: dataset tags are unconfirmed, admin-checked ones confirmed, and filters can require confirmed", () => {
  const db = { destination: [], activity: [], meal_option: [], system_rule: [], listing_attribute: [
    { TargetType: "lodging", TargetID: 5, AttributeCode: "pet_friendly", VerificationStatus: "Unverified" },
    { TargetType: "lodging", TargetID: 5, AttributeCode: "wifi", VerificationStatus: "Verified" },
  ] };
  const stay = { AccommodationID: 5, PricePerNight: 900, PricingUnit: "PerRoomPerNight", UnitCapacity: 2 };
  const a = attributesOf(db, "lodging", stay);
  assert.equal(a.find((x) => x.code === "pet_friendly").status, "unverified");
  assert.equal(a.find((x) => x.code === "wifi").status, "verified");
  assert.ok(hasAll(db, "lodging", stay, ["pet_friendly", "wifi"]));
  assert.ok(!hasAll(db, "lodging", stay, ["pet_friendly"], { confirmedOnly: true }));
  assert.ok(preferenceBonus(a, { PetFriendlyRequired: true }) > 0);
  assert.deepEqual(unconfirmedNeeds(a, { PetFriendlyRequired: true }), ["pets"]);
});

test("reviews: average and count come only from published in-app reviews", () => {
  const db = { listing_review: [
    { TargetType: "meal", TargetID: 3, Rating: 5, Status: "Published", CreatedAt: "2027-01-02" },
    { TargetType: "meal", TargetID: 3, Rating: 4, Status: "Published", CreatedAt: "2027-01-03" },
    { TargetType: "meal", TargetID: 3, Rating: 1, Status: "Hidden", CreatedAt: "2027-01-04" },
  ] };
  const s = reviewStats(db, "meal", 3);
  assert.equal(s.count, 2);
  assert.equal(s.avg, 4.5);
  assert.equal(reviewStats(db, "meal", 4).count, 0);
  assert.equal(reviewStats(db, "meal", 4).avg, null);
});

test("reviews: only after a trip day that used the listing, and not for skipped stops", () => {
  const db = { itinerary: [{ ItineraryID: 1, UserID: 7, Status: "Planned", DestinationID: 2 }], activity: [], meal_option: [], accommodation: [], itinerary_item: [
    { ItineraryID: 1, MealID: 3, ItemDate: "2027-01-02", ItemStatus: "Planned" },
    { ItineraryID: 1, MealID: 4, ItemDate: "2027-01-02", ItemStatus: "Skipped" },
    { ItineraryID: 1, MealID: 5, ItemDate: "2027-02-01", ItemStatus: "Planned" },
  ] };
  assert.equal(canReview(db, 7, "meal", 3, "2027-01-05"), true);
  assert.equal(canReview(db, 7, "meal", 4, "2027-01-05"), false);
  assert.equal(canReview(db, 7, "meal", 5, "2027-01-05"), false);
  assert.equal(canReview(db, 8, "meal", 3, "2027-01-05"), false);
  assert.equal(canReview(db, 7, "destination", 2, "2027-01-05"), true);
});

test("describePreferences lists what will shape the trip", () => {
  const d = Object.fromEntries(describePreferences({ PreferredActivityType: "Heritage, Nature", TravelPace: "Relaxed", DietaryPreferences: "Halal", PetFriendlyRequired: true }));
  assert.equal(d.Interests, "Heritage, Nature");
  assert.equal(d.Food, "Halal");
  assert.equal(d.Needs, "Pet friendly");
});
