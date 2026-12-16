// Regression tests for findings from BITIPS_Test_Cases.xlsx (price tier gaps, invalid input, group labels, feedback routing).
import test from "node:test";
import assert from "node:assert/strict";
import { classifyListingPrice, normalizedPerPersonPerDay, summarizeExpenseMonitoring } from "../lib/budget.js";
import { evaluateMealForGroup } from "../lib/group.js";
import { processFeedback } from "../lib/feedback.js";

test("PA: accommodation tiers have no gaps at the boundaries", () => {
  const c = (p) => classifyListingPrice("Accommodation", p);
  assert.equal(c(0), "Budget-Friendly");
  assert.equal(c(1200), "Budget-Friendly");
  assert.equal(c(1200.5), "Mid-Range");
  assert.equal(c(1201), "Mid-Range");
  assert.equal(c(3000), "Mid-Range");
  assert.equal(c(3000.5), "High-End");
  assert.equal(c(3001), "High-End");
});

test("PA: restaurant and activity decimals fall into the next tier", () => {
  assert.equal(classifyListingPrice("Restaurant", 200.5), "Mid-Range");
  assert.equal(classifyListingPrice("Restaurant", 500.5), "High-End");
  assert.equal(classifyListingPrice("Activity", 800.5), "High-End");
  assert.equal(classifyListingPrice("Activity", "150"), "Budget-Friendly");
});

test("PA: invalid prices are unclassified, not a tier", () => {
  for (const p of [null, undefined, "", -5, "abc", NaN, Infinity]) assert.equal(classifyListingPrice("Accommodation", p), null, String(p));
});

test("BG: per-person-per-day rounds to 2 decimals and guards zero", () => {
  assert.equal(normalizedPerPersonPerDay(1000, 3, 2), 166.67);
  assert.equal(normalizedPerPersonPerDay(1000, 0, 2), 0);
  assert.equal(normalizedPerPersonPerDay(1000, 2, 0), 0);
});

test("BG: bad expense rows never produce NaN totals", () => {
  const s = summarizeExpenseMonitoring(5000, 4000, [
    { ExpenseAmount: 1000, ExpenseCategory: "Food" },
    { ExpenseAmount: "abc", ExpenseCategory: "Food" },
    { ExpenseAmount: -50 },
    { ExpenseAmount: null },
    { ExpenseAmount: 500, IsActual: false },
  ]);
  assert.equal(s.actualTotal, 1000);
  assert.equal(s.remaining, 4000);
  assert.equal(s.invalidCount, 3);
  assert.equal(s.isOverBudget, false);
  assert.deepEqual(s.byCategory, { Food: 1000 });
});

test("GF: group conflicts name the traveler even without a saved id", () => {
  const meal = { MealName: "Lechon", IsVegan: false, Tags: [] };
  const named = evaluateMealForGroup(meal, [{ TravelerName: "Ana", DietaryRequirements: "vegan" }]);
  const unsaved = evaluateMealForGroup(meal, [{ DietaryRequirements: "vegan" }]);
  const toText = (r) => JSON.stringify(r);
  assert.match(toText(named), /Ana/);
  assert.match(toText(unsaved), /Traveler 1/);
  assert.doesNotMatch(toText(unsaved), /undefined/);
});

test("SI: an inaccuracy report with no target goes to manual review", () => {
  const r = processFeedback({ FeedbackScope: "InaccuracyReport", Message: "Price is wrong" });
  assert.equal(r.verificationRequest, null);
  assert.ok(r.actions.some((a) => a.ActionType === "ManualReview"), JSON.stringify(r.actions));
});

test("SI: an inaccuracy report with a target creates a verification request", () => {
  const r = processFeedback({ FeedbackScope: "InaccuracyReport", TargetType: "Activity", TargetID: 7, Message: "Closed" });
  assert.equal(r.verificationRequest.TargetType, "Activity");
  assert.equal(r.verificationRequest.TargetID, 7);
});
