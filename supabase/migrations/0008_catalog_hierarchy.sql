-- Migration 0008 (safe to re-run): destinations and places are different things (QA review 3.3).
--
-- A Destination is a city or area that people plan a trip to (Bacolod City, Sipalay City).
-- A Place is one spot inside a destination (San Sebastian Cathedral, Sugar Beach).
-- Until now the only signal was the text "(main destination)" at the end of Description, so every
-- place was treated like a city and got a 3-day trip estimate. This adds a real column, links every
-- place to its destination, and lets the database refuse records that break the rule.

alter table public.destination add column if not exists "DestinationKind" varchar(20);
-- 0005 added ParentDestinationID. Kept here too so this file works on a database that skipped it.
alter table public.destination add column if not exists "ParentDestinationID" bigint references public.destination("DestinationID") on delete set null;

-- 1. Kind, from the old description marker.
update public.destination
   set "DestinationKind" = case when "Description" ~* '\(main destination\)\s*$' then 'Destination' else 'Place' end
 where "DestinationKind" is null;

-- 2. A destination has no parent.
update public.destination set "ParentDestinationID" = null
 where "DestinationKind" = 'Destination' and "ParentDestinationID" is not null;

-- 3. A parent that is itself a place is moved up to that place's destination.
update public.destination p
   set "ParentDestinationID" = q."ParentDestinationID"
  from public.destination q
 where p."ParentDestinationID" = q."DestinationID" and q."DestinationKind" = 'Place' and q."ParentDestinationID" is not null;

-- 4. Places with no parent: the only destination in the same city, else the only one in the same region.
with c as (
  select p."DestinationID" pid, min(d."DestinationID") did, count(*) n
    from public.destination p join public.destination d
      on d."DestinationKind" = 'Destination' and d."Status" <> 'Archived' and lower(trim(d."City")) = lower(trim(p."City"))
   where p."DestinationKind" = 'Place' and p."ParentDestinationID" is null and coalesce(trim(p."City"), '') <> ''
   group by p."DestinationID")
update public.destination x set "ParentDestinationID" = c.did from c where x."DestinationID" = c.pid and c.n = 1;

with r as (
  select p."DestinationID" pid, min(d."DestinationID") did, count(*) n
    from public.destination p join public.destination d
      on d."DestinationKind" = 'Destination' and d."Status" <> 'Archived' and d."Region" = p."Region"
   where p."DestinationKind" = 'Place' and p."ParentDestinationID" is null
   group by p."DestinationID")
update public.destination x set "ParentDestinationID" = r.did from r where x."DestinationID" = r.pid and r.n = 1;

-- 5. The marker text is no longer needed.
update public.destination
   set "Description" = nullif(regexp_replace("Description", '\s*\(main destination\)\s*$', '', 'i'), '')
 where "Description" ~* '\(main destination\)\s*$';

alter table public.destination alter column "DestinationKind" set default 'Place';
alter table public.destination alter column "DestinationKind" set not null;
alter table public.destination drop constraint if exists destination_kind_check;
alter table public.destination add constraint destination_kind_check check ("DestinationKind" in ('Destination','Place'));
create index if not exists destination_parent_idx on public.destination ("ParentDestinationID");

-- 6. Rules the database keeps, whoever writes (app, SQL editor or API):
--    a destination has no parent; a place's parent must be a destination; a destination that still
--    has places can't be turned into a place.
create or replace function private.guard_destination_kind() returns trigger language plpgsql set search_path = '' as $$
declare parent_kind text;
begin
  if new."DestinationKind" = 'Destination' then
    if new."ParentDestinationID" is not null then
      raise exception 'A destination can''t be inside another destination. Clear "Inside destination" or make it a place.' using errcode = '23514';
    end if;
  else
    if new."ParentDestinationID" is not null then
      if new."ParentDestinationID" = new."DestinationID" then
        raise exception 'A place can''t be inside itself.' using errcode = '23514';
      end if;
      select "DestinationKind" into parent_kind from public.destination where "DestinationID" = new."ParentDestinationID";
      if parent_kind is distinct from 'Destination' then
        raise exception 'A place must be inside a destination (a city or area), not inside another place.' using errcode = '23514';
      end if;
    end if;
    if tg_op = 'UPDATE' and old."DestinationKind" = 'Destination'
       and exists (select 1 from public.destination c where c."ParentDestinationID" = new."DestinationID") then
      raise exception 'Other places are filed under this destination. Move them before making it a place.' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_destination_kind on public.destination;
create trigger guard_destination_kind before insert or update of "DestinationKind", "ParentDestinationID" on public.destination
  for each row execute function private.guard_destination_kind();

-- 7. New trips start from a destination, never from a single place. Existing trips are left alone.
create or replace function private.guard_itinerary_destination() returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new."DestinationID" is distinct from old."DestinationID")
     and not exists (select 1 from public.destination d where d."DestinationID" = new."DestinationID" and d."DestinationKind" = 'Destination') then
    raise exception 'Trips are planned for a destination (a city or area). Pick the destination this place is in.' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists guard_itinerary_destination on public.itinerary;
create trigger guard_itinerary_destination before insert or update of "DestinationID" on public.itinerary
  for each row execute function private.guard_itinerary_destination();

-- Places that still have no destination after this migration, for an admin to fix by hand:
--   select "DestinationID", "DestinationName", "City", "Region" from public.destination
--    where "DestinationKind" = 'Place' and "ParentDestinationID" is null;
