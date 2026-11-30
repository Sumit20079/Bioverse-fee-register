-- Lets the backup keep-days setting go down to 1 day (was 7).
alter table public.reminder_settings drop constraint if exists reminder_settings_backup_keep_days_check;
alter table public.reminder_settings add constraint reminder_settings_backup_keep_days_check check (backup_keep_days between 1 and 365);
