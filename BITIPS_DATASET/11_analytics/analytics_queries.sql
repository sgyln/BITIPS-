-- =============================================================================
-- BITIPS Analytics Queries (Distinguishing Real vs Synthetic Records)
-- =============================================================================

-- 1. Most frequently selected destinations (real traveler trips only)
SELECT d."DestinationName", d."City", count(*) AS trip_count
FROM public.itinerary i
JOIN public.destination d ON d."DestinationID" = i."DestinationID"
WHERE i."IsSynthetic" = false AND i."Status" <> 'Deleted'
GROUP BY d."DestinationName", d."City"
ORDER BY trip_count DESC;

-- 2. Popular activities (excluding synthetic trips)
SELECT a."ActivityName", a."ActivityType", count(*) AS scheduled_count
FROM public.itinerary_item ii
JOIN public.itinerary i ON i."ItineraryID" = ii."ItineraryID"
JOIN public.activity a ON a."ActivityID" = ii."ActivityID"
WHERE i."IsSynthetic" = false AND ii."ItemStatus" <> 'Cancelled'
GROUP BY a."ActivityName", a."ActivityType"
ORDER BY scheduled_count DESC;

-- 3. Budget category distribution across catalog listings
SELECT bc."CategoryName", lp."ServiceType", count(*) AS listing_count,
       round(avg(lp."CatalogPrice"), 2) AS avg_catalog_price
FROM public.listing_price lp
JOIN public.budget_category bc ON bc."BudgetCategoryID" = lp."BudgetCategoryID"
GROUP BY bc."CategoryName", lp."ServiceType"
ORDER BY lp."ServiceType", avg_catalog_price;

-- 4. Estimated vs Actual trip expenses
SELECT i."ItineraryID", i."ItineraryName", i."IsSynthetic",
       tb."TotalBudget",
       coalesce(sum(CASE WHEN e."IsActual" = false THEN e."ExpenseAmount" ELSE 0 END), 0) AS estimated_expenses,
       coalesce(sum(CASE WHEN e."IsActual" = true  THEN e."ExpenseAmount" ELSE 0 END), 0) AS actual_expenses
FROM public.itinerary i
JOIN public.trip_budget tb ON tb."ItineraryID" = i."ItineraryID"
LEFT JOIN public.expense e ON e."ItineraryID" = i."ItineraryID"
GROUP BY i."ItineraryID", i."ItineraryName", i."IsSynthetic", tb."TotalBudget";

-- 5. Safety complaints & pending listing verification queue
SELECT f."FeedbackID", f."PriorityLevel", f."TargetType", f."TargetID", f."Message",
       vr."Status" AS verification_status
FROM public.itinerary_feedback f
LEFT JOIN public.listing_verification_request vr ON vr."FeedbackID" = f."FeedbackID"
WHERE f."IsSafetyIssue" = true OR vr."Status" = 'Pending'
ORDER BY CASE f."PriorityLevel" WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 ELSE 3 END, f."CreatedAt" DESC;
