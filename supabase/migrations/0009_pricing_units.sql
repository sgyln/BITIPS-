-- Migration 0009 (safe to re-run): every listing says what its price is charged for (QA review 6.2).
--
-- Before this, the planner and the payment function multiplied every activity and meal price by the
-- number of travelers, charged every stay for one room per two people, and charged buses and vans
-- like taxis. Now each row carries a PricingUnit and, where it matters, a UnitCapacity:
--   PerPerson        price x travelers
--   PerRoomPerNight  price x rooms needed (travelers / guests per room, rounded up), per night
--   PerVehicle       price x vehicles needed (travelers / seats, rounded up)
--   PerGroup         price x groups needed (travelers / group size, rounded up), 1 group if no size
--   PerTrip          price once, whatever the party size
--   Free             0
-- public.unit_cost below is the single rule. lib/pricing.js runs the same rule in the app.
--
-- It also stops counting the "Other" budget allocation as money spent: OtherBudget is money set aside
-- for extras, not a planned cost, so it is no longer charged at payment or recorded as an expense.

do $$ declare t text; begin
  foreach t in array array['activity','accommodation','meal_option','transport_option'] loop
    execute format('alter table public.%I add column if not exists "PricingUnit" varchar(20)', t);
    execute format('alter table public.%I add column if not exists "UnitCapacity" int', t);
  end loop;
end $$;

-- Backfill from the older PricingBasis / FareBasis text (0005, 0007). Rows already set are kept.
update public.activity set "PricingUnit" = case
    when "ActivityCost" = 0 then 'Free'
    when "PricingBasis" ~* 'group' then 'PerGroup'
    when "PricingBasis" ~* 'trip|fixed' then 'PerTrip'
    else 'PerPerson' end
 where "PricingUnit" is null;

update public.meal_option set "PricingUnit" = case
    when "Price" = 0 then 'Free'
    when "PricingBasis" ~* 'group' then 'PerGroup'
    else 'PerPerson' end
 where "PricingUnit" is null;

update public.accommodation set "PricingUnit" = 'PerRoomPerNight', "UnitCapacity" = coalesce("UnitCapacity", 2)
 where "PricingUnit" is null;

-- The app has always charged tricycles and taxis per vehicle, whatever FareBasis says.
-- Seats fall back to 3 per tricycle and 4 per car, as in lib/pricing.js, when system_rule has no row.
update public.transport_option t set
    "PricingUnit" = case when t."FareBasis" ~* 'vehicle' or t."TransportType" in ('Tricycle','Taxi') then 'PerVehicle' else 'PerPerson' end,
    "UnitCapacity" = coalesce(t."UnitCapacity", case when t."FareBasis" ~* 'vehicle' or t."TransportType" in ('Tricycle','Taxi') then coalesce(
        t."PassengerCapacity",
        case when t."TransportType" = 'Tricycle' then coalesce((select (rules->>'tricycleCapacity')::int from public.system_rule where id = 1), 3) end,
        (select (rules->>'taxiCapacity')::int from public.system_rule where id = 1),
        4) end)
 where t."PricingUnit" is null;

-- New rows get a sensible unit when the app or an import leaves it out.
alter table public.activity alter column "PricingUnit" set default 'PerPerson';
alter table public.meal_option alter column "PricingUnit" set default 'PerPerson';
alter table public.accommodation alter column "PricingUnit" set default 'PerRoomPerNight';
alter table public.transport_option alter column "PricingUnit" set default 'PerPerson';

do $$ declare t text; units text; begin
  foreach t in array array['activity','accommodation','meal_option','transport_option'] loop
    units := case t when 'accommodation' then $u$('PerRoomPerNight','PerTrip')$u$
                    when 'transport_option' then $u$('PerPerson','PerVehicle','PerTrip','Free')$u$
                    else $u$('PerPerson','PerGroup','PerTrip','Free')$u$ end;
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_pricing_unit_check');
    execute format('alter table public.%I add constraint %I check ("PricingUnit" is null or "PricingUnit" in %s) not valid', t, t || '_pricing_unit_check', units);
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_unit_capacity_check');
    execute format('alter table public.%I add constraint %I check ("UnitCapacity" is null or "UnitCapacity" >= 1) not valid', t, t || '_unit_capacity_check');
  end loop;
end $$;

-- A free listing has a price of 0 (or none yet).
alter table public.activity drop constraint if exists activity_free_price_check;
alter table public.activity add constraint activity_free_price_check check ("PricingUnit" is distinct from 'Free' or coalesce("ActivityCost", 0) = 0) not valid;
alter table public.meal_option drop constraint if exists meal_option_free_price_check;
alter table public.meal_option add constraint meal_option_free_price_check check ("PricingUnit" is distinct from 'Free' or coalesce("Price", 0) = 0) not valid;
alter table public.transport_option drop constraint if exists transport_option_free_price_check;
alter table public.transport_option add constraint transport_option_free_price_check check ("PricingUnit" is distinct from 'Free' or coalesce("Fare", 0) = 0) not valid;

-- The one pricing rule. Returns null when the price is unknown, so callers can tell "free" from "not listed".
create or replace function public.unit_cost(p_price numeric, p_unit text, p_capacity int, p_travelers int)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when p_unit = 'Free' then 0
    when p_price is null then null
    when p_unit = 'PerTrip' then p_price
    when p_unit = 'PerRoomPerNight' then p_price * ceil(greatest(coalesce(p_travelers, 1), 1)::numeric / greatest(coalesce(p_capacity, 2), 1))
    when p_unit in ('PerVehicle','PerGroup') then p_price * case when coalesce(p_capacity, 0) >= 1 then ceil(greatest(coalesce(p_travelers, 1), 1)::numeric / p_capacity) else 1 end
    else p_price * greatest(coalesce(p_travelers, 1), 1)
  end
$$;
revoke all on function public.unit_cost(numeric, text, int, int) from public, anon;
grant execute on function public.unit_cost(numeric, text, int, int) to authenticated;

-- Payment, priced on the server with the same units. Same checks and flow as 0003; only the pricing
-- and the "Other" handling change.
create or replace function public.pay_itinerary(p_itinerary bigint, p_method text, p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid bigint := private.me(); it public.itinerary; bud public.trip_budget; bk public.booking; r jsonb; total numeric; ok boolean; ref text; trav int;
begin
  select * into it from public.itinerary where "ItineraryID" = p_itinerary and "UserID" = uid and "Status" <> 'Deleted' for update;
  if uid is null or it."ItineraryID" is null then raise exception 'Trip not found' using errcode = '42501'; end if;
  if private.is_paid(p_itinerary) then raise exception 'This trip is already booked'; end if;
  if p_token is null or p_token !~ '^tok_test_' then raise exception 'Live payments are disabled. Use a sandbox test token.'; end if;
  if p_method is null or p_method not in ('GCash','Maya','Card') then raise exception 'Invalid payment method'; end if;
  select rules into r from public.system_rule where id = 1;
  trav := greatest(coalesce(it."NumberOfTravelers", 1), 1);

  update public.itinerary_item i set "EstimatedCost" = coalesce(case
      when i."ActivityID" is not null then (select public.unit_cost(a."ActivityCost", coalesce(a."PricingUnit", 'PerPerson'), a."UnitCapacity", trav) from public.activity a where a."ActivityID" = i."ActivityID")
      when i."MealID" is not null then (select public.unit_cost(m."Price", coalesce(m."PricingUnit", 'PerPerson'), m."UnitCapacity", trav) from public.meal_option m where m."MealID" = i."MealID")
      when i."AccommodationID" is not null then (select public.unit_cost(s."PricePerNight", coalesce(s."PricingUnit", 'PerRoomPerNight'), coalesce(s."UnitCapacity", 2), trav) from public.accommodation s where s."AccommodationID" = i."AccommodationID")
      when i."TransportID" is not null then (select public.unit_cost(t."Fare", coalesce(t."PricingUnit", 'PerPerson'),
          coalesce(t."UnitCapacity", t."PassengerCapacity", case when t."TransportType" = 'Tricycle' then coalesce((r->>'tricycleCapacity')::int, 3) else coalesce((r->>'taxiCapacity')::int, 4) end), trav)
        from public.transport_option t where t."TransportID" = i."TransportID")
    end, 0)
    where i."ItineraryID" = p_itinerary;

  select * into bud from public.trip_budget where "ItineraryID" = p_itinerary;
  -- Only planned items are charged. OtherBudget stays set aside for extras.
  select coalesce(sum("EstimatedCost"), 0) into total from public.itinerary_item where "ItineraryID" = p_itinerary;
  if bud."BudgetID" is null or total <= 0 then raise exception 'Nothing to pay for'; end if;
  select * into bk from public.booking where "ItineraryID" = p_itinerary and "BookingStatus" = 'Pending' limit 1;
  if bk."BookingID" is null then
    insert into public.booking ("UserID","ItineraryID","BookingStatus","TotalAmount","ConfirmationCode")
    values (uid, p_itinerary, 'Pending', total, 'BK-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))) returning * into bk;
  end if;
  ok := p_token not like '%\_declined';
  ref := case when ok then 'SBX-' else 'SBX-FAIL-' end || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.transaction ("BookingID","UserID","Amount","PaymentMethod","TransactionType","TransactionStatus","ReferenceNumber")
  values (bk."BookingID", uid, total, p_method, 'Payment', case when ok then 'Success' else 'Failed' end, ref);
  update public.booking set "TotalAmount" = total, "BookingStatus" = case when ok then 'Confirmed' else 'Pending' end where "BookingID" = bk."BookingID";
  if ok then
    update public.itinerary set "Status" = 'Booked', "UpdatedAt" = now() where "ItineraryID" = p_itinerary;
    update public.itinerary_item set "ItemStatus" = 'Booked' where "ItineraryID" = p_itinerary;
    insert into public.expense ("BudgetID","ItineraryID","ExpenseCategory","ExpenseDescription","ExpenseAmount","ExpenseDate","PaymentMethod","ExpenseStatus")
    select bud."BudgetID", p_itinerary, c, left(c || ' for "' || it."ItineraryName" || '" (simulated)', 255), a, current_date, p_method, 'Paid (Simulated)'
    from (select case when "ActivityID" is not null then 'Activities' when "MealID" is not null then 'Meals' when "AccommodationID" is not null then 'Lodging' else 'Transportation' end c, sum("EstimatedCost") a
          from public.itinerary_item where "ItineraryID" = p_itinerary group by 1) x where a > 0;
  end if;
  insert into public.audit_log ("UserID","ActionType","ActionDescription","ActivityStatus")
  values (uid, case when ok then 'PAYMENT_SUCCESS' else 'PAYMENT_FAILED' end, bk."ConfirmationCode" || ' via ' || p_method || case when ok then '' else ' declined (simulated)' end, case when ok then 'Success' else 'Failed' end);
  return jsonb_build_object('status', case when ok then 'Success' else 'Failed' end, 'reference', ref, 'message', case when ok then 'Simulated approval. No funds moved.' else 'Simulated decline. No funds moved.' end);
end $$;
revoke all on function public.pay_itinerary(bigint,text,text) from public, anon;
grant execute on function public.pay_itinerary(bigint,text,text) to authenticated;
