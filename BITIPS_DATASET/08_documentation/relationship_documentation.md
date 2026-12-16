# BITIPS Primary & Foreign Key Documentation

- **`negros_occidental_lgu."CityMunicipality"`** is referenced by `destination."City"` and `tour_guide."CityMunicipality"`, guaranteeing every catalog record belongs to Negros Occidental.
- **`destination."ParentDestinationID"`** self-references `destination."DestinationID"` to represent `Province -> City/Municipality -> Destination -> Specific Location`.
- **`itinerary_item`** enforces `num_nonnulls("ActivityID","AccommodationID","MealID","TransportID","TourGuideID") = 1` so every scheduled item maps cleanly to one catalog service.
- **`trip_traveler`** links to `itinerary` (`ON DELETE CASCADE`) and optionally `profiles`, while `traveler_preference` stores per-traveler dietary, accessibility, and mandatory constraints (`MandatoryConstraints` JSONB).
- **`listing_price`** links to `budget_category` and exactly one catalog item (`ActivityID`, `AccommodationID`, `MealID`, or `TransportID`).
- **`feedback_action`** links to `itinerary_feedback` or `place_review` to audit every automatic processing step.
