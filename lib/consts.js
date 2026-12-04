export const PACE = ["Relaxed", "Moderate", "Fast-Paced"];
export const INTS = ["Heritage", "Culinary", "Nature", "Coastal"];
export const ACC_TYPES = ["Budget Inn", "Hotel", "Resort"];
export const ACC_RANGE = { "Budget Inn": "₱500–1,200 / night", Hotel: "₱1,500–3,000 / night", Resort: "₱3,500+ / night" };
export const TRANSPORTS = ["Jeepney", "Tricycle", "Taxi"];
export const CUISINES = ["Local Cuisine", "Street Food", "Café", "Hotel Dining"];
export const LEVELS = ["Budget", "Moderate", "Premium"];
export const STYLES = ["Leisure", "Adventure", "Cultural"];
export const BD = { "Admin-Maintained": "bg-bg2 text-tx2", Estimated: "bg-ebg text-efg", Live: "bg-ev text-ok", Cached: "bg-af text-br" };
export const prefToRow = (p) => ({ PreferredDestination: p.dest || null, PreferredActivityType: p.interests.join(","), PreferredAccommodationType: p.acc, PreferredTransportType: p.transport, PreferredMealPreference: p.meal, PreferredBudgetLevel: p.level, PreferredTravelStyle: p.style, TravelPace: p.pace });
export const rowToPref = (r) => ({ dest: r?.PreferredDestination || "", interests: (r?.PreferredActivityType || "Heritage,Culinary").split(",").filter(Boolean), acc: r?.PreferredAccommodationType || "Hotel", transport: r?.PreferredTransportType || "Jeepney", meal: r?.PreferredMealPreference || "Local Cuisine", level: r?.PreferredBudgetLevel || "Moderate", style: r?.PreferredTravelStyle || "Leisure", pace: r?.TravelPace || "Moderate" });
export const CURS = { PHP: { s: "₱", r: 1 }, USD: { s: "$", r: 0.0175 }, EUR: { s: "€", r: 0.016 }, JPY: { s: "¥", r: 2.6 } };
// Default system rules, used by "Reset to defaults". The live rules are stored in the system_rule table.
export const RULES0 = {
  speedKmh: 25, circuity: 1.3, mealMinutes: 60, maxDays: 7,
  breakfastStart: 480, dinnerStart: 1110, minMorning: 570, minAfternoon: 780, minEvening: 1020,
  tricycleCapacity: 3, taxiCapacity: 4,
  alloc: { lodging: 0.4, meals: 0.25, activities: 0.2, transport: 0.1, other: 0.05 },
  weights: { pref: 0.3, budget: 0.3, schedule: 0.15, data: 0.1, route: 0.15 },
};
