// Phase 6: Catalog-Based Budget Classification, Expense Monitoring & Transport Comparison
import { DEFAULT_BUDGET_THRESHOLDS } from "./consts.js";
import { costFor, pricingOf } from "./pricing.js";

/**
 * Classifies a listing price using configurable catalog thresholds.
 * Returns null if price is unknown (NULL).
 */
export function classifyListingPrice(serviceType, price, thresholds = DEFAULT_BUDGET_THRESHOLDS) {
  if (price === null || price === undefined || price === "" || !Number.isFinite(Number(price))) return null;
  const amt = Number(price);
  if (amt < 0) return null; // negative prices are invalid data, never a tier
  // Tiers are contiguous: each tier runs up to and including its max, so values between
  // one tier's max and the next tier's min (e.g. 1200.50) belong to the next tier.
  const rules = [...(thresholds[serviceType] || [])].sort((a, b) => (a.min ?? 0) - (b.min ?? 0));
  for (const r of rules) {
    if (r.max === null || r.max === undefined || amt <= r.max) return r.category;
  }
  return rules.length ? rules[rules.length - 1].category : null;
}

/**
 * Normalized per-person-per-day comparison helper.
 * Used for trip-level comparisons without replacing service-specific pricing bases.
 */
export function normalizedPerPersonPerDay(totalBudget, travelers, days) {
  if (!travelers || !days) return 0;
  return Number((Number(totalBudget) / (travelers * days)).toFixed(2));
}

/**
 * Compares planned/estimated expenses against actual recorded expenses.
 * Budget monitoring remains strictly separate from catalog classification.
 */
export function summarizeExpenseMonitoring(totalBudget, estimatedTotal, expenses = []) {
  // Rows with a missing, non-numeric or negative amount are skipped (and counted) instead of turning totals into NaN.
  const amount = (e) => Number(e.ExpenseAmount);
  const isValid = (e) => e.ExpenseAmount !== null && e.ExpenseAmount !== undefined && e.ExpenseAmount !== "" && Number.isFinite(amount(e)) && amount(e) >= 0;
  const actualRows = expenses.filter((e) => e.IsActual !== false && isValid(e));
  const invalidCount = expenses.filter((e) => e.IsActual !== false && !isValid(e)).length;
  const actualTotal = actualRows.reduce((s, e) => s + amount(e), 0);
  const byCategory = {};
  for (const e of actualRows) {
    const cat = e.ExpenseCategory || "Other";
    byCategory[cat] = (byCategory[cat] || 0) + amount(e);
  }
  const remaining = Number(totalBudget) - actualTotal;
  return {
    totalBudget: Number(totalBudget),
    estimatedTotal: Number(estimatedTotal),
    actualTotal,
    remaining,
    isOverBudget: remaining < 0,
    overageAmount: remaining < 0 ? Math.abs(remaining) : 0,
    byCategory,
    invalidCount,
  };
}

/**
 * Ranks local and inter-city transportation options using price, duration,
 * transfers, capacity, and accessibility — not simply the cheapest fare.
 */
export function compareTransportOptions(options = [], { travelers = 1, needAccessible = false } = {}) {
  const valid = options.filter((t) => t.AvailabilityStatus !== "Archived" && t.AvailabilityStatus !== "Unavailable");
  if (!valid.length) return [];

  // Compare what the whole party pays, using each fare's own unit (per person or per vehicle).
  const party = (t) => (t.Fare == null ? null : costFor(t, "transport", travelers).cost);
  const maxFare = Math.max(1, ...valid.map((t) => Number(party(t) || 0)));
  const maxMins = Math.max(1, ...valid.map((t) => Number(t.EstimatedDuration || 30)));

  return valid
    .map((t) => {
      const fare = t.Fare == null ? maxFare * 0.5 : party(t);
      const mins = Number(t.EstimatedDuration || 30);
      const transfers = Number(t.Transfers || 0);
      // A group can take more than one tricycle or taxi, so a per-vehicle fare is never "too small".
      const capOk = pricingOf(t, "transport").unit === "PerVehicle" || !t.PassengerCapacity || t.PassengerCapacity >= travelers;
      const accessOk = !needAccessible || (t.AccessibilityInfo && !/step-in required|limited/i.test(t.AccessibilityInfo));

      const priceScore = 1 - fare / (maxFare + 1);
      const timeScore = 1 - mins / (maxMins + 1);
      const transferScore = 1 / (1 + transfers);
      const suitabilityScore = (capOk ? 0.5 : 0.1) + (accessOk ? 0.5 : 0);

      const score = 0.25 * priceScore + 0.25 * timeScore + 0.2 * transferScore + 0.3 * suitabilityScore;
      return { option: t, score: Number(score.toFixed(4)), capOk, accessOk };
    })
    .sort((a, b) => b.score - a.score);
}
