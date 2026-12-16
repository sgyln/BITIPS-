// Photo fallbacks, Commons addresses, the admin/traveler log split and traveler analytics.
import test from "node:test";
import assert from "node:assert/strict";
import { creditFor, imageChain, smallerThumb } from "../lib/images.js";
import { commonsPage, commonsThumb } from "../scripts/commons.mjs";
import { adminAudit, auditSide, growth, insights, manilaSlot, ranges, travelerAnalytics, travelerAudit } from "../lib/analytics.js";
import { tripPreferences } from "../lib/preferences.js";
import { PHOTO } from "../scripts/dataset-0013.mjs";

test("images: a failed Commons thumbnail retries at 500px, then the original file, then gives up", () => {
  const u = "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Lazi_Church_of_Siquijor.jpg/960px-Lazi_Church_of_Siquijor.jpg";
  const s = smallerThumb(u);
  assert.equal(s, "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/Lazi_Church_of_Siquijor.jpg/500px-Lazi_Church_of_Siquijor.jpg");
  assert.equal(smallerThumb(s), "https://upload.wikimedia.org/wikipedia/commons/c/c1/Lazi_Church_of_Siquijor.jpg");
  assert.equal(smallerThumb("https://upload.wikimedia.org/wikipedia/commons/c/c1/Lazi_Church_of_Siquijor.jpg"), null);
  assert.equal(smallerThumb("https://example.com/a.jpg"), null);
});

test("images: a listing falls back to its place's photo, then the parent destination's; only https", () => {
  const db = { destination: [{ DestinationID: 1, ImageURL: "https://x/parent.jpg", ImageCredit: "Parent" }, { DestinationID: 2, ParentDestinationID: 1, ImageURL: "" }] };
  assert.deepEqual(imageChain(db, { ImageURL: "http://insecure.jpg" }, db.destination[1]), ["https://x/parent.jpg"]);
  assert.deepEqual(imageChain(db, { ImageURL: "https://x/own.jpg" }, { ImageURL: "https://x/place.jpg" }), ["https://x/own.jpg", "https://x/place.jpg"]);
  assert.equal(creditFor(db, { ImageURL: "https://x/own.jpg", ImageCredit: "Own" }, null).credit, "Own");
});

test("images: Commons addresses use the md5 folder of the underscored file name", () => {
  const u = commonsThumb("Lazi Church of Siquijor.jpg", 960);
  assert.match(u, /\/thumb\/c\/c1\/Lazi_Church_of_Siquijor\.jpg\/960px-Lazi_Church_of_Siquijor\.jpg$/);
  assert.match(commonsThumb("Balay Negrense (Hofileña).jpg"), /Hofile%C3%B1a/);
  assert.match(commonsPage("A, B (C).jpg"), /File:A,_B_\(C\)\.jpg$/);
});

test("dataset: every photo is a Commons file name that builds a thumbnail and a source page", () => {
  for (const [k, f] of Object.entries(PHOTO)) {
    assert.match(f, /^[^\s/]+\.(jpe?g|png)$/i, `photo ${k}`);
    assert.match(commonsThumb(f, 960), /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\//);
    assert.match(commonsPage(f), /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  }
});

test("preferences: a trip that follows the profile still keeps the transport chosen after planning", () => {
  const it = { ItineraryID: 9, UserID: 1, PreferenceSource: "Profile", TripPreferences: { PreferredTransportType: "Tricycle", TravelPace: "Packed" } };
  const p = tripPreferences({ user_preference: [{ UserID: 1, PreferredTransportType: "Jeepney", TravelPace: "Relaxed" }], trip_day_preference: [] }, it);
  assert.equal(p.PreferredTransportType, "Tricycle");
  assert.equal(p.TravelPace, "Relaxed");
});

const db = {
  user: [{ UserID: 1, UserRole: "Traveler", AccountStatus: "Active", CreatedAt: "2026-11-02" }, { UserID: 2, UserRole: "Traveler", AccountStatus: "Active", CreatedAt: "2026-08-01" }, { UserID: 9, UserRole: "Administrator", AccountStatus: "Active" }],
  destination: [{ DestinationID: 1, DestinationName: "Bacolod City", Region: "Bacolod Metro" }, { DestinationID: 2, DestinationName: "Dumaguete City", Region: "Dumaguete" }],
  itinerary: [
    { ItineraryID: 10, UserID: 1, DestinationID: 1, Status: "Booked", CreatedAt: "2026-12-01T02:00:00Z", ItineraryName: "A" },
    { ItineraryID: 11, UserID: 2, DestinationID: 1, Status: "Validated", CreatedAt: "2026-12-05T02:00:00Z", ItineraryName: "B" },
    { ItineraryID: 12, UserID: 2, DestinationID: 2, Status: "Over Budget", CreatedAt: "2026-12-08T02:00:00Z", ItineraryName: "C" },
    { ItineraryID: 13, UserID: 9, DestinationID: 2, Status: "Draft", CreatedAt: "2026-12-08T02:00:00Z", ItineraryName: "Admin test" },
  ],
  trip_budget: [{ ItineraryID: 10, TotalBudget: 5000 }, { ItineraryID: 11, TotalBudget: 3000 }, { ItineraryID: 12, TotalBudget: 2000 }],
  itinerary_item: [{ ItineraryID: 12, EstimatedCost: 2600 }, { ItineraryID: 10, EstimatedCost: 4000 }],
  booking: [], itinerary_feedback: [{ ItineraryID: 10, Rating: 4, CreatedAt: "2026-12-03" }], listing_review: [{ UserID: 2, Rating: 5, CreatedAt: "2026-12-06" }, { UserID: null, Rating: 3, CreatedAt: "2026-12-06" }],
  user_preference: [{ UserID: 1, PreferredActivityType: "Heritage,Nature" }, { UserID: 2, PreferredActivityType: "Nature" }],
  audit_log: [{ UserID: 1, ActionType: "LOGIN", ActionDateTime: "2026-12-05T01:00:00Z" }, { UserID: 9, ActionType: "CATALOG_UPDATE", ActionDateTime: "2026-12-05T02:00:00Z" }, { UserID: null, ActionType: "PRICE_CHANGED", ActionDateTime: "2026-12-05T03:00:00Z" }],
};

test("analytics: traveler actions and organization actions go to separate logs", () => {
  assert.equal(auditSide(db, db.audit_log[0]), "traveler");
  assert.equal(auditSide(db, db.audit_log[1]), "admin");
  assert.equal(auditSide(db, db.audit_log[2]), "system");
  assert.deepEqual(travelerAudit(db).map((a) => a.ActionType), ["LOGIN"]);
  assert.deepEqual(adminAudit(db).map((a) => a.ActionType), ["CATALOG_UPDATE", "PRICE_CHANGED"]);
});

test("analytics: Philippine time is UTC+8 and the comparison period has the same length", () => {
  assert.deepEqual(manilaSlot("2026-12-06T17:30:00Z"), { dow: 0, hour: 1 }); // Sunday 17:30 UTC is Monday 1:30 AM in Manila
  const r = ranges("2026-12-01", "2026-12-10");
  assert.equal(r.len, 10); assert.equal(r.prevStart, "2026-11-21"); assert.equal(r.prevEnd, "2026-11-30");
  assert.equal(growth(6, 4), 0.5); assert.equal(growth(0, 0), 0);
});

test("analytics: only traveler trips count, and over-budget trips are found", () => {
  const A = travelerAnalytics(db, { from: "2026-12-01", to: "2026-12-10" });
  assert.equal(A.kpi.trips, 3);
  assert.equal(A.kpi.bookingRate, 1 / 3);
  assert.deepEqual(A.destinations[0], ["Bacolod City", 2]);
  assert.deepEqual(A.overBudget.map((m) => m.id), [12]);
  assert.equal(A.kpi.avgRating, 4.5); // the dataset review (no user) is not a traveler's rating
  assert.deepEqual(A.activityTypes[0], ["Nature", 2]);
  assert.equal(travelerAnalytics(db, { from: "2026-12-01", to: "2026-12-10", region: "Dumaguete" }).kpi.trips, 1);
  const I = insights(A, (n) => `P${n}`);
  assert.match(I.destinations, /Bacolod City leads with 2 of 3 trips/);
  assert.match(I.scatter, /1 of 3 trips plan to spend more/);
});
