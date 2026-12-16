# Data Source & Verification Report

## Provenance Rules Applied
1. **Existing Pilot Catalog (`supabase/migrations/0004_seed_catalog.sql`)**: Preserved IDs 1–36 (`destinations`), 1–17 (`activities`), 1–9 (`accommodations`), 1–16 (`meal_option`), and 1–9 (`transport_option`). Dumaguete City (ID 37, Negros Oriental) was excluded from the Negros Occidental main catalog.
2. **Geographic Validation**: `negros_occidental_lgu` enforces the 29 official cities/municipalities of Negros Occidental. Basay (Negros Oriental) is excluded.
3. **Unknown Values**: Unverified fares, schedules, addresses, contact numbers, and dietary flags (e.g., Halal verification, unknown vegan status) are stored as `NULL` rather than fabricated.
4. **Synthetic Test Records**: All user profiles (`101–103`), group travelers, trips (`1001–1002`), expenses, reviews, and feedback records are explicitly flagged with `IsSynthetic = TRUE` and `SYNTHETIC_TEST` markers.
