# BITIPS Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    negros_occidental_lgu ||--o{ destination : "City"
    profiles ||--|| user_preference : "UserID"
    profiles ||--o{ itinerary : "UserID"
    profiles ||--o{ audit_log : "UserID"
    destination ||--o{ activity : "DestinationID"
    destination ||--o{ accommodation : "DestinationID"
    destination ||--o{ meal_option : "DestinationID"
    destination ||--o{ transport_option : "DestinationID"
    itinerary ||--|| trip_budget : "ItineraryID"
    itinerary ||--o{ itinerary_item : "ItineraryID"
    itinerary ||--o{ trip_traveler : "ItineraryID"
    itinerary ||--o{ traveler_invitation : "ItineraryID"
    itinerary ||--o{ trip_day_preference : "ItineraryID"
    itinerary ||--o{ itinerary_feedback : "ItineraryID"
    trip_traveler ||--|| traveler_preference : "TravelerID"
    trip_budget ||--o{ daily_budget : "BudgetID"
    trip_budget ||--o{ expense : "BudgetID"
    budget_category ||--o{ budget_threshold : "BudgetCategoryID"
    budget_category ||--o{ listing_price : "BudgetCategoryID"
    transport_option ||--o{ transport_route : "TransportID"
    transport_route ||--o{ transport_schedule : "TransportRouteID"
    itinerary_feedback ||--o{ feedback_action : "FeedbackID"
    itinerary_feedback ||--o{ listing_verification_request : "FeedbackID"
```
