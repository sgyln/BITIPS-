// Phase 6: Catalog-Based Budget Classification, Expense Monitoring & Transport Comparison
import { DEFAULT_BUDGET_THRESHOLDS } from "./consts.js";

/**
 * Classifies a listing price using configurable catalog thresholds.
 * Returns null if price is unknown (NULL).
 */
export function classifyListingPrice(serviceType, price, thresholds = DEFAULT_BUDGET_THRESHOLDS) {
  if (price === null || price === undefined || Number.isNaN(Number(price))) return null;
  const rules = thresholds[serviceType] || [];
  const amt = Number(price);
  for (const r of rules) {
    const aboveMin = amt >= r.min;
    const belowMax = r.max === null || r.max === undefined || amt <= r.max;
    if (aboveMin && belowMax) return r.category;
  }
  return "Mid-Range";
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
  const actualRows = expenses.filter((e) => e.IsActual !== false);
  const actualTotal = actualRows.reduce((s, e) => s + Number(e.ExpenseAmount || 0), 0);
  const byCategory = {};
  for (const e of actualRows) {
    const cat = e.ExpenseCategory || "Other";
    byCategory[cat] = (byCategory[cat] || 0) + Number(e.ExpenseAmount || 0);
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
  };
}

/**
 * Ranks local and inter-city transportation options using price, duration,
 * transfers, capacity, and accessibility — not simply the cheapest fare.
 */
export function compareTransportOptions(options = [], { travelers = 1, needAccessible = false } = {}) {
  const valid = options.filter((t) => t.AvailabilityStatus !== "Archived" && t.AvailabilityStatus !== "Unavailable");
  if (!valid.length) return [];

  const maxFare = Math.max(1, ...valid.map((t) => Number(t.Fare || 0)));
  const maxMins = Math.max(1, ...valid.map((t) => Number(t.EstimatedDuration || 30)));

  return valid
    .map((t) => {
      const fare = t.Fare == null ? maxFare * 0.5 : Number(t.Fare);
      const mins = Number(t.EstimatedDuration || 30);
      const transfers = Number(t.Transfers || 0);
      const capOk = !t.PassengerCapacity || t.PassengerCapacity >= travelers;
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
