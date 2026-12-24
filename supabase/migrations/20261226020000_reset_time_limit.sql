-- Replacing the demo data writes 10,000 to 15,000 rows in one call. That takes 2 to 6 seconds, and the API
-- stops every call after 8. Only the server can call this function, so only this one gets more time.
-- It stays below the 60 seconds of the nightly job, so that job still hears about a failure.
alter function public.replace_demo_data(jsonb, text) set statement_timeout = '45s';
