# Group Trip Test Scenarios
1. **Mixed-Diet & Accessibility Group (`ItineraryID = 1002`)**: 4 travelers — Mia (Vegan), Juan (No restrictions), Eli (Vegetarian + Wheelchair accessible), Carlo (No restrictions).
   - **Expected behavior**: Restaurant recommendations evaluate menu compatibility for all 4 travelers (e.g., `Heritage Café Breakfast` with `VeganOptions = TRUE` and `VegetarianOptions = TRUE`), rather than marking the whole group vegan or ignoring Mia/Eli.
2. **Organizer-Entered + Invited Self-Submitted**: Travelers 1 & 4 are organizer-entered; Travelers 2 & 3 submit via `traveler_invitation` tokens into the same `trip_traveler` / `traveler_preference` tables.
