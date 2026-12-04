-- Simulated payment (Process 7.0), decided and priced on the server. Test tokens only.
create function public.pay_itinerary(p_itinerary bigint, p_method text, p_token text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid bigint := private.me(); it public.itinerary; bud public.trip_budget; bk public.booking; r jsonb; total numeric; ok boolean; ref text;
begin
  select * into it from public.itinerary where "ItineraryID" = p_itinerary and "UserID" = uid and "Status" <> 'Deleted' for update;
  if uid is null or it."ItineraryID" is null then raise exception 'Trip not found' using errcode = '42501'; end if;
  if private.is_paid(p_itinerary) then raise exception 'This trip is already booked'; end if;
  if p_token is null or p_token !~ '^tok_test_' then raise exception 'Live payments are disabled. Use a sandbox test token.'; end if;
  if p_method is null or p_method not in ('GCash','Maya','Card') then raise exception 'Invalid payment method'; end if;
  select rules into r from public.system_rule where id = 1;
  update public.itinerary_item i set "EstimatedCost" = case
      when i."ActivityID" is not null then (select "ActivityCost" from public.activity a where a."ActivityID" = i."ActivityID") * it."NumberOfTravelers"
      when i."MealID" is not null then (select "Price" from public.meal_option m where m."MealID" = i."MealID") * it."NumberOfTravelers"
      when i."AccommodationID" is not null then (select "PricePerNight" from public.accommodation s where s."AccommodationID" = i."AccommodationID") * ceil(it."NumberOfTravelers" / 2.0)
      else (select "Fare" * case "TransportType" when 'Jeepney' then it."NumberOfTravelers" when 'Tricycle' then ceil(it."NumberOfTravelers" / (r->>'tricycleCapacity')::numeric) else ceil(it."NumberOfTravelers" / (r->>'taxiCapacity')::numeric) end from public.transport_option t where t."TransportID" = i."TransportID") end
    where i."ItineraryID" = p_itinerary;
  select * into bud from public.trip_budget where "ItineraryID" = p_itinerary;
  select coalesce(sum("EstimatedCost"),0) + coalesce(bud."OtherBudget",0) into total from public.itinerary_item where "ItineraryID" = p_itinerary;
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
          from public.itinerary_item where "ItineraryID" = p_itinerary group by 1
          union all select 'Other', coalesce(bud."OtherBudget",0)) x where a > 0;
  end if;
  insert into public.audit_log ("UserID","ActionType","ActionDescription","ActivityStatus")
  values (uid, case when ok then 'PAYMENT_SUCCESS' else 'PAYMENT_FAILED' end, bk."ConfirmationCode" || ' via ' || p_method || case when ok then '' else ' declined (simulated)' end, case when ok then 'Success' else 'Failed' end);
  return jsonb_build_object('status', case when ok then 'Success' else 'Failed' end, 'reference', ref, 'message', case when ok then 'Simulated approval. No funds moved.' else 'Simulated decline. No funds moved.' end);
end $$;
revoke all on function public.pay_itinerary(bigint,text,text), public.apply_changes(jsonb) from public, anon;
grant execute on function public.pay_itinerary(bigint,text,text), public.apply_changes(jsonb) to authenticated;

-- Destination images: public to view, administrators manage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('destination-images','destination-images', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy "admins read destination images" on storage.objects for select to authenticated using (bucket_id = 'destination-images' and (select private.is_admin()));
create policy "admins upload destination images" on storage.objects for insert to authenticated with check (bucket_id = 'destination-images' and (select private.is_admin()));
create policy "admins update destination images" on storage.objects for update to authenticated using (bucket_id = 'destination-images' and (select private.is_admin()));
create policy "admins delete destination images" on storage.objects for delete to authenticated using (bucket_id = 'destination-images' and (select private.is_admin()));

alter publication supabase_realtime add table public.profiles, public.destination, public.activity, public.accommodation, public.meal_option, public.transport_option, public.system_rule, public.itinerary, public.booking;
