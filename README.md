# BITIPS — Next.js + Tailwind (aligned with *BITIPS_Final_revised.docx*)

Budget-Based Intelligent Travel Itinerary Planning System. Desktop web app + Admin Portal, pilot destinations Bacolod, Silay and Mambukal.

## Run locally
```bash
cp .env.example .env.local   # fill in the publishable (or anon) key from Supabase → Project Settings → API Keys
npm install
npm run dev                  # http://localhost:3000
```

## Deploy
Hosted on Vercel (project `bitips`), backed by Supabase. Pushing `main` deploys production; other branches get previews.
The Supabase ↔ Vercel integration supplies `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
Previews and production share one database.

### Supabase dashboard settings
- Authentication → URL Configuration: set **Site URL** to the production address and add `https://<production>/**` and `http://localhost:3000/**` to **Redirect URLs**.
- Authentication → Emails: set up custom SMTP (the built-in sender only reaches your Supabase team members), or turn **Confirm email** off.

### First administrator
Register through the app, then run in the Supabase SQL editor:
```sql
update public.profiles set "UserRole" = 'Administrator' where "Email" = 'you@example.com';
```

## Backend
`supabase/migrations/` holds the schema, Row Level Security, the image bucket and the pilot catalog.
`lib/db.js` loads the rows a user may read and writes each change as one transaction through `apply_changes` (still subject to RLS).

### Destinations, places and pricing units (migrations 0008 to 0010)
Apply `0008_catalog_hierarchy.sql`, `0009_pricing_units.sql` and `0010_admin_authorization.sql` **before** deploying the code that uses them. The admin catalog form writes `DestinationKind`, `PricingUnit` and `UnitCapacity`, which don't exist until they run.
- **Destinations and places:** `destination.DestinationKind` is `Destination` (a city or area you plan a trip to) or `Place` (an attraction or establishment inside one, linked by `ParentDestinationID`). Only destinations get a trip estimate, and trips can only start from one. The old "(main destination)" note is moved into this column.
- **Pricing units:** every activity, meal, stay and transport row has a `PricingUnit` (`PerPerson`, `PerRoomPerNight`, `PerVehicle`, `PerGroup`, `PerTrip`, `Free`) and an optional `UnitCapacity`. `lib/pricing.js` and the database function `public.unit_cost` use the same rule, so the planner, budget and payment agree. A missing price shows as "Price not listed", never as free.
- **One traveler catalog:** `lib/catalog.js` decides which rows travelers see and why the rest are hidden. Explore, Browse, destination pages, the planner and the admin "Travelers see" column all use it.
- **Admin checks in the database:** catalog, price, role, account status, verification and rule changes are written to the audit log by triggers, so the browser can't skip or forge them. Rules are validated in the database too.

### Master dataset update (migration 0011)
`0011_load_master_dataset.sql` loads the reviewed master dataset of December 2026 (`BITIPS_DATASET/master_dataset_clean_2026-12-16.json`). It matches rows by name and place, never deletes, and can be run again safely. `BITIPS_DATASET/DATA_QUALITY_REPORT_2026-12-16.md` lists what was corrected, what is still unconfirmed (stored as `VerificationStatus = 'Pending'`) and what was left out.

## Traceability to the document
| Document | Implementation |
|---|---|
| **Objectives / Scope: user management** (traveler + administrator, profiles, preference weights) | `/login` (Supabase Auth: sign in, register, password reset), `/onboarding`, `/profile`, `/settings`, role routing in `components/Providers.js`, `/admin/users` (roles, suspend) |
| **Process 2.0 Travel Master Data** with data-status labels | `/admin/catalog` — add/edit/archive destinations & POIs, activities, accommodations, meals, transport fares. Badges: Admin-Maintained / Estimated / Cached / Live |
| **Process 3.0 Budget Allocation & Expense Computation** | `lib/engine.js` `computeBudget`, `refreshBudget`; category budgets from admin allocation rules (`TRIP_BUDGET`), currency snapshot (`DisplayCurrency`, `ExchangeRate`), deficit + status; `/budget` |
| **Process 4.0 Rule-based generation, validation, suggestions** | `generate()` filters by preferences, sequences Morning/Afternoon/Evening blocks, enforces **opening/closing hours**, durations and **transit times**; `suggestAdjustments()` ranks cheaper alternatives by **preference match, budget benefit, schedule fit, data completeness, route fit** (weights editable in `/admin/settings`); traveler **accepts or rejects each** suggestion in the Optimize modal; nothing is removed without consent; plan is recalculated and revalidated |
| **Process 5.0 Map & Routes** (Leaflet + OpenStreetMap) | `components/MapView.js`: OSM tiles, numbered markers, route polylines with km/min, worldwide pan + search (Nominatim), Boat-access places show the "route unavailable · ocean boundary" state; `/map`; `ROUTE` rows rebuilt on every change |
| **Process 6.0 Provider Inventory Query** (Mock Provider API, cache, catalog fallback) | `app/api/provider/availability/route.js`; `lib/provider.js` writes `AVAILABILITY`; outage → cached records → catalog status; "Check availability" button; unavailable items are never scheduled |
| **Process 8.0 Admin Dashboard & Analytics** | `/admin`: report request (date range) → aggregation over users, itineraries, budgets, transactions, audit → destination popularity, preference mix, spending trends, peak dates; CSV export |
| **Audit log (D7)** | `/admin/audit`; every login, registration, preference/profile change, catalog edit, PDF export and rule change is logged |
| **Process 9.0 PDF export** | `lib/pdf.js`: schedule, route overview, itemised expenses, simulated transaction reference; records a `PDF_REPORT` row |
| **ERD / Data Dictionary (17 entities, 3NF)** | `db/schema.sql` is **generated directly from the dictionary tables** (types, PK/FK/UQ/NN); `lib/db.js` keeps the same 17 tables and field names; `db/seed.sql` = pilot catalog |
| **Out of scope** (no live payments, no GDS/PMS, no generative AI, no turn-by-turn) | Respected: there is no trip booking or payment, the generator is deterministic, no AI model is used |
| **Limitations** (curated pilot coverage) | Dumaguete is map-browse only ("Map browsing only" screen) |

### Extensions beyond the dictionary (flagged `EXTENSION` in `schema.sql`)
`DESTINATION.Accessibility`, `*.DataStatus`, `MEAL_OPTION.Cuisine`, `ITINERARY.Origin / NumberOfTravelers`, `TRIP_BUDGET.DisplayCurrency / ExchangeRate`, `USER_PREFERENCE.TravelPace / DisplayCurrency / Language / Notify*`. These carry intake parameters and Figma settings the dictionary doesn't list.

## Limitations
- Trip booking and payment are not part of the system. Provider availability is a simulation.
- **Catalog coordinates and prices are approximate pilot data**; Administrators maintain them. Verify before real planning.
- Route and schedule calculations run in the browser. The database enforces access.
- Failed sign-ins are not written to the app's audit log (see Supabase Auth logs).
- Inter-city transport is not modelled. The Mobile Traveler App module is not part of this repository.
- `db/*.sql` is the original MySQL data-dictionary export, kept for the document; the live schema is in `supabase/migrations/`.

### Route and fare corrections (migration 0015)
Daily map routes start at the previous night's lodging (first-day lodging on day one, if selected), visit scheduled activities and meals in chronological order, and return to that night's lodging when present. The final day does not add another lodging night. Multiple stops at one coordinate share a numbered map pin. Dashed lines and km/min are **estimates**, not navigation or verified road geometry. The trip overview and Getting around page allow independent per-visit mode selections. Walking is offered for estimated legs up to 3 km (pedestrian access must be confirmed); self-arranged private car has an unknown expense unless a catalog fare exists. Unknown fares are excluded and flagged. Existing trips render the corrected route/budget immediately; editing recalculates saved route and fare rows. Administrators can set the maximum group size (1–10, default 5) in System rules. Migration 0015 enforces it while grandfathering unchanged existing group sizes.
