# BITIPS Data Dictionary (Extended Schema)

All 17 existing tables from `supabase/migrations/0001_schema.sql` are preserved and extended in `01_schema/database_schema.sql`.

| Group | Tables | Key Purpose |
|---|---|---|
| Geography | `negros_occidental_lgu` | 29 official Negros Occidental cities/municipalities (excludes Basay, NegOr) |
| Users & Preferences | `profiles`, `user_preference`, `preference_category`, `preference_option`, `audit_log` | Traveler profiles, onboarding, progressive preferences, audit trail |
| Catalog | `destination`, `activity`, `accommodation`, `meal_option`, `listing_category`, `listing_tag`, `listing_tag_assignment`, `listing_dietary_option`, `listing_accessibility`, `listing_facility` | Verified/estimated Negros Occidental catalog with multi-tag & dietary flags |
| Transportation & Guides | `transport_option`, `transport_route`, `transport_schedule`, `tour_guide`, `tour_guide_booking`, `transport_booking` | Local & inter-city transport, schedules, fares, and tour guides |
| Planning & Group Travel | `itinerary`, `itinerary_item`, `trip_generation_request`, `trip_day_preference`, `trip_traveler`, `traveler_preference`, `traveler_invitation`, `route` | Shared generation engine, manual/explore modes, individual & group constraints |
| Budget & Payments | `budget_category`, `budget_threshold`, `listing_price`, `trip_budget`, `daily_budget`, `expense`, `booking`, `transaction`, `availability`, `pdf_report` | Catalog-based budget classification, planned vs actual expenses, sandbox payments |
| Feedback & Verification | `place_review`, `transport_review`, `itinerary_feedback`, `feedback_action`, `listing_verification_request` | Automatic feedback categorization, preference updates, safety escalation, verification queue |
