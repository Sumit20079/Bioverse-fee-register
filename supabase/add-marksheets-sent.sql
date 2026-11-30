-- Remembers which admission marksheet files were already sent to the teacher's Telegram, so each file is sent once.
alter table public.reminder_settings add column if not exists marksheets_sent text[] not null default '{}';
