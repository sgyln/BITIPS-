# Budget Test Cases
1. **Catalog-Based Classification**: Accommodations (`900` Budget Inn, `2500` Hotel, `4800` Resort) and Meals (`120` Carinderia, `280` Café, `950` Hotel Rooftop) map to `budget_category` via `listing_price` and `budget_threshold`.
2. **Normalized Per-Person-Per-Day Comparison**: `TotalBudget / (Travelers * Days)` is used only for high-level trip comparison, never replacing service-specific pricing bases (`Per Room Per Night`, `Per Person Per Meal`, `Per Vehicle`).
3. **Planned vs Actual Separation**: Overspending in `expense` (`IsActual = TRUE`) updates budget monitoring without mutating the catalog classification of the listings.
