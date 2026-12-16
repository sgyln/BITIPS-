-- =============================================================================
-- BITIPS Indexes, Foreign Key Verification & Views
-- =============================================================================

-- Core performance indexes
CREATE INDEX IF NOT EXISTS idx_destination_city ON public.destination ("City");
CREATE INDEX IF NOT EXISTS idx_destination_origin ON public.destination ("RecordOrigin", "Status");
CREATE INDEX IF NOT EXISTS idx_activity_dest ON public.activity ("DestinationID");
CREATE INDEX IF NOT EXISTS idx_accommodation_dest ON public.accommodation ("DestinationID");
CREATE INDEX IF NOT EXISTS idx_meal_dest ON public.meal_option ("DestinationID");
CREATE INDEX IF NOT EXISTS idx_transport_dest ON public.transport_option ("DestinationID", "TransportLevel");
CREATE INDEX IF NOT EXISTS idx_itinerary_user ON public.itinerary ("UserID");
CREATE INDEX IF NOT EXISTS idx_itinerary_item_it ON public.itinerary_item ("ItineraryID", "ItemDate");
CREATE INDEX IF NOT EXISTS idx_trip_traveler_it ON public.trip_traveler ("ItineraryID");
CREATE INDEX IF NOT EXISTS idx_expense_it ON public.expense ("ItineraryID", "IsActual");
CREATE INDEX IF NOT EXISTS idx_feedback_safety ON public.itinerary_feedback ("IsSafetyIssue", "PriorityLevel");
CREATE INDEX IF NOT EXISTS idx_verification_status ON public.listing_verification_request ("Status", "PriorityLevel");
CREATE INDEX IF NOT EXISTS idx_listing_price_cat ON public.listing_price ("ServiceType", "BudgetCategoryID");

-- Analytical view separating real vs synthetic data
CREATE OR REPLACE VIEW public.v_catalog_summary AS
SELECT
  d."City" AS city_municipality,
  count(DISTINCT d."DestinationID") AS total_destinations,
  count(DISTINCT a."ActivityID") AS total_activities,
  count(DISTINCT ac."AccommodationID") AS total_accommodations,
  count(DISTINCT m."MealID") AS total_meals,
  count(DISTINCT t."TransportID") AS total_transport_options
FROM public.destination d
LEFT JOIN public.activity a ON a."DestinationID" = d."DestinationID"
LEFT JOIN public.accommodation ac ON ac."DestinationID" = d."DestinationID"
LEFT JOIN public.meal_option m ON m."DestinationID" = d."DestinationID"
LEFT JOIN public.transport_option t ON t."DestinationID" = d."DestinationID"
WHERE d."Province" = 'Negros Occidental' AND d."IsSynthetic" = false
GROUP BY d."City"
ORDER BY d."City";
