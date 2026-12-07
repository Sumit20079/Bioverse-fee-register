-- Class timetable per batch: { "days": [1,3,5], "time": "17:00" } (0 = Sunday)
alter table public.batches add column if not exists schedule jsonb;
