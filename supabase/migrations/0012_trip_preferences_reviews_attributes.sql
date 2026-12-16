-- Migration 0012 (safe to re-run): trip preferences, listing details and attributes, public reviews,
-- the traveler's own activity history, and account deletion.
--
-- 1. Trips remember where their preferences came from (PreferenceSource) and the answers given for
--    that trip (TripPreferences). Per-day answers use the existing trip_day_preference table.
-- 2. Activities, places, food and transport get a contact number column, like stays already have.
-- 3. listing_attribute holds category, amenity, accessibility and setting tags for any listing. Codes are
--    a fixed list shared with the app (lib/attributes.js) so filters, preferences and generation match.
--    Tags from the Dec 2026 dataset are loaded as Unverified; only an administrator can mark one Verified.
-- 4. listing_review holds public ratings and reviews. Every signed-in traveler can read published ones;
--    a traveler can review a listing only after a trip day that used it, once per listing.
--    Nothing is seeded: ratings and counts come only from real reviews.
-- 5. Travelers can read their own audit history, and audit rows can point at the trip they are about.
-- 6. delete_my_account(): removes the traveler's sign-in, preferences, reviews and unbooked trips,
--    and anonymizes the profile that booked trips, payments and audit history still point to.

-- 1. Trip preferences --------------------------------------------------------------------------------
alter table public.itinerary
  add column if not exists "PreferenceSource" varchar(20) not null default 'Profile',
  add column if not exists "TripPreferences" jsonb not null default '{}'::jsonb;
alter table public.itinerary drop constraint if exists itinerary_preference_source_check;
alter table public.itinerary add constraint itinerary_preference_source_check
  check ("PreferenceSource" in ('Profile', 'Trip', 'Manual'));
alter table public.itinerary drop constraint if exists itinerary_trip_preferences_check;
alter table public.itinerary add constraint itinerary_trip_preferences_check
  check (jsonb_typeof("TripPreferences") = 'object');
-- Existing manual trips were never generated from preferences.
update public.itinerary set "PreferenceSource" = 'Manual'
 where "PlanningMode" = 'Manual' and "PreferenceSource" = 'Profile';

alter table public.trip_day_preference drop constraint if exists trip_day_preference_overrides_check;
alter table public.trip_day_preference add constraint trip_day_preference_overrides_check
  check (jsonb_typeof("OverridePreferences") = 'object');

-- A day's answers must fall inside the trip's dates.
create or replace function private.check_day_preference() returns trigger language plpgsql set search_path = '' as $$
declare s date; e date;
begin
  select "StartDate", "EndDate" into s, e from public.itinerary where "ItineraryID" = new."ItineraryID";
  if new."TripDate" < s or new."TripDate" > e then
    raise exception 'That day is not part of this trip' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists check_day_preference on public.trip_day_preference;
create trigger check_day_preference before insert or update on public.trip_day_preference
  for each row execute function private.check_day_preference();

-- 2. Contact numbers -----------------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['destination','activity','meal_option','transport_option'] loop
    execute format('alter table public.%I add column if not exists "ContactNumber" varchar(40)', t);
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_contact_number_check');
    execute format($f$alter table public.%I add constraint %I check ("ContactNumber" is null or "ContactNumber" = '' or "ContactNumber" ~ '^[0-9+() ./-]{4,40}$')$f$, t, t || '_contact_number_check');
  end loop;
end $$;

-- 3. Listing attributes --------------------------------------------------------------------------------
-- The one list of tag codes. Keep in step with ATTRIBUTES in lib/attributes.js.
create or replace function private.attribute_codes() returns text[] language sql immutable set search_path = '' as $$
  select array[
    'free_entry','reservation_required',
    'family_friendly','pet_friendly','senior_friendly','wheelchair_accessible',
    'wifi','air_conditioned','parking','pool','breakfast_included','beachfront',
    'vegan','vegetarian','halal','seafood',
    'heritage','culinary','nature','coastal',
    'indoor','outdoor','urban','countryside','mountain',
    'quiet','romantic','social','lively','relaxing',
    'low_intensity','moderate_intensity','high_intensity'
  ]
$$;

create or replace function private.listing_exists(p_kind text, p_id bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'destination' then exists(select 1 from public.destination where "DestinationID" = p_id)
    when 'activity' then exists(select 1 from public.activity where "ActivityID" = p_id)
    when 'lodging' then exists(select 1 from public.accommodation where "AccommodationID" = p_id)
    when 'meal' then exists(select 1 from public.meal_option where "MealID" = p_id)
    when 'transport' then exists(select 1 from public.transport_option where "TransportID" = p_id)
    else false end
$$;
revoke all on function private.listing_exists(text, bigint) from public, anon;
grant execute on function private.listing_exists(text, bigint) to authenticated;

create table if not exists public.listing_attribute (
  "AttributeID" bigint generated by default as identity primary key,
  "TargetType" varchar(20) not null check ("TargetType" in ('destination','activity','lodging','meal','transport')),
  "TargetID" bigint not null,
  "AttributeCode" varchar(40) not null,
  "VerificationStatus" varchar(20) not null default 'Unverified' check ("VerificationStatus" in ('Verified','Unverified')),
  "Source" varchar(160),
  "CreatedAt" timestamptz not null default now(),
  unique ("TargetType", "TargetID", "AttributeCode")
);
alter table public.listing_attribute drop constraint if exists listing_attribute_code_check;
alter table public.listing_attribute add constraint listing_attribute_code_check
  check ("AttributeCode" = any (private.attribute_codes()));
create index if not exists listing_attribute_target on public.listing_attribute ("TargetType", "TargetID");

create or replace function private.check_listing_target() returns trigger language plpgsql set search_path = '' as $$
begin
  if not private.listing_exists(new."TargetType", new."TargetID") then
    raise exception 'That listing does not exist' using errcode = '23503';
  end if;
  return new;
end $$;
drop trigger if exists check_listing_target on public.listing_attribute;
create trigger check_listing_target before insert or update on public.listing_attribute
  for each row execute function private.check_listing_target();

create or replace function private.audit_attribute() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.listing_attribute := coalesce(new, old);
begin
  perform private.write_audit('CATALOG_UPDATE',
    case tg_op when 'INSERT' then 'Added' when 'DELETE' then 'Removed' else 'Changed' end
    || ' tag ' || r."AttributeCode" || ' (' || r."VerificationStatus" || ') on ' || r."TargetType" || ' #' || r."TargetID");
  return null;
end $$;
drop trigger if exists audit_attribute on public.listing_attribute;
create trigger audit_attribute after insert or update or delete on public.listing_attribute
  for each row execute function private.audit_attribute();

alter table public.listing_attribute enable row level security;
revoke all on public.listing_attribute from anon, authenticated;
grant select, insert, update, delete on public.listing_attribute to authenticated;
drop policy if exists read_active on public.listing_attribute;
create policy read_active on public.listing_attribute for select to authenticated using ((select private.me()) is not null);
drop policy if exists admin_insert on public.listing_attribute;
create policy admin_insert on public.listing_attribute for insert to authenticated with check ((select private.is_admin()));
drop policy if exists admin_update on public.listing_attribute;
create policy admin_update on public.listing_attribute for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists admin_delete on public.listing_attribute;
create policy admin_delete on public.listing_attribute for delete to authenticated using ((select private.is_admin()));

-- 4. Public reviews ------------------------------------------------------------------------------------
create table if not exists public.listing_review (
  "ReviewID" bigint generated by default as identity primary key,
  "UserID" bigint references public.profiles("UserID") on delete cascade,
  "TargetType" varchar(20) not null check ("TargetType" in ('destination','activity','lodging','meal','transport')),
  "TargetID" bigint not null,
  "ItineraryID" bigint references public.itinerary("ItineraryID") on delete set null,
  "Rating" smallint not null check ("Rating" between 1 and 5),
  "ReviewText" text check ("ReviewText" is null or length("ReviewText") <= 2000),
  "ReviewerName" varchar(60) not null default 'Traveler',
  "Status" varchar(20) not null default 'Published' check ("Status" in ('Published','Hidden')),
  "IsSynthetic" boolean not null default false,
  "CreatedAt" timestamptz not null default now(),
  "UpdatedAt" timestamptz,
  unique ("UserID", "TargetType", "TargetID")
);
create index if not exists listing_review_target on public.listing_review ("TargetType", "TargetID");

-- True when one of the caller's own trips used this listing on a day that has already come.
create or replace function private.has_used_listing(p_kind text, p_id bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.itinerary i
      join public.itinerary_item x on x."ItineraryID" = i."ItineraryID"
     where i."UserID" = private.me() and i."Status" <> 'Deleted' and x."ItemDate" <= current_date
       and x."ItemStatus" not in ('Skipped','Cancelled')
       and case p_kind
         when 'activity' then x."ActivityID" = p_id
         when 'meal' then x."MealID" = p_id
         when 'lodging' then x."AccommodationID" = p_id
         when 'transport' then x."TransportID" = p_id
         when 'destination' then i."DestinationID" = p_id
           or coalesce((select a."DestinationID" from public.activity a where a."ActivityID" = x."ActivityID"),
                       (select m."DestinationID" from public.meal_option m where m."MealID" = x."MealID"),
                       (select s."DestinationID" from public.accommodation s where s."AccommodationID" = x."AccommodationID")) = p_id
         else false end)
$$;
revoke all on function private.has_used_listing(text, bigint) from public, anon;
grant execute on function private.has_used_listing(text, bigint) to authenticated;

-- The reviewer's shown name comes from their profile, never from the app; travelers edit only their words.
create or replace function private.stamp_review() returns trigger language plpgsql set search_path = '' as $$
declare p public.profiles; st text;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    select * into p from public.profiles where "UserID" = new."UserID";
    new."ReviewerName" := left(coalesce(nullif(trim(p."PreferredName"), ''), nullif(trim(p."FirstName"), ''), 'Traveler')
      || coalesce(' ' || nullif(left(trim(p."LastName"), 1), '') || '.', ''), 60);
    new."Status" := 'Published'; new."IsSynthetic" := false; new."CreatedAt" := now(); new."UpdatedAt" := null;
    if new."ItineraryID" is not null and not private.owns(new."ItineraryID") then new."ItineraryID" := null; end if;
  elsif old."UserID" = private.me() then
    new."UserID" := old."UserID"; new."TargetType" := old."TargetType"; new."TargetID" := old."TargetID";
    new."ItineraryID" := old."ItineraryID"; new."ReviewerName" := old."ReviewerName"; new."Status" := old."Status";
    new."IsSynthetic" := old."IsSynthetic"; new."CreatedAt" := old."CreatedAt"; new."UpdatedAt" := now();
  else
    -- Administrators moderate: they can hide or publish a review, not change what someone wrote.
    st := new."Status"; new := old; new."Status" := st; new."UpdatedAt" := now();
  end if;
  return new;
end $$;
drop trigger if exists stamp_review on public.listing_review;
create trigger stamp_review before insert or update on public.listing_review
  for each row execute function private.stamp_review();
drop trigger if exists check_listing_target on public.listing_review;
create trigger check_listing_target before insert on public.listing_review
  for each row execute function private.check_listing_target();

alter table public.listing_review enable row level security;
revoke all on public.listing_review from anon, authenticated;
grant select, insert, update, delete on public.listing_review to authenticated;
drop policy if exists read_published on public.listing_review;
create policy read_published on public.listing_review for select to authenticated
  using (("Status" = 'Published' and (select private.me()) is not null) or "UserID" = (select private.me()) or (select private.is_admin()));
drop policy if exists insert_own on public.listing_review;
create policy insert_own on public.listing_review for insert to authenticated
  with check ("UserID" = (select private.me()) and private.has_used_listing("TargetType", "TargetID"));
drop policy if exists update_own on public.listing_review;
create policy update_own on public.listing_review for update to authenticated
  using ("UserID" = (select private.me()) or (select private.is_admin()))
  with check ("UserID" = (select private.me()) or (select private.is_admin()));
drop policy if exists delete_own on public.listing_review;
create policy delete_own on public.listing_review for delete to authenticated
  using ("UserID" = (select private.me()) or (select private.is_admin()));

-- Listings removed from the catalog take their tags and reviews with them.
create or replace function private.drop_listing_extras() returns trigger language plpgsql security definer set search_path = '' as $$
declare k text := tg_argv[0]; id bigint := (to_jsonb(old)->>tg_argv[1])::bigint;
begin
  delete from public.listing_attribute where "TargetType" = k and "TargetID" = id;
  delete from public.listing_review where "TargetType" = k and "TargetID" = id;
  return null;
end $$;
drop trigger if exists drop_listing_extras on public.destination;
create trigger drop_listing_extras after delete on public.destination for each row execute function private.drop_listing_extras('destination', 'DestinationID');
drop trigger if exists drop_listing_extras on public.activity;
create trigger drop_listing_extras after delete on public.activity for each row execute function private.drop_listing_extras('activity', 'ActivityID');
drop trigger if exists drop_listing_extras on public.accommodation;
create trigger drop_listing_extras after delete on public.accommodation for each row execute function private.drop_listing_extras('lodging', 'AccommodationID');
drop trigger if exists drop_listing_extras on public.meal_option;
create trigger drop_listing_extras after delete on public.meal_option for each row execute function private.drop_listing_extras('meal', 'MealID');
drop trigger if exists drop_listing_extras on public.transport_option;
create trigger drop_listing_extras after delete on public.transport_option for each row execute function private.drop_listing_extras('transport', 'TransportID');

-- 5. Own activity history ---------------------------------------------------------------------------------
alter table public.audit_log add column if not exists "ItineraryID" bigint;
alter table public.audit_log drop constraint if exists audit_log_itinerary_fkey;
alter table public.audit_log add constraint audit_log_itinerary_fkey
  foreign key ("ItineraryID") references public.itinerary("ItineraryID") on delete set null;
create index if not exists audit_log_user on public.audit_log ("UserID", "ActionDateTime" desc);
drop policy if exists read_own on public.audit_log;
create policy read_own on public.audit_log for select to authenticated using ("UserID" = (select private.me()));
-- A traveler's own record may name only their own trip.
drop policy if exists insert_own on public.audit_log;
create policy insert_own on public.audit_log for insert to authenticated
  with check ("UserID" = (select private.me()) and ("ItineraryID" is null or private.owns("ItineraryID")));

-- 6. Account deletion ---------------------------------------------------------------------------------------
alter table public.profiles add column if not exists "DeletedAt" timestamptz;
alter table public.profiles alter column auth_id drop not null;
alter table public.profiles drop constraint if exists "profiles_AccountStatus_check";
alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check
  check ("AccountStatus" in ('Active','Suspended','Deleted'));
alter table public.profiles drop constraint if exists profiles_deleted_check;
alter table public.profiles add constraint profiles_deleted_check
  check (("AccountStatus" = 'Deleted') = ("DeletedAt" is not null) and ("AccountStatus" = 'Deleted' or auth_id is not null));

create or replace function private.server_audit_types() returns text[] language sql immutable set search_path = '' as $$
  select array['CATALOG_CREATE','CATALOG_UPDATE','CATALOG_ARCHIVE','CATALOG_RESTORE','CATALOG_DELETE','PRICE_CHANGED',
               'ROLE_CHANGED','ACCOUNT_STATUS_CHANGED','RULES_UPDATED','VERIFICATION_DECISION','ACCOUNT_DELETED']
$$;

-- A deleted account stays deleted: nobody can reactivate it or change its role from the app.
create or replace function private.guard_deleted_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and old."AccountStatus" = 'Deleted' then
    raise exception 'This account was deleted' using errcode = '42501';
  end if;
  if current_user in ('authenticated', 'anon') and new."AccountStatus" = 'Deleted' then
    raise exception 'Accounts are deleted by their owner from Settings' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists guard_deleted_profile on public.profiles;
create trigger guard_deleted_profile before update on public.profiles
  for each row execute function private.guard_deleted_profile();

create or replace function public.delete_my_account() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid bigint := private.me();
  au uuid := auth.uid();
  kept int; removed int;
begin
  if uid is null or au is null then raise exception 'Sign in to delete your account' using errcode = '42501'; end if;
  if private.is_admin() then
    raise exception 'Administrator accounts are removed by another administrator' using errcode = '42501';
  end if;

  insert into public.audit_log ("UserID","ActionType","ActionDescription","ActivityStatus")
  values (uid, 'ACCOUNT_DELETED', 'Traveler deleted their account. Personal details, preferences, reviews and unbooked trips were removed.', 'Success');

  -- Trips with a booking stay as the record of a payment; everything else goes, with its days, stops,
  -- budget, routes, travelers and feedback (all cascade from the trip).
  delete from public.itinerary i
   where i."UserID" = uid and not exists (select 1 from public.booking b where b."ItineraryID" = i."ItineraryID");
  get diagnostics removed = row_count;
  select count(*) into kept from public.itinerary where "UserID" = uid;

  -- On the trips that stay, remove other people's names and needs and the trip's own answers.
  delete from public.traveler_invitation where "ItineraryID" in (select "ItineraryID" from public.itinerary where "UserID" = uid);
  delete from public.trip_traveler where "ItineraryID" in (select "ItineraryID" from public.itinerary where "UserID" = uid);
  delete from public.trip_day_preference where "ItineraryID" in (select "ItineraryID" from public.itinerary where "UserID" = uid);
  update public.itinerary set "TripPreferences" = '{}'::jsonb where "UserID" = uid;
  -- Unlink the account from other people's trips; their own records stay.
  update public.trip_traveler set "UserID" = null where "UserID" = uid;

  delete from public.listing_review where "UserID" = uid;
  -- Safety reports stay so administrators can act on them; they now point at an anonymous account.
  delete from public.itinerary_feedback where "UserID" = uid and not "IsSafetyIssue";
  delete from public.user_preference where "UserID" = uid;
  delete from public.availability where "UserID" = uid;
  delete from public.pdf_report where "UserID" = uid;

  update public.profiles
     set auth_id = null, "Email" = 'deleted-user-' || uid || '@deleted.invalid', "FirstName" = 'Deleted', "LastName" = 'traveler',
         "PhoneNumber" = null, "PreferredName" = null, "TravelFrequency" = null,
         "AccountStatus" = 'Deleted', "DeletedAt" = now(), "UpdatedAt" = now()
   where "UserID" = uid;

  -- Removes the sign-in (email and password). The profile no longer points to it, so nothing else cascades.
  delete from auth.users where id = au;
  return jsonb_build_object('removedTrips', removed, 'keptBookedTrips', kept);
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 7. apply_changes() can write the new tables ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_changes(ops jsonb) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE o jsonb; t text; k text; cols text; n int;
BEGIN
  FOR o IN SELECT * FROM jsonb_array_elements(ops) LOOP
    t := o->>'t';
    k := CASE t
      WHEN 'profiles' THEN 'UserID' WHEN 'user_preference' THEN 'PreferenceID' WHEN 'audit_log' THEN 'AuditLogID'
      WHEN 'destination' THEN 'DestinationID' WHEN 'activity' THEN 'ActivityID' WHEN 'accommodation' THEN 'AccommodationID'
      WHEN 'meal_option' THEN 'MealID' WHEN 'transport_option' THEN 'TransportID' WHEN 'itinerary' THEN 'ItineraryID'
      WHEN 'itinerary_item' THEN 'ItineraryItemID' WHEN 'trip_budget' THEN 'BudgetID' WHEN 'availability' THEN 'AvailabilityID'
      WHEN 'route' THEN 'RouteID' WHEN 'pdf_report' THEN 'ReportID' WHEN 'system_rule' THEN 'id'
      WHEN 'trip_day_preference' THEN 'DayPreferenceID' WHEN 'trip_traveler' THEN 'TravelerID'
      WHEN 'traveler_preference' THEN 'TravelerPreferenceID' WHEN 'traveler_invitation' THEN 'InvitationID'
      WHEN 'budget_category' THEN 'BudgetCategoryID' WHEN 'budget_threshold' THEN 'ThresholdID'
      WHEN 'itinerary_feedback' THEN 'FeedbackID' WHEN 'listing_verification_request' THEN 'VerificationRequestID'
      WHEN 'feedback_action' THEN 'ActionID'
      WHEN 'listing_attribute' THEN 'AttributeID' WHEN 'listing_review' THEN 'ReviewID'
    END;
    IF k IS NULL THEN RAISE EXCEPTION 'Table % cannot be written', t USING errcode = '42501'; END IF;
    IF o->>'op' = 'delete' THEN
      EXECUTE format('delete from public.%I where %I = $1', t, k) USING (o->>'id')::bigint;
    ELSE
      SELECT string_agg(quote_ident(a.attname), ',') INTO cols FROM pg_catalog.pg_attribute a
        WHERE a.attrelid = format('public.%I', t)::regclass AND a.attnum > 0 AND NOT a.attisdropped
          AND (o->'row') ? a.attname::text AND (o->>'op' = 'insert' OR a.attname::text <> k);
      IF o->>'op' = 'insert' THEN
        EXECUTE format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', t, cols, cols, t) USING o->'row';
      ELSE
        EXECUTE format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %I = $2', t, cols, cols, t, k)
          USING o->'row', (o->>'id')::bigint;
      END IF;
    END IF;
    GET DIAGNOSTICS n = row_count;
    IF n = 0 THEN RAISE EXCEPTION 'Not permitted, or the record no longer exists (%)', t USING errcode = '42501'; END IF;
  END LOOP;
END $$;

-- 8. Tags from the Dec 2026 dataset, loaded as Unverified ---------------------------------------------------------
-- Matched by name; a listing that isn't in the catalog is skipped. Free entry, price tiers and activity
-- categories are not loaded here because the app works them out from each listing's own price and type.
with src(kind, name_pattern, codes) as (values
  ('activity', 'san sebastian cathedral', array['wheelchair_accessible','family_friendly']),
  ('activity', 'bacolod public plaza', array['wheelchair_accessible','pet_friendly','family_friendly']),
  ('activity', 'the negros museum', array['air_conditioned','wheelchair_accessible','family_friendly']),
  ('activity', 'bacolod art district (orange project)', array['family_friendly','parking']),
  ('activity', 'capitol park and lagoon', array['wheelchair_accessible','pet_friendly','family_friendly']),
  ('activity', 'the ruins (talisay)', array['wheelchair_accessible','family_friendly','parking']),
  ('activity', 'campuestohan highland resort day pass', array['family_friendly','parking']),
  ('activity', 'lakawon island day tour', array['family_friendly','beachfront']),
  ('activity', 'balay negrense museum', array['family_friendly']),
  ('activity', 'mambukal seven falls & sulfur hot springs', array['family_friendly','parking']),
  ('activity', 'sugar beach swimming & kayaking', array['family_friendly','beachfront']),
  ('lodging', 'circle inn hotel & suites', array['wifi','air_conditioned','parking','pool','family_friendly']),
  ('lodging', 'go hotels bacolod', array['wifi','air_conditioned','wheelchair_accessible','parking']),
  ('lodging', 'l''fisher hotel bacolod', array['wifi','air_conditioned','wheelchair_accessible','parking','pool','family_friendly']),
  ('lodging', 'park inn by radisson bacolod', array['wifi','air_conditioned','wheelchair_accessible','pet_friendly','parking','pool','breakfast_included']),
  ('lodging', 'seda capitol central', array['wifi','air_conditioned','wheelchair_accessible','parking','pool','breakfast_included']),
  ('lodging', 'mambukal mountain resort cabin', array['family_friendly','parking']),
  ('lodging', 'mambukal mountain resort villa', array['family_friendly','parking','air_conditioned']),
  ('lodging', 'lakawon island % cottage', array['beachfront','air_conditioned','family_friendly']),
  ('lodging', 'hotel essencia dumaguete', array['wifi','air_conditioned','wheelchair_accessible','parking','breakfast_included']),
  ('meal', 'aida''s chicken inasal (manokan country)', array['family_friendly','parking']),
  ('meal', 'sharyn''s cansi house', array['family_friendly','parking']),
  ('meal', 'el ideal bakery (silay)', array['family_friendly'])
), targets as (
  select s.kind, l.id, s.codes from src s
  join lateral (
    select "ActivityID" id from public.activity where s.kind = 'activity' and lower("ActivityName") like s.name_pattern
    union all select "AccommodationID" from public.accommodation where s.kind = 'lodging' and lower("AccommodationName") like s.name_pattern
    union all select "MealID" from public.meal_option where s.kind = 'meal' and lower("MealName") like s.name_pattern
  ) l on true
)
insert into public.listing_attribute ("TargetType","TargetID","AttributeCode","VerificationStatus","Source")
select t.kind, t.id, c, 'Unverified', 'BITIPS dataset (Dec 2026), not yet confirmed'
  from targets t cross join lateral unnest(t.codes) c
on conflict ("TargetType","TargetID","AttributeCode") do nothing;
