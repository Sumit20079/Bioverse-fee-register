-- Two backup choices the teacher can change in Settings: send the file to Telegram or not, and how many days of nightly copies Supabase keeps.
alter table public.reminder_settings
  add column if not exists backup_telegram boolean not null default true,
  add column if not exists backup_keep_days integer not null default 30 check (backup_keep_days between 7 and 365);
