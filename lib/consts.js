export const PACE = ["Relaxed", "Moderate", "Fast-Paced"];
export const INTS = ["Heritage", "Culinary", "Nature", "Coastal"];
export const ACC_TYPES = ["Budget Inn", "Hotel", "Resort"];
export const ACC_RANGE = { "Budget Inn": "₱500–1,200 / night", Hotel: "₱1,500–3,000 / night", Resort: "₱3,500+ / night" };
export const TRANSPORTS = ["Jeepney", "Tricycle", "Taxi"];
export const CUISINES = ["Local Cuisine", "Street Food", "Café", "Hotel Dining"];
export const LEVELS = ["Budget", "Moderate", "Premium"];
export const STYLES = ["Leisure", "Adventure", "Cultural"];
export const BD = { "Admin-Maintained": "bg-bg2 text-tx2", Estimated: "bg-ebg text-efg", Live: "bg-ev text-ok", Cached: "bg-af text-br" };
export const prefToRow = (p) => ({ PreferredDestination: p.dest || null, PreferredActivityType: p.interests.join(","), PreferredAccommodationType: p.acc, PreferredTransportType: p.transport, PreferredMealPreference: p.meal, PreferredBudgetLevel: p.level, PreferredTravelStyle: p.style, TravelPace: p.pace, ...(p.dietary !== undefined ? { DietaryPreferences: p.dietary.join(",") } : {}), ...(p.environment !== undefined ? { PreferredEnvironment: p.environment } : {}), ...(p.atmosphere !== undefined ? { PreferredAtmosphere: p.atmosphere } : {}), ...(p.intensity !== undefined ? { ActivityIntensity: p.intensity } : {}), ...(p.accessibility !== undefined ? { AccessibilityRequirements: p.accessibility } : {}), ...(p.familyFriendly !== undefined ? { FamilyFriendlyRequired: !!p.familyFriendly } : {}), ...(p.petFriendly !== undefined ? { PetFriendlyRequired: !!p.petFriendly } : {}) });
export const rowToPref = (r) => ({ dest: r?.PreferredDestination || "", interests: (r?.PreferredActivityType || "Heritage,Culinary").split(",").filter(Boolean), acc: r?.PreferredAccommodationType || "Hotel", transport: r?.PreferredTransportType || "Jeepney", meal: r?.PreferredMealPreference || "Local Cuisine", level: r?.PreferredBudgetLevel || "Moderate", style: r?.PreferredTravelStyle || "Leisure", pace: r?.TravelPace || "Moderate", dietary: (r?.DietaryPreferences || "").split(",").filter(Boolean), environment: r?.PreferredEnvironment || "", atmosphere: r?.PreferredAtmosphere || "", intensity: r?.ActivityIntensity || "Moderate", accessibility: r?.AccessibilityRequirements || "", familyFriendly: !!r?.FamilyFriendlyRequired, petFriendly: !!r?.PetFriendlyRequired });

export const NEGROS_OCCIDENTAL_LGUS = [
  "Bacolod City", "Silay City", "Talisay City", "Murcia", "Don Salvador Benedicto",
  "Bago City", "La Carlota City", "Victorias City", "San Carlos City", "Sagay City",
  "Cadiz City", "Sipalay City", "Kabankalan City", "Cauayan", "Hinoba-an",
  "Pulupandan", "Valladolid", "Hinigaran", "Himamaylan City", "Ilog",
  "Isabela", "Moises Padilla", "Pontevedra", "Binalbagan", "E.B. Magalona",
  "Manapla", "Toboso", "Calatrava", "Candoni",
];
export const DIETARY_OPTIONS = ["Vegan", "Vegetarian", "Seafood", "Halal", "None"];
export const ENVIRONMENTS = ["Indoor", "Outdoor", "Nature", "Urban", "Countryside", "Mountain", "Coastal"];
export const ATMOSPHERES = ["Quiet", "Romantic", "Social", "Lively", "Relaxing"];
export const INTENSITIES = ["Low", "Moderate", "High"];
export const ITEM_STATUSES = ["Planned", "In progress", "Completed", "Skipped", "Cancelled", "Adjusted", "Booked"];
export const FEEDBACK_SCOPES = ["EndOfDay", "GeneralTrip", "InaccuracyReport", "SafetyComplaint"];
export const DEFAULT_BUDGET_THRESHOLDS = {
  Accommodation: [
    { category: "Budget-Friendly", min: 0, max: 1200, basis: "Per Room Per Night" },
    { category: "Mid-Range", min: 1201, max: 3000, basis: "Per Room Per Night" },
    { category: "High-End", min: 3001, max: null, basis: "Per Room Per Night" },
  ],
  Restaurant: [
    { category: "Budget-Friendly", min: 0, max: 200, basis: "Per Person Per Meal" },
    { category: "Mid-Range", min: 201, max: 500, basis: "Per Person Per Meal" },
    { category: "High-End", min: 501, max: null, basis: "Per Person Per Meal" },
  ],
  Activity: [
    { category: "Budget-Friendly", min: 0, max: 200, basis: "Per Person" },
    { category: "Mid-Range", min: 201, max: 800, basis: "Per Person" },
    { category: "High-End", min: 801, max: null, basis: "Per Person" },
  ],
  Transportation: [
    { category: "Budget-Friendly", min: 0, max: 50, basis: "Per Person" },
    { category: "Mid-Range", min: 51, max: 250, basis: "Per Vehicle" },
    { category: "High-End", min: 251, max: null, basis: "Per Trip" },
  ],
};
export const CURS = { PHP: { s: "₱", r: 1 }, USD: { s: "$", r: 0.0175 }, EUR: { s: "€", r: 0.016 }, JPY: { s: "¥", r: 2.6 } };
// Default system rules, used by "Reset to defaults". The live rules are stored in the system_rule table.
export const RULES0 = {
  speedKmh: 25, circuity: 1.3, mealMinutes: 60, maxDays: 7, maxTravelers: 5,
  breakfastStart: 480, dinnerStart: 1110, minMorning: 570, minAfternoon: 780, minEvening: 1020,
  tricycleCapacity: 3, taxiCapacity: 4,
  alloc: { lodging: 0.4, meals: 0.25, activities: 0.2, transport: 0.1, other: 0.05 },
  weights: { pref: 0.3, budget: 0.3, schedule: 0.15, data: 0.1, route: 0.15 },
};

// Group size limit for one itinerary (travelers per trip).
export const MAX_TRAVELERS = 5;
export const travelerLimit = (rules) => Number.isInteger(Number(rules?.maxTravelers)) && Number(rules.maxTravelers) >= 1 && Number(rules.maxTravelers) <= 10 ? Number(rules.maxTravelers) : MAX_TRAVELERS;
export const MAX_BUDGET = 10000000;
