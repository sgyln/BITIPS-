// Regression tests for the QA review's Priority 1 fixes: destinations vs places (3.3), pricing units (6.2)
// and one shared traveler catalog (3.4). The same pricing rule runs in the database (public.unit_cost).
import test from "node:test";
import assert from "node:assert/strict";
import { costBreakdown, costFor, legacyUnit, priceText, pricingOf, tripEstimate, unitsNeeded } from "../lib/pricing.js";
import { cleanDescription, destinationFor, isDestination, isLodging, isPlace, notPlannableReason, travelerCatalog } from "../lib/catalog.js";

const peso = (n) => `₱${Number(n).toLocaleString("en-PH")}`;

test("pricing: each unit is charged the way it says", () => {
  assert.equal(costFor({ ActivityCost: 100, PricingUnit: "PerPerson" }, "activity", 3).cost, 300);
  assert.equal(costFor({ ActivityCost: 500, PricingUnit: "PerGroup", UnitCapacity: 10 }, "activity", 4).cost, 500);
  assert.equal(costFor({ ActivityCost: 500, PricingUnit: "PerGroup", UnitCapacity: 3 }, "activity", 4).cost, 1000);
  assert.equal(costFor({ ActivityCost: 500, PricingUnit: "PerTrip" }, "activity", 5).cost, 500);
  assert.equal(costFor({ ActivityCost: 0, PricingUnit: "Free" }, "activity", 5).cost, 0);
  assert.equal(costFor({ PricePerNight: 1200, PricingUnit: "PerRoomPerNight", UnitCapacity: 2 }, "lodging", 3).cost, 2400);
  assert.equal(costFor({ PricePerNight: 1200, PricingUnit: "PerRoomPerNight", UnitCapacity: 4 }, "lodging", 3).cost, 1200);
  assert.equal(costFor({ Fare: 150, TransportType: "Taxi", PricingUnit: "PerVehicle", UnitCapacity: 4 }, "transport", 5).cost, 300);
  assert.equal(costFor({ Fare: 15, TransportType: "Jeepney", PricingUnit: "PerPerson" }, "transport", 3).cost, 45);
});

test("pricing: a bus or van fare is per person, not per taxi", () => {
  assert.equal(pricingOf({ Fare: 120, TransportType: "Ceres Bus", FareBasis: "Per Person" }, "transport").unit, "PerPerson");
  assert.equal(pricingOf({ Fare: 100, TransportType: "Van", FareBasis: "Per Person" }, "transport").unit, "PerPerson");
  assert.equal(costFor({ Fare: 120, TransportType: "Ceres Bus", FareBasis: "Per Person" }, "transport", 4).cost, 480);
});

test("pricing: rows saved before migration 0009 are read from PricingBasis / FareBasis", () => {
  assert.equal(legacyUnit({ PricingBasis: "Per Group" }, "activity"), "PerGroup");
  assert.equal(legacyUnit({ PricingBasis: "Per Person" }, "activity"), "PerPerson");
  assert.equal(legacyUnit({}, "lodging"), "PerRoomPerNight");
  assert.equal(legacyUnit({ TransportType: "Tricycle", FareBasis: "Per Person" }, "transport"), "PerVehicle");
  assert.equal(legacyUnit({ TransportType: "Boat", FareBasis: "Per Vehicle" }, "transport"), "PerVehicle");
  // Vehicle seats fall back to the admin's rules, then to 3 for tricycles and 4 for cars.
  assert.equal(pricingOf({ Fare: 60, TransportType: "Tricycle" }, "transport", { tricycleCapacity: 2 }).capacity, 2);
  assert.equal(pricingOf({ Fare: 60, TransportType: "Tricycle" }, "transport").capacity, 3);
});

test("pricing: a missing price is 'not listed', never free", () => {
  const c = costFor({ ActivityCost: null, PricingUnit: "PerPerson" }, "activity", 2);
  assert.equal(c.known, false);
  assert.equal(c.cost, 0);
  assert.equal(priceText({ ActivityCost: null }, "activity", peso), "Price not listed");
  assert.equal(priceText({ ActivityCost: 0 }, "activity", peso), "Free");
  assert.equal(priceText({ ActivityCost: 120, PricingUnit: "PerPerson" }, "activity", peso), "₱120 per person");
  assert.equal(priceText({ ActivityCost: 900, PricingUnit: "PerGroup", UnitCapacity: 6 }, "activity", peso), "₱900 per group (up to 6)");
  assert.equal(costBreakdown({ PricePerNight: 1200 }, "lodging", 3, peso), "₱1,200 × 2 rooms");
});

test("pricing: units needed never drops below one person", () => {
  assert.equal(unitsNeeded("PerPerson", null, 0), 1);
  assert.equal(unitsNeeded("PerVehicle", null, 6), 1);
  assert.equal(unitsNeeded("PerVehicle", 4, 9), 3);
});

// A small catalog: one city, one place inside it, one place with no parent yet.
const db = () => ({
  system_rule: { tricycleCapacity: 3, taxiCapacity: 4 },
  destination: [
    { DestinationID: 1, DestinationName: "Bacolod City", City: "Bacolod City", Region: "Metro Bacolod", Status: "Active", Description: "City of Smiles (main destination)" },
    { DestinationID: 2, DestinationName: "San Sebastian Cathedral", City: "Bacolod City", Region: "Metro Bacolod", Status: "Active", ParentDestinationID: 1 },
    { DestinationID: 3, DestinationName: "Old Pier", City: "Bacolod City", Region: "Metro Bacolod", Status: "Active", DestinationKind: "Place" },
    { DestinationID: 4, DestinationName: "Closed Museum", City: "Bacolod City", Region: "Metro Bacolod", Status: "Archived", DestinationKind: "Place", ParentDestinationID: 1 },
  ],
  activity: [
    { ActivityID: 1, DestinationID: 2, ActivityName: "Cathedral visit", ActivityCost: 0, AvailabilityStatus: "Available" },
    { ActivityID: 2, DestinationID: 1, ActivityName: "Food walk", ActivityCost: 350, AvailabilityStatus: "Available" },
    { ActivityID: 3, DestinationID: 1, ActivityName: "Food Walk ", ActivityCost: 300, AvailabilityStatus: "Available" },
    { ActivityID: 4, DestinationID: 4, ActivityName: "Museum tour", ActivityCost: 100, AvailabilityStatus: "Available" },
    { ActivityID: 5, DestinationID: 1, ActivityName: "Night market", ActivityCost: null, AvailabilityStatus: "Available" },
  ],
  accommodation: [
    { AccommodationID: 1, DestinationID: 1, AccommodationName: "Smile Inn", AccommodationType: "Budget Inn", PricePerNight: 1200, AvailabilityStatus: "Available" },
    { AccommodationID: 2, DestinationID: 1, AccommodationName: "Island Hopping Tour", AccommodationType: "Tour", PricePerNight: 800, AvailabilityStatus: "Available" },
  ],
  meal_option: [
    { MealID: 1, DestinationID: 1, MealName: "Chicken inasal", MealType: "Dinner", Price: 180, AvailabilityStatus: "Available" },
    { MealID: 2, DestinationID: 1, MealName: "Piaya and coffee", MealType: "Breakfast", Price: 90, AvailabilityStatus: "Available" },
  ],
  transport_option: [
    { TransportID: 1, DestinationID: 1, TransportType: "Jeepney", Fare: 15, FareBasis: "Per Person", AvailabilityStatus: "Available" },
  ],
});

test("catalog: destinations and places are told apart", () => {
  const d = db();
  assert.equal(isDestination(d.destination[0]), true);
  assert.equal(isPlace(d.destination[1]), true);
  assert.equal(isDestination({ DestinationKind: "Destination" }), true);
  assert.equal(cleanDescription(d.destination[0]), "City of Smiles");
  assert.equal(destinationFor(d, 2).DestinationID, 1); // by parent
  assert.equal(destinationFor(d, 3).DestinationID, 1); // by same city when no parent is set
  assert.equal(destinationFor(d, 1).DestinationID, 1);
});

test("catalog: a place is not a trip destination (the San Sebastian Cathedral case)", () => {
  // destinationEstimate in lib/engine.js returns null unless isDestination is true, so a place shows no trip cost.
  const d = db(), cathedral = d.destination[1];
  assert.equal(isDestination(cathedral), false);
  assert.equal(destinationFor(d, cathedral).DestinationName, "Bacolod City");
  const e = tripEstimate(travelerCatalog(d).plannable, { days: 3, travelers: 2 });
  assert.ok(e && e.total > 0);
  assert.equal(e.days, 3);
  assert.equal(e.travelers, 2);
});

test("catalog: one list of what travelers see, with the reason for anything hidden", () => {
  const d = db(), c = travelerCatalog(d);
  assert.deepEqual(c.destinations.map((x) => x.DestinationID), [1]);
  assert.deepEqual(c.places.map((x) => x.DestinationID), [2, 3]);
  assert.equal(c.hidden.get("activity:4"), "Its place is archived or missing");
  assert.equal(c.hidden.get("accommodation:2"), "Looks like an activity, not a place to stay");
  assert.equal([...c.hidden.values()].filter((v) => v === "Duplicate of another listing").length, 1);
  // The night market is shown but not planned until it has a price.
  assert.ok(c.activities.some((a) => a.ActivityID === 5));
  assert.ok(!c.plannable.activities.some((a) => a.ActivityID === 5));
  assert.equal(notPlannableReason(d, d.activity[4], "activity"), "Price not listed");
});

test("trip estimate: lodging is per room, meals and rides per person, and nothing set aside is counted", () => {
  const d = db(), c = travelerCatalog(d).plannable;
  const e = tripEstimate(c, { days: 3, travelers: 2 });
  // 2 nights x 1 room x 1200 + 3 days x (90 + 180) x 2 people + activities + 4 jeepney rides a day x 2 people x 15.
  assert.equal(e.parts.lodging, 2400);
  assert.equal(e.parts.meals, 1620);
  assert.equal(e.parts.transport, 360);
});

test("catalog: a hotel named after a park is still a place to stay (the Park Inn case)", () => {
  assert.equal(isLodging({ AccommodationName: "Park Inn by Radisson Bacolod", AccommodationType: "Hotel" }), true);
  assert.equal(isLodging({ AccommodationName: "Lakawon Island Resort Cottage", AccommodationType: "Resort" }), true);
  assert.equal(isLodging({ AccommodationName: "Capitol Park and Lagoon", AccommodationType: "" }), false);
  assert.equal(isLodging({ AccommodationName: "Mambukal Seven Falls Day Tour", AccommodationType: "" }), false);
});
