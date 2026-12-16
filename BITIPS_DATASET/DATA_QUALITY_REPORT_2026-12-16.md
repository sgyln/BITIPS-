# Data quality report: BITIPS master dataset (reviewed 2026-12-16)

Source file: `dataset_updated.txt` shared on 2026-12-16 (6 destinations, 11 activities, 11 stays,
5 food spots, 2 "others", 7 transport routes, 4 test accounts, sandbox payment tokens).
Cleaned copy: `master_dataset_clean_2026-12-16.json`. Database change: `supabase/migrations/0011_load_master_dataset.sql`.

"Verified" below means I read a current source for that value on 2026-12-16. Everything else keeps the
dataset's value and is stored with `VerificationStatus = 'Pending'` so it shows as unconfirmed.

## 1. Corrected from a source

| Item | Dataset | Now | Source |
|---|---|---|---|
| Lakawon Island Day Tour | ₱1,200 (live had ₱1,800) | ₱750 adults (kids 5-12 ₱620, seniors ₱600) | The Poor Traveler Bacolod guide, updated Dec 2026 |
| Lakawon boat (Cadiz Viejo round trip) | ₱250 | ₱150 | Lakwatsero Lakawon guide, Jun 2025 |
| Lakawon resort cottage | ₱4,400 for 2 | ₱3,500 for up to 4 (air-con; fan from ₱2,500) | Lakwatsero, Jun 2025 |
| The Negros Museum | ₱100, 9:00-17:00 | ₱150, Mon-Sat 8:30-16:30 | The Poor Traveler |
| The Ruins (Talisay) | opens 8:00 | ₱150, 9:00-20:00 | The Poor Traveler |
| San Sebastian Cathedral | closes 18:00 | Mon-Sat 6:00-19:00, Sun 5:00-20:30 | The Poor Traveler |
| Mambukal falls and hot springs | ₱150 (live ₱600) | ₱140 adult entrance incl. ₱20 environmental fee; Ofuro bath ₱100 extra | The Poor Traveler |
| Balay Negrense Museum | Available | Unavailable: closed for renovation until further notice | The Poor Traveler; Daily Guardian (2023) |
| Manokan Country (Aida's Chicken Inasal) | original Reclamation site | moved to a temporary site at SM City Bacolod parking area (2025) | Manila Bulletin, Jan 30 2025 |
| Ceres Bacolod to Sipalay | ₱320, 4 h | ₱402, about 5 h (same page also lists ₱380) | pamasahe.com, updated Sep 2026 |
| Lakawon Island coordinates | 11.048, 123.225 (that is the jetty) | 11.0425, 123.2011 | Wikipedia |
| Dumaguete province | live row said Negros Occidental | Negros Oriental | basic fact |

## 2. Structural fixes so the data fits the app

- **Region**: the dataset puts "Negros Island Region (NIR)" in Region for every row. The planner groups
  trips by Region, so that would merge every city into one cluster. Region keeps the cluster names
  (Bacolod Metro, Silay, Mambukal, Northern Negros...); NIR is noted in the cleaned file's metadata.
- **IDs don't match the database**: dataset IDs 10, 40 and 56 are used by other rows here. Everything is
  matched by name and place instead, and nothing is deleted, so all 13 existing trips keep their items.
- **Lakawon Island** becomes its own destination (Northern Negros, Cadiz City, boat access, map browsing
  only). The existing "Lakawon Island Jetty" place, its day tour and the ferry move under it. Bacolod
  trips will no longer suggest the Lakawon day tour.
- **Status "Map-Browse Only"** is stored as `Limited`, the app's map-browsing status. This applies to
  Lakawon, Dumaguete (already Limited) and **Sipalay (was Active)**.
- **Campuestohan** was filed under Mambukal in the dataset; it is in Talisay, next to Bacolod, so it stays
  under Bacolod City.
- **Inter-city buses and vans** stay filed under Bacolod City, where they start.
- **Meal types**: "Lunch / Dinner" is stored as Dinner and "Breakfast / Snacks" as Breakfast, because the
  planner only schedules Breakfast and Dinner. Calea (cakes and coffee) and BongBong's (pasalubong) are
  added as places to visit, not planned meals.
- **Activity and stay types** are mapped to the app's lists: Cultural / Arts & Culture to Heritage,
  Adventure & Nature to Nature; Budget Hotel / Budget Cabin to Budget Inn, Boutique Inn to Hotel, and the
  resort types to Resort.
- **Park Inn by Radisson** would have been hidden by the app's "looks like an activity" check because of
  the word "Park". The check now ignores "Park Inn" (test added).
- **Missing columns**: the live database has `LinkURL`, activity/stay/meal `ImageURL` and `RouteStops`
  columns that no migration in the repository creates. 0011 adds them with `if not exists`, so a fresh
  database built from the migrations matches live.

## 3. Loaded but not confirmed (stored as Pending)

- Hotel nightly rates (Circle Inn ₱1,500, Go Hotels ₱1,150, L'Fisher ₱2,800, Park Inn ₱3,600, Seda ₱4,200,
  Hotel Essencia ₱2,200, Mambukal cabin ₱900 and villa ₱3,000). The hotels exist; the rates change daily.
- Meal prices (Aida's ₱220, Sharyn's ₱350, El Ideal ₱180, Mambukal eatery ₱200).
- Fares: jeepney ₱15, tricycle ₱60, taxi ₱150, Ceres to Silay ₱35, van to Mambukal ₱65.
- Campuestohan ₱250 day pass (a 2025 guide lists a ₱20 gate fee with rides extra), Sugar Beach kayaking
  ₱400, Art District free entry, plaza and capitol park hours.
- Hotel Essencia's map pin (the dataset used Dumaguete's city-centre coordinates) and the Lakawon jetty's
  coordinates.
- El Ideal's vegan option is not loaded: nothing confirms it.

## 4. Not loaded

- **Silay Heritage Boutique Inn**: no record of it could be found, and its phone number looks like a placeholder.
- **Sugar Beach Resort Sipalay**: no resort by that exact name could be found at Sugar Beach.
- **Images and most links**: the Wikimedia image files could not be found, several were reused for
  unrelated places (a plaza photo on the Art District, a chicken inasal photo on Sharyn's and the
  Mambukal eatery), and I could not reach those sites to check them. Only Bacolod City's government
  link is loaded.
- **Ratings, review counts, sample reviews and contact numbers**: no source behind them; several numbers
  follow a placeholder pattern.
- **Estimated 3-day budgets, cost-basis notes, preference tags, price tiers**: the database has no
  columns for them; they stay in the cleaned file. The dataset's price tiers use the lodging thresholds
  for every category, so they don't match the app's own per-category thresholds.
- **Test accounts and sandbox payment tokens**: not catalog data. The file holds the test accounts'
  passwords in plain text, so keep it out of shared folders and change those passwords if they are real.

## 5. Decisions for you

1. Sipalay changes from Active to map browsing only, per the dataset. One validated trip is planned there; it stays as it is, but no new Sipalay trips can be planned.
2. Mambukal now has "Seven Falls & Sulfur Hot Springs" (₱140) and the older "Hot Springs Soak" (₱120). A trip could count the hot springs twice; archiving the older one would avoid that.
3. The two lodgings in section 4 were left out. They can be added once you confirm they exist.
