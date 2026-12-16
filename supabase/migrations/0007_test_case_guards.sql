-- Server-side guards from the BITIPS test spec (SI-07, IG-06, SI-08).
-- NOT VALID: existing rows are left alone; every new insert/update must pass.
ALTER TABLE public.itinerary
  ADD CONSTRAINT itinerary_travelers_1_to_5 CHECK ("NumberOfTravelers" BETWEEN 1 AND 5) NOT VALID;
ALTER TABLE public.itinerary
  ADD CONSTRAINT itinerary_days_1_to_7 CHECK ("NumberOfDays" BETWEEN 1 AND 7) NOT VALID;
-- Meal prices may be unknown (NULL) but never negative.
ALTER TABLE public.meal_option
  ADD CONSTRAINT meal_price_not_negative CHECK ("Price" IS NULL OR "Price" >= 0) NOT VALID;
