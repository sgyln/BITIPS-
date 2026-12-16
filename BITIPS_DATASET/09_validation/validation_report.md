# BITIPS Dataset Validation Report

- **Validation Status:** PASSED (0 errors)
- **Destinations:** 54 records across 13 Negros Occidental cities/municipalities
- **Establishments (sub-locations):** 39 records
- **Activities:** 25 records
- **Accommodations:** 9 records
- **Restaurants / Meal Options:** 16 records
- **Transportation Options:** 14 records (Local & Inter-City)
- **Budget Categories / Listing Prices:** 3 categories, 11 price mappings
- **Synthetic Test Records:** 3 users, 3 preferences, 4 group travelers, 2 trips, 4 itinerary items, 2 expenses, 1 reviews, 3 feedback items, 3 feedback actions

## Geographic & Integrity Checks
- Province restricted to `Negros Occidental`: **Verified**
- `Basay` (Negros Oriental) excluded: **Verified**
- `Dumaguete` (Negros Oriental) excluded from main catalog: **Verified**
- All `DestinationID` foreign keys resolve cleanly: **Verified**
- All synthetic test records flagged `IsSynthetic = True`: **Verified**
