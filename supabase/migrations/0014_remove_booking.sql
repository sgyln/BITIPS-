-- Trip booking is out of scope (a stated limitation), so travelers can no longer call the payment function.
-- Tables are left in place; to undo: grant execute on function public.pay_itinerary(bigint, text, text) to authenticated;
revoke execute on function public.pay_itinerary(bigint, text, text) from public, anon, authenticated;
