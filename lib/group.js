// Phase 5: Group Travel Management & Mandatory Constraint Compatibility

/**
 * Evaluates whether a restaurant/meal option satisfies all mandatory dietary
 * requirements across every individual traveler in a group.
 * Does NOT collapse the group into a single dietary label.
 */
// A readable name for conflict messages, even when a traveler has no name or ID yet.
const travelerLabel = (tp, list = []) => tp.TravelerName || (tp.TravelerID != null ? `Traveler #${tp.TravelerID}` : `Traveler ${Math.max(1, list.indexOf(tp) + 1)}`);

export function evaluateMealForGroup(meal, travelerPrefs = []) {
  const conflicts = [];
  for (const tp of travelerPrefs) {
    const reqs = Array.isArray(tp.MandatoryConstraints) ? tp.MandatoryConstraints : [];
    const diet = String(tp.DietaryRequirements || "").toLowerCase();

    if (diet.includes("vegan") || reqs.includes("Vegan")) {
      if (meal.VeganOptions !== true && meal.IsFullyVegan !== true) {
        conflicts.push({ traveler: travelerLabel(tp, travelerPrefs), reason: "No verified vegan menu option" });
      }
    } else if (diet.includes("vegetarian") || reqs.includes("Vegetarian")) {
      if (meal.VegetarianOptions !== true && meal.VeganOptions !== true && meal.IsFullyVegan !== true) {
        conflicts.push({ traveler: travelerLabel(tp, travelerPrefs), reason: "No verified vegetarian menu option" });
      }
    }
    if (diet.includes("halal") || reqs.includes("Halal")) {
      if (meal.HalalVerified !== true) {
        conflicts.push({ traveler: travelerLabel(tp, travelerPrefs), reason: "Halal status is not verified" });
      }
    }
  }
  return {
    compatible: conflicts.length === 0,
    conflicts,
  };
}

/**
 * Evaluates an accommodation, activity, or destination against mandatory
 * accessibility, pet, child-friendly, and intensity constraints.
 */
export function evaluateListingForGroup(listing, meta = {}, travelerPrefs = []) {
  const conflicts = [];
  for (const tp of travelerPrefs) {
    const name = travelerLabel(tp, travelerPrefs);
    const reqs = Array.isArray(tp.MandatoryConstraints) ? tp.MandatoryConstraints : [];
    const access = String(tp.AccessibilityRequirements || "").toLowerCase();

    if (access.includes("wheelchair") || reqs.includes("WheelchairAccessible")) {
      if (meta.WheelchairAccessible !== true) {
        conflicts.push({ traveler: name, reason: "Wheelchair accessibility not confirmed" });
      }
    }
    if (reqs.includes("PetFriendly") && meta.PetFriendly !== true) {
      conflicts.push({ traveler: name, reason: "Pet-friendly policy not confirmed" });
    }
    if (reqs.includes("ChildFriendly") && meta.ChildFriendly === false) {
      conflicts.push({ traveler: name, reason: "Not suitable for children" });
    }
    if (reqs.includes("LowIntensity") && meta.ActivityIntensity === "High") {
      conflicts.push({ traveler: name, reason: "Activity intensity exceeds traveler limit" });
    }
  }
  return { compatible: conflicts.length === 0, conflicts };
}

/**
 * Filters a list of meal options for a group and returns compatible options
 * plus conflict explanations if none satisfy every mandatory requirement.
 */
export function filterGroupMeals(meals, travelerPrefs = []) {
  const compatible = [];
  const excluded = [];
  for (const m of meals) {
    const res = evaluateMealForGroup(m, travelerPrefs);
    if (res.compatible) compatible.push(m);
    else excluded.push({ meal: m, conflicts: res.conflicts });
  }
  return {
    compatible,
    excluded,
    hasConflict: compatible.length === 0 && meals.length > 0,
    conflictSummary: compatible.length === 0 && meals.length > 0
      ? "No restaurant/meal option satisfies all mandatory dietary constraints for the group."
      : null,
  };
}

/**
 * Merges organizer-entered and invited-traveler preference records into one
 * unified group summary without overwriting individual constraints.
 */
export function summarizeGroupRequirements(travelers = [], prefsByTravelerId = {}) {
  const mandatory = new Set();
  const flexible = new Set();
  const individual = [];

  for (const t of travelers) {
    const p = prefsByTravelerId[t.TravelerID] || {};
    (p.MandatoryConstraints || []).forEach((c) => mandatory.add(c));
    (p.FlexiblePreferences || []).forEach((c) => flexible.add(c));
    individual.push({
      TravelerID: t.TravelerID,
      TravelerName: t.TravelerName,
      SubmissionStatus: t.SubmissionStatus,
      DietaryRequirements: p.DietaryRequirements || null,
      AccessibilityRequirements: p.AccessibilityRequirements || null,
      MandatoryConstraints: p.MandatoryConstraints || [],
      FlexiblePreferences: p.FlexiblePreferences || [],
    });
  }
  return {
    groupMandatory: [...mandatory],
    groupFlexible: [...flexible],
    individual,
  };
}
