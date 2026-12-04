-- Role-based access control and Row Level Security.
create function private.me() returns bigint language sql stable security definer set search_path = '' as
$$ select "UserID" from public.profiles where auth_id = auth.uid() and "AccountStatus" = 'Active' $$;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where auth_id = auth.uid() and "AccountStatus" = 'Active' and "UserRole" = 'Administrator') $$;
create function private.owns(it bigint) returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.itinerary i where i."ItineraryID" = it and i."UserID" = private.me()) $$;
create function private.is_paid(it bigint) returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.booking b where b."ItineraryID" = it and b."BookingStatus" = 'Confirmed') $$;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- Every new auth user gets a Traveler profile. Role is never read from sign-up metadata.
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (auth_id, "Email", "FirstName", "LastName", "PhoneNumber")
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'first_name',''),50), left(coalesce(new.raw_user_meta_data->>'last_name',''),50), left(new.raw_user_meta_data->>'phone',20));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
create function private.handle_email_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.profiles set "Email" = new.email, "UpdatedAt" = now() where auth_id = new.id; return new; end $$;
create trigger on_auth_user_email after update of email on auth.users for each row when (old.email is distinct from new.email) execute function private.handle_email_change();

create function private.guard_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if new."UserID" <> old."UserID" or new.auth_id <> old.auth_id or new."Email" <> old."Email" or new."CreatedAt" <> old."CreatedAt" then
      raise exception 'These account fields cannot be changed here' using errcode = '42501';
    end if;
    if (new."UserRole" <> old."UserRole" or new."AccountStatus" <> old."AccountStatus") and (not private.is_admin() or old.auth_id = auth.uid()) then
      raise exception 'Not allowed to change role or status' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger guard_profile before update on public.profiles for each row execute function private.guard_profile();

-- A trip can only become Booked through the payment function; paid trips are locked.
create function private.guard_itinerary() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      if new."Status" = 'Booked' then raise exception 'Booking requires payment' using errcode = '42501'; end if;
    else
      if new."Status" = 'Booked' and not private.is_paid(new."ItineraryID") then raise exception 'Booking requires payment' using errcode = '42501'; end if;
      if private.is_paid(old."ItineraryID") and (to_jsonb(new) - 'Status' - 'UpdatedAt' <> to_jsonb(old) - 'Status' - 'UpdatedAt' or new."Status" not in ('Booked','Deleted')) then
        raise exception 'A booked itinerary is locked' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger guard_itinerary before insert or update on public.itinerary for each row execute function private.guard_itinerary();

create function private.stamp_audit() returns trigger language plpgsql set search_path = '' as $$
begin
  new."ActionDateTime" := now();
  new."IPAddress" := left(split_part(coalesce(nullif(current_setting('request.headers', true),'')::json->>'x-forwarded-for',''), ',', 1), 45);
  return new;
end $$;
create trigger stamp_audit before insert on public.audit_log for each row execute function private.stamp_audit();

do $$ declare t text; begin
  foreach t in array array['profiles','user_preference','audit_log','destination','activity','accommodation','meal_option','transport_option','itinerary','itinerary_item','trip_budget','expense','availability','booking','transaction','route','pdf_report','system_rule'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  -- Catalog and rules: active users read, administrators write.
  foreach t in array array['destination','activity','accommodation','meal_option','transport_option','system_rule'] loop
    execute format('create policy read_active on public.%I for select to authenticated using ((select private.me()) is not null)', t);
    execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('create policy admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('create policy admin_delete on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
  -- Itinerary children: owner reads; owner writes until paid; administrators read.
  foreach t in array array['itinerary_item','trip_budget','route'] loop
    execute format('create policy read_own on public.%I for select to authenticated using (private.owns("ItineraryID") or (select private.is_admin()))', t);
    execute format('create policy insert_own on public.%I for insert to authenticated with check (private.owns("ItineraryID") and not private.is_paid("ItineraryID"))', t);
    execute format('create policy update_own on public.%I for update to authenticated using (private.owns("ItineraryID") and not private.is_paid("ItineraryID")) with check (private.owns("ItineraryID") and not private.is_paid("ItineraryID"))', t);
    execute format('create policy delete_own on public.%I for delete to authenticated using (private.owns("ItineraryID") and not private.is_paid("ItineraryID"))', t);
  end loop;
end $$;

create policy read_self on public.profiles for select to authenticated using (auth_id = (select auth.uid()) or (select private.is_admin()));
create policy update_self on public.profiles for update to authenticated using ("UserID" = (select private.me()) or (select private.is_admin())) with check ("UserID" = (select private.me()) or (select private.is_admin()));

create policy read_own on public.user_preference for select to authenticated using ("UserID" = (select private.me()) or (select private.is_admin()));
create policy insert_own on public.user_preference for insert to authenticated with check ("UserID" = (select private.me()));
create policy update_own on public.user_preference for update to authenticated using ("UserID" = (select private.me())) with check ("UserID" = (select private.me()));

create policy read_admin on public.audit_log for select to authenticated using ((select private.is_admin()));
create policy insert_own on public.audit_log for insert to authenticated with check ("UserID" = (select private.me()));

create policy read_own on public.itinerary for select to authenticated using ("UserID" = (select private.me()) or (select private.is_admin()));
create policy insert_own on public.itinerary for insert to authenticated with check ("UserID" = (select private.me()));
create policy update_own on public.itinerary for update to authenticated using ("UserID" = (select private.me())) with check ("UserID" = (select private.me()));

-- Payment records are written only by pay_itinerary().
create policy read_own on public.booking for select to authenticated using ("UserID" = (select private.me()) or (select private.is_admin()));
create policy read_own on public.transaction for select to authenticated using ("UserID" = (select private.me()) or (select private.is_admin()));
create policy read_own on public.expense for select to authenticated using (private.owns("ItineraryID") or (select private.is_admin()));

create policy own_all on public.availability for all to authenticated using ("UserID" = (select private.me())) with check ("UserID" = (select private.me()));

create policy read_own on public.pdf_report for select to authenticated using ("UserID" = (select private.me()) or (select private.is_admin()));
create policy insert_own on public.pdf_report for insert to authenticated with check ("UserID" = (select private.me()) and private.owns("ItineraryID"));

-- Atomic batch writes. SECURITY INVOKER: every statement is still subject to RLS.
create function public.apply_changes(ops jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare o jsonb; t text; k text; cols text; n int;
begin
  for o in select * from jsonb_array_elements(ops) loop
    t := o->>'t';
    k := case t when 'profiles' then 'UserID' when 'user_preference' then 'PreferenceID' when 'audit_log' then 'AuditLogID' when 'destination' then 'DestinationID' when 'activity' then 'ActivityID' when 'accommodation' then 'AccommodationID' when 'meal_option' then 'MealID' when 'transport_option' then 'TransportID' when 'itinerary' then 'ItineraryID' when 'itinerary_item' then 'ItineraryItemID' when 'trip_budget' then 'BudgetID' when 'availability' then 'AvailabilityID' when 'route' then 'RouteID' when 'pdf_report' then 'ReportID' when 'system_rule' then 'id' end;
    if k is null then raise exception 'Table % cannot be written', t using errcode = '42501'; end if;
    if o->>'op' = 'delete' then
      execute format('delete from public.%I where %I = $1', t, k) using (o->>'id')::bigint;
    else
      select string_agg(quote_ident(a.attname), ',') into cols from pg_catalog.pg_attribute a
        where a.attrelid = format('public.%I', t)::regclass and a.attnum > 0 and not a.attisdropped
          and (o->'row') ? a.attname::text and (o->>'op' = 'insert' or a.attname::text <> k);
      if o->>'op' = 'insert' then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', t, cols, cols, t) using o->'row';
      else
        execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %I = $2', t, cols, cols, t, k)
          using o->'row', (o->>'id')::bigint;
      end if;
    end if;
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Not permitted, or the record no longer exists (%)', t using errcode = '42501'; end if;
  end loop;
end $$;
