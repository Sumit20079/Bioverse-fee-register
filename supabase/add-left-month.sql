-- The month a student left (set when "Still attending" is switched off). Null = still here, or left before this was tracked.
alter table public.students add column if not exists left_month date;
