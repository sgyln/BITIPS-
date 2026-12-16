-- Migration 0010 (safe to re-run): admin actions are checked and recorded by the database (QA review 14.3, 14.6, 14.7).
--
-- 1. Removes broad policies left over from 0005 and 0006. Postgres combines policies with OR, so while
--    these existed, the stricter 0006 policies did nothing: any signed-in user could read every
--    verification request, file actions against anyone's feedback, and change a trip's travelers,
--    preferences and invitations after it was paid.
-- 2. Records catalog, price, role, status, system rule and verification changes in audit_log from
--    triggers, so the record doesn't depend on the browser. Travelers can no longer write audit rows
--    that look like admin actions, and nobody can edit or delete audit history from the app.
-- 3. Validates system rules before they are saved.

-- 1. Leftover policies ----------------------------------------------------------------------------
drop policy if exists own_day_pref on public.trip_day_preference;   -- 0005: FOR ALL, no paid lock
drop policy if exists own_traveler on public.trip_traveler;          -- 0005/0006: linked user could delete
drop policy if exists own_tpref on public.traveler_preference;       -- 0005/0006: no paid lock
drop policy if exists own_invite on public.traveler_invitation;      -- 0005/0006: no paid lock
drop policy if exists read_fb on public.itinerary_feedback;          -- replaced by 0006 read_own
drop policy if exists insert_fb on public.itinerary_feedback;        -- 0005: no trip ownership check
drop policy if exists read_vr on public.listing_verification_request;   -- 0005: every user read every request
drop policy if exists insert_vr on public.listing_verification_request; -- 0005: any user could file one
drop policy if exists admin_vr on public.listing_verification_request;  -- replaced by 0006 admin_update
drop policy if exists read_fa on public.feedback_action;             -- replaced by 0006 read_own
drop policy if exists insert_fa on public.feedback_action;           -- 0005: any user could file one
-- What 0006 already provides stays: owners read and write their own trip's rows until it is paid,
-- a linked traveler reads their own row (read_self), and administrators read and decide.

-- 2. Audit records written by the database ---------------------------------------------------------
-- Action types the database writes. The app may not write these itself.
create or replace function private.server_audit_types() returns text[] language sql immutable set search_path = '' as $$
  select array['CATALOG_CREATE','CATALOG_UPDATE','CATALOG_ARCHIVE','CATALOG_RESTORE','CATALOG_DELETE','PRICE_CHANGED',
               'ROLE_CHANGED','ACCOUNT_STATUS_CHANGED','RULES_UPDATED','VERIFICATION_DECISION']
$$;

-- Audit history is append-only from the app, and app-written rows can't pose as database records.
create or replace function private.guard_audit_log() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op <> 'INSERT' then
      raise exception 'Audit records can''t be changed or deleted' using errcode = '42501';
    end if;
    if new."ActionType" = any(private.server_audit_types()) then
      raise exception 'This kind of audit record is written by the database' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists guard_audit_log on public.audit_log;
create trigger guard_audit_log before insert or update or delete on public.audit_log
  for each row execute function private.guard_audit_log();

create or replace function private.write_audit(p_type text, p_desc text) returns void language plpgsql security definer set search_path = '' as $$
declare uid bigint := private.me();
begin
  -- Changes made outside the app (SQL editor, service key) have no app account to name.
  if uid is null then return; end if;
  insert into public.audit_log ("UserID","ActionType","ActionDescription","ActivityStatus")
  values (uid, p_type, left(p_desc, 500), 'Success');
end $$;
revoke all on function private.write_audit(text, text) from public, anon, authenticated;

-- Catalog: creation, edits, activation and deactivation, price changes and deletion.
create or replace function private.audit_catalog() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  pk text := case tg_table_name when 'destination' then 'DestinationID' when 'activity' then 'ActivityID' when 'accommodation' then 'AccommodationID' when 'meal_option' then 'MealID' else 'TransportID' end;
  nm text := case tg_table_name when 'destination' then 'DestinationName' when 'activity' then 'ActivityName' when 'accommodation' then 'AccommodationName' when 'meal_option' then 'MealName' else 'TransportType' end;
  st text := case tg_table_name when 'destination' then 'Status' else 'AvailabilityStatus' end;
  pr text := case tg_table_name when 'activity' then 'ActivityCost' when 'accommodation' then 'PricePerNight' when 'meal_option' then 'Price' when 'transport_option' then 'Fare' end;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  rec jsonb := coalesce(n, o);
  label text := tg_table_name || ' #' || (rec->>pk) || ' "' || coalesce(rec->>nm, '') || '"';
  changed text;
begin
  if tg_op = 'INSERT' then
    perform private.write_audit('CATALOG_CREATE', 'Created ' || label);
  elsif tg_op = 'DELETE' then
    perform private.write_audit('CATALOG_DELETE', 'Deleted ' || label);
  else
    if pr is not null and (o->pr) is distinct from (n->pr) then
      perform private.write_audit('PRICE_CHANGED', 'Price of ' || label || ' changed from ' || coalesce(o->>pr, 'none') || ' to ' || coalesce(n->>pr, 'none'));
    end if;
    if pr is not null and (o->'PricingUnit') is distinct from (n->'PricingUnit') then
      perform private.write_audit('PRICE_CHANGED', 'Pricing unit of ' || label || ' changed from ' || coalesce(o->>'PricingUnit', 'none') || ' to ' || coalesce(n->>'PricingUnit', 'none'));
    end if;
    if (o->st) is distinct from (n->st) then
      perform private.write_audit(case when n->>st = 'Archived' then 'CATALOG_ARCHIVE' when o->>st = 'Archived' then 'CATALOG_RESTORE' else 'CATALOG_UPDATE' end,
        'Status of ' || label || ' changed from ' || coalesce(o->>st, 'none') || ' to ' || coalesce(n->>st, 'none'));
    end if;
    select string_agg(k, ', ' order by k) into changed
      from jsonb_object_keys(n) k
     where (o->k) is distinct from (n->k) and k not in (st, coalesce(pr, ''), 'PricingUnit', 'UpdatedAt');
    if changed is not null then
      perform private.write_audit('CATALOG_UPDATE', 'Edited ' || label || ': ' || changed);
    end if;
  end if;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['destination','activity','accommodation','meal_option','transport_option'] loop
    execute format('drop trigger if exists audit_catalog on public.%I', t);
    execute format('create trigger audit_catalog after insert or update or delete on public.%I for each row execute function private.audit_catalog()', t);
  end loop;
end $$;

-- Roles and account status.
create or replace function private.audit_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new."UserRole" is distinct from old."UserRole" then
    perform private.write_audit('ROLE_CHANGED', 'Account #' || new."UserID" || ' (' || new."Email" || ') role changed from ' || old."UserRole" || ' to ' || new."UserRole");
  end if;
  if new."AccountStatus" is distinct from old."AccountStatus" then
    perform private.write_audit('ACCOUNT_STATUS_CHANGED', 'Account #' || new."UserID" || ' (' || new."Email" || ') status changed from ' || old."AccountStatus" || ' to ' || new."AccountStatus");
  end if;
  return null;
end $$;
drop trigger if exists audit_profile on public.profiles;
create trigger audit_profile after update of "UserRole", "AccountStatus" on public.profiles for each row execute function private.audit_profile();

-- Verification decisions on reported listings.
create or replace function private.audit_verification() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new);
begin
  if (o->'Status') is distinct from (n->'Status') then
    perform private.write_audit('VERIFICATION_DECISION', 'Verification request #' || coalesce(n->>'VerificationRequestID', '?') || ' changed from ' || coalesce(o->>'Status', 'none') || ' to ' || coalesce(n->>'Status', 'none'));
  end if;
  return null;
end $$;
drop trigger if exists audit_verification on public.listing_verification_request;
create trigger audit_verification after update on public.listing_verification_request for each row execute function private.audit_verification();

-- 3. System rules: validated before they are saved, and every change recorded ---------------------
create or replace function private.validate_system_rule() returns trigger language plpgsql set search_path = '' as $$
declare r jsonb := new.rules; k text; v numeric; total numeric;
  positive text[] := array['speedKmh','circuity','mealMinutes','maxDays','tricycleCapacity','taxiCapacity'];
  minutes text[] := array['breakfastStart','dinnerStart','minMorning','minAfternoon','minEvening'];
begin
  if r is null or jsonb_typeof(r) <> 'object' then raise exception 'System rules must be a set of named values' using errcode = '23514'; end if;
  foreach k in array positive loop
    if r ? k then
      if jsonb_typeof(r->k) <> 'number' or (r->>k)::numeric <= 0 then raise exception 'Rule "%" must be a number greater than 0', k using errcode = '23514'; end if;
    end if;
  end loop;
  if r ? 'maxDays' and ((r->>'maxDays')::numeric > 7 or (r->>'maxDays')::numeric <> trunc((r->>'maxDays')::numeric)) then
    raise exception 'Rule "maxDays" must be a whole number from 1 to 7' using errcode = '23514';
  end if;
  foreach k in array array['tricycleCapacity','taxiCapacity'] loop
    if r ? k and (r->>k)::numeric <> trunc((r->>k)::numeric) then raise exception 'Rule "%" must be a whole number of seats', k using errcode = '23514'; end if;
  end loop;
  foreach k in array minutes loop
    if r ? k then
      if jsonb_typeof(r->k) <> 'number' or (r->>k)::numeric < 0 or (r->>k)::numeric >= 1440 then raise exception 'Rule "%" must be a time of day in minutes (0 to 1439)', k using errcode = '23514'; end if;
    end if;
  end loop;
  foreach k in array array['alloc','weights'] loop
    if r ? k then
      if jsonb_typeof(r->k) <> 'object' then raise exception 'Rule "%" must be a set of shares', k using errcode = '23514'; end if;
      total := 0;
      for v in select (value)::numeric from jsonb_each_text(r->k) loop
        if v < 0 or v > 1 then raise exception 'Every share in "%" must be between 0%% and 100%%', k using errcode = '23514'; end if;
        total := total + v;
      end loop;
      if abs(total - 1) > 0.001 then raise exception '%', format('The shares in "%s" must total 100%% (now %s%%)', k, round(total * 100)) using errcode = '23514'; end if;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists validate_system_rule on public.system_rule;
create trigger validate_system_rule before insert or update on public.system_rule for each row execute function private.validate_system_rule();

create or replace function private.audit_system_rule() returns trigger language plpgsql security definer set search_path = '' as $$
declare changed text;
begin
  select string_agg(k || ' ' || coalesce(old.rules->>k, 'none') || ' → ' || coalesce(new.rules->>k, 'none'), '; ' order by k) into changed
    from (select jsonb_object_keys(new.rules) k union select jsonb_object_keys(old.rules)) keys
   where (old.rules->k) is distinct from (new.rules->k);
  if changed is not null then perform private.write_audit('RULES_UPDATED', 'System rules changed: ' || changed); end if;
  return null;
end $$;
drop trigger if exists audit_system_rule on public.system_rule;
create trigger audit_system_rule after update on public.system_rule for each row execute function private.audit_system_rule();
