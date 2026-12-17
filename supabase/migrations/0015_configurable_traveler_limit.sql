-- Allow administrators to set a maximum from 1 to 10, preserving the prior default of five.
-- Keep the original absolute 1..10 CHECK; enforce the live cap whenever the party size changes.
-- Existing trips above a newly lowered limit remain editable without losing travelers.
create or replace function private.validate_traveler_limit_rule()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v jsonb := new.rules->'maxTravelers';
begin
  if v is not null then
    if jsonb_typeof(v) <> 'number' then
      raise exception 'maxTravelers must be a whole number from 1 to 10' using errcode = '23514';
    end if;
    if (v::text)::numeric not between 1 and 10 or (v::text)::numeric <> trunc((v::text)::numeric) then
      raise exception 'maxTravelers must be a whole number from 1 to 10' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.validate_traveler_limit_rule() from public, anon, authenticated;
drop trigger if exists validate_traveler_limit_rule on public.system_rule;
create trigger validate_traveler_limit_rule before insert or update on public.system_rule
for each row execute function private.validate_traveler_limit_rule();

create or replace function private.guard_traveler_limit()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare cap integer;
begin
  if tg_op = 'UPDATE' then
    if new."NumberOfTravelers" is not distinct from old."NumberOfTravelers" then return new; end if;
  end if;
  select (rules->>'maxTravelers')::integer into cap from public.system_rule where id = 1;
  cap := coalesce(cap, 5);
  if new."NumberOfTravelers" not between 1 and cap then
    raise exception 'Traveler count must be between 1 and %', cap using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.guard_traveler_limit() from public, anon, authenticated;
drop trigger if exists guard_traveler_limit on public.itinerary;
create trigger guard_traveler_limit before insert or update of "NumberOfTravelers" on public.itinerary
for each row execute function private.guard_traveler_limit();
alter table public.itinerary drop constraint if exists itinerary_travelers_1_to_5;
