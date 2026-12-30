-- Permit the server service role to update only the passenger-recorded actual fare.
-- Existing RLS and PUBLIC/anon/authenticated revocations remain unchanged.
GRANT UPDATE (actual_fare) ON public.trips TO service_role;
