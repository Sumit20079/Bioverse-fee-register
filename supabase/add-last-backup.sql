-- Remembers how the last backup went (time, size, where it was saved) so Settings can show it.
alter table public.reminder_settings add column if not exists last_backup jsonb;
