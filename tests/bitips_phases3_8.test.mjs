import test from "node:test";
import assert from "node:assert/strict";
import {
  NEGROS_OCCIDENTAL_LGUS,
  prefToRow,
  rowToPref,
  DEFAULT_BUDGET_THRESHOLDS,
} from "../lib/consts.js";
import {
  evaluateMealForGroup,
  evaluateListingForGroup,
  filterGroupMeals,
  summarizeGroupRequirements,
} from "../lib/group.js";
import {
  classifyListingPrice,
  normalizedPerPersonPerDay,
  summarizeExpenseMonitoring,
  compareTransportOptions,
} from "../lib/budget.js";
import { processFeedback } from "../lib/feedback.js";
import {
  advanceItemStatus,
  canReviewItem,
  isDayResolved,
} from "../lib/monitoring.js";

test("Phase 3: Negros Occidental LGU list has 29 LGUs and excludes Basay", () => {
  assert.equal(NEGROS_OCCIDENTAL_LGUS.length, 29);
  assert.equal(NEGROS_OCCIDENTAL_LGUS.includes("Basay"), false);
  assert.equal(NEGROS_OCCIDENTAL_LGUS.includes("Bacolod City"), true);
  assert.equal(NEGROS_OCCIDENTAL_LGUS.includes("Sipalay City"), true);

  const row = prefToRow({
    dest: "Silay City",
    interests: ["Heritage", "Culinary"],
    acc: "Hotel",
    transport: "Jeepney",
    meal: "Café",
    level: "Moderate",
    style: "Cultural",
    pace: "Moderate",
    dietary: ["Vegan"],
    familyFriendly: true,
  });
  const parsed = rowToPref(row);
  assert.deepEqual(parsed.dietary, ["Vegan"]);
  assert.equal(parsed.familyFriendly, true);
});

test("Phase 5: Mixed-diet group (Vegan + Vegetarian + 2 Unrestricted) compatibility", () => {
  const groupPrefs = [
    { TravelerID: 1, TravelerName: "Mia", DietaryRequirements: "Vegan", MandatoryConstraints: ["Vegan"] },
    { TravelerID: 2, TravelerName: "Eli", DietaryRequirements: "Vegetarian", MandatoryConstraints: ["Vegetarian"] },
    { TravelerID: 3, TravelerName: "Juan", DietaryRequirements: "None", MandatoryConstraints: [] },
    { TravelerID: 4, TravelerName: "Carlo", DietaryRequirements: "None", MandatoryConstraints: [] },
  ];

  const meals = [
    { MealID: 5, MealName: "Chicken Inasal Dinner", VeganOptions: false, VegetarianOptions: false, IsFullyVegan: false },
    { MealID: 9, MealName: "Heritage Café Breakfast", VeganOptions: true, VegetarianOptions: true, IsFullyVegan: false },
  ];

  const res = filterGroupMeals(meals, groupPrefs);
  assert.equal(res.compatible.length, 1);
  assert.equal(res.compatible[0].MealID, 9);
  assert.equal(res.excluded.length, 1);
  assert.equal(res.excluded[0].conflicts.length, 2); // Mia and Eli flagged
  assert.equal(res.hasConflict, false);

  const conflictOnly = filterGroupMeals([meals[0]], groupPrefs);
  assert.equal(conflictOnly.hasConflict, true);
  assert.match(conflictOnly.conflictSummary, /mandatory dietary constraints/i);

  const accessCheck = evaluateListingForGroup(
    { DestinationID: 31 },
    { WheelchairAccessible: false },
    [{ TravelerID: 2, TravelerName: "Eli", AccessibilityRequirements: "Wheelchair", MandatoryConstraints: ["WheelchairAccessible"] }]
  );
  assert.equal(accessCheck.compatible, false);

  const summary = summarizeGroupRequirements(
    [
      { TravelerID: 1, TravelerName: "Mia", SubmissionStatus: "Organizer-Entered" },
      { TravelerID: 2, TravelerName: "Eli", SubmissionStatus: "Submitted" },
    ],
    { 1: groupPrefs[0], 2: groupPrefs[1] }
  );
  assert.deepEqual(summary.groupMandatory, ["Vegan", "Vegetarian"]);
});

test("Phase 6: Catalog-based budget classification, expense monitoring, and transport ranking", () => {
  assert.equal(classifyListingPrice("Accommodation", 900, DEFAULT_BUDGET_THRESHOLDS), "Budget-Friendly");
  assert.equal(classifyListingPrice("Accommodation", 2500, DEFAULT_BUDGET_THRESHOLDS), "Mid-Range");
  assert.equal(classifyListingPrice("Accommodation", 4800, DEFAULT_BUDGET_THRESHOLDS), "High-End");
  assert.equal(classifyListingPrice("Activity", null, DEFAULT_BUDGET_THRESHOLDS), null);

  assert.equal(normalizedPerPersonPerDay(12000, 4, 3), 1000);

  const mon = summarizeExpenseMonitoring(5000, 4500, [
    { ExpenseCategory: "Meals", ExpenseAmount: 3200, IsActual: true },
    { ExpenseCategory: "Lodging", ExpenseAmount: 2500, IsActual: true },
  ]);
  assert.equal(mon.actualTotal, 5700);
  assert.equal(mon.isOverBudget, true);
  assert.equal(mon.overageAmount, 700);

  const ranked = compareTransportOptions(
    [
      { TransportID: 1, TransportType: "Jeepney", Fare: 15, EstimatedDuration: 25, Transfers: 1, PassengerCapacity: 18, AccessibilityInfo: "Limited wheelchair access", AvailabilityStatus: "Available" },
      { TransportID: 3, TransportType: "Taxi", Fare: 150, EstimatedDuration: 15, Transfers: 0, PassengerCapacity: 4, AccessibilityInfo: "Foldable wheelchair", AvailabilityStatus: "Available" },
    ],
    { travelers: 4, needAccessible: true }
  );
  // Taxi wins when accessibility and 0 transfers matter, even though Jeepney is cheaper
  assert.equal(ranked[0].option.TransportID, 3);
});

test("Phase 7: Automatic feedback processing, verification requests, and safety escalation", () => {
  // 1. Safety complaint escalates immediately on first report
  const safetyRes = processFeedback({
    FeedbackID: 3,
    FeedbackScope: "SafetyComplaint",
    FeedbackCategory: "Safety",
    TargetType: "destination",
    TargetID: 31,
    IsSafetyIssue: true,
    Message: "Slippery unlit stairs reported.",
  });
  assert.equal(safetyRes.priority, "Critical");
  assert.ok(safetyRes.actions.some((a) => a.ActionType === "SafetyEscalation"));

  // 2. Inaccuracy report creates pending verification request without mutating public catalog
  const inaccRes = processFeedback({
    FeedbackID: 2,
    FeedbackScope: "InaccuracyReport",
    FeedbackCategory: "ListingAccuracy",
    TargetType: "activity",
    TargetID: 3,
    ReportedField: "OpeningTime",
    Message: "Closed on holiday.",
  });
  assert.equal(inaccRes.verificationRequest.Status, "Pending");
  assert.equal(inaccRes.verificationRequest.TargetID, 3);

  // 3. Low rating on one establishment penalizes only that listing, not the category
  const lowRating = processFeedback({
    FeedbackID: 4,
    FeedbackScope: "GeneralTrip",
    FeedbackCategory: "Dining",
    TargetType: "meal_option",
    TargetID: 5,
    ActivityType: "Culinary",
    Rating: 2,
    Message: "Slow service at this branch.",
  });
  assert.equal(lowRating.updatedSignals.penalizedListings.length, 1);
  assert.equal(lowRating.updatedSignals.strengthenedTags.length, 0);
});

test("Phase 8: Sequential itinerary monitoring and end-of-day resolution", () => {
  const dayItems = [
    { ItineraryItemID: 1, SequenceNumber: 1, ItemStatus: "Planned" },
    { ItineraryItemID: 2, SequenceNumber: 2, ItemStatus: "Planned" },
  ];

  // Cannot complete #2 before #1 is resolved
  const outOfOrder = advanceItemStatus(dayItems, 2, "Completed");
  assert.equal(outOfOrder.ok, false);

  // Skip #1, then complete #2
  assert.equal(advanceItemStatus(dayItems, 1, "Skipped", "Rain").ok, true);
  assert.equal(canReviewItem(dayItems[0]), false);

  // Skipped item cannot be marked Completed
  assert.equal(advanceItemStatus(dayItems, 1, "Completed").ok, false);

  // #2 can now be completed
  assert.equal(advanceItemStatus(dayItems, 2, "Completed").ok, true);
  assert.equal(canReviewItem(dayItems[1]), true);
  assert.equal(isDayResolved(dayItems), true);
});
