-- Telegram heads-up to the teacher when a student misses 3 or more classes in a row (once per streak)
alter table public.reminder_settings add column if not exists attendance_alerts boolean not null default true;
alter table public.reminder_settings add column if not exists att_alert_state jsonb not null default '{}'::jsonb;
