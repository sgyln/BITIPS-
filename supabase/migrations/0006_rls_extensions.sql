-- Migration 0006 (safe to re-run): Row Level Security for the tables added in 0005.
-- Same model as 0002: active users read reference data, administrators write;
-- itinerary children are owner-only (writes locked once paid); administrators read.

create or replace function private.owns_traveler(tid bigint) returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.trip_traveler t where t."TravelerID" = tid and private.owns(t."ItineraryID")) $$;
create or replace function private.owns_feedback(fid bigint) returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.itinerary_feedback f where f."FeedbackID" = fid and f."UserID" = private.me()) $$;
revoke all on function private.owns_traveler(bigint), private.owns_feedback(bigint) from public, anon;
grant execute on function private.owns_traveler(bigint), private.owns_feedback(bigint) to authenticated;

do $$ declare t text; begin
  foreach t in array array['negros_occidental_lgu','budget_category','budget_threshold','trip_day_preference','trip_traveler','traveler_preference','traveler_invitation','itinerary_feedback','listing_verification_request','feedback_action'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  -- Reference data: active users read, administrators write.
  foreach t in array array['negros_occidental_lgu','budget_category','budget_threshold'] loop
    execute format('drop policy if exists read_active on public.%I', t); execute format('create policy read_active on public.%I for select to authenticated using ((select private.me()) is not null)', t);
    execute format('drop policy if exists admin_insert on public.%I', t); execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('drop policy if exists admin_update on public.%I', t); execute format('create policy admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('drop policy if exists admin_delete on public.%I', t); execute format('create policy admin_delete on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
  -- Itinerary children: owner reads; owner writes until paid; administrators read.
  foreach t in array array['trip_day_preference','trip_traveler','traveler_invitation'] loop
    execute format('drop policy if exists read_own on public.%I', t); execute format('create policy read_own on public.%I for select to authenticated using (private.owns("ItineraryID") or (select private.is_admin()))', t);
    execute format('drop policy if exists insert_own on public.%I', t); execute format('create policy insert_own on public.%I for insert to authenticated with check (private.owns("ItineraryID") and not private.is_paid("ItineraryID"))', t);
    execute format('drop policy if exists update_own on public.%I', t); execute format('create policy update_own on public.%I for update to authenticated using (private.owns("ItineraryID") and not private.is_paid("ItineraryID")) with check (private.owns("ItineraryID") and not private.is_paid("ItineraryID"))', t);
    execute format('drop policy if exists delete_own on public.%I', t); execute format('create policy delete_own on public.%I for delete to authenticated using (private.owns("ItineraryID") and not private.is_paid("ItineraryID"))', t);
  end loop;
end $$;

-- A traveler row linked to a user lets that user read their own row.
drop policy if exists read_self on public.trip_traveler;
create policy read_self on public.trip_traveler for select to authenticated using ("UserID" = (select private.me()));

drop policy if exists read_own on public.traveler_preference;
create policy read_own on public.traveler_preference for select to authenticated using (private.owns_traveler("TravelerID") or (select private.is_admin()));
drop policy if exists insert_own on public.traveler_preference;
create policy insert_own on public.traveler_preference for insert to authenticated with check (private.owns_traveler("TravelerID"));
drop policy if exists update_own on public.traveler_preference;
create policy update_own on public.traveler_preference for update to authenticated using (private.owns_traveler("TravelerID")) with check (private.owns_traveler("TravelerID"));
drop policy if exists delete_own on public.traveler_preference;
create policy delete_own on public.traveler_preference for delete to authenticated using (private.owns_traveler("TravelerID"));

-- Feedback: users write and read their own; administrators read and triage.
drop policy if exists read_own on public.itinerary_feedback;
create policy read_own on public.itinerary_feedback for select to authenticated using ("UserID" = (select private.me()) or (select private.is_admin()));
drop policy if exists insert_own on public.itinerary_feedback;
create policy insert_own on public.itinerary_feedback for insert to authenticated with check ("UserID" = (select private.me()) and private.owns("ItineraryID"));
drop policy if exists admin_update on public.itinerary_feedback;
create policy admin_update on public.itinerary_feedback for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists admin_delete on public.itinerary_feedback;
create policy admin_delete on public.itinerary_feedback for delete to authenticated using ((select private.is_admin()));

drop policy if exists read_own on public.listing_verification_request;
create policy read_own on public.listing_verification_request for select to authenticated using ((select private.is_admin()) or private.owns_feedback("FeedbackID"));
drop policy if exists insert_own on public.listing_verification_request;
create policy insert_own on public.listing_verification_request for insert to authenticated with check ("FeedbackID" is not null and private.owns_feedback("FeedbackID"));
drop policy if exists admin_update on public.listing_verification_request;
create policy admin_update on public.listing_verification_request for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists admin_delete on public.listing_verification_request;
create policy admin_delete on public.listing_verification_request for delete to authenticated using ((select private.is_admin()));

drop policy if exists read_own on public.feedback_action;
create policy read_own on public.feedback_action for select to authenticated using ((select private.is_admin()) or private.owns_feedback("FeedbackID"));
drop policy if exists insert_own on public.feedback_action;
create policy insert_own on public.feedback_action for insert to authenticated with check (private.owns_feedback("FeedbackID"));
drop policy if exists admin_update on public.feedback_action;
create policy admin_update on public.feedback_action for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists admin_delete on public.feedback_action;
create policy admin_delete on public.feedback_action for delete to authenticated using ((select private.is_admin()));
