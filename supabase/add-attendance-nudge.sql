-- Morning Telegram nudge to the teacher when a regular class day has no attendance marked (once per day)
alter table public.reminder_settings add column if not exists attendance_nudge boolean not null default true;
alter table public.reminder_settings add column if not exists att_nudge_sent text not null default '';
