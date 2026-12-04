-- Attendance: one row per batch per class day. Only the ABSENT students are stored (everyone else on a held day was present).
create table if not exists public.class_days (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  batch_id uuid not null references public.batches (id) on delete cascade,
  held_on date not null,
  held boolean not null default true,             -- false = no class that day (holiday)
  absent uuid[] not null default '{}',            -- ids of students who were absent
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, held_on)
);
create index if not exists class_days_batch_idx on public.class_days (owner_id, batch_id, held_on desc);
alter table public.class_days enable row level security;
drop policy if exists "own class days" on public.class_days;
create policy "own class days" on public.class_days for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Month-end attendance message to parents on Telegram
alter table public.reminder_settings add column if not exists attendance_auto boolean not null default true;
alter table public.reminder_settings add column if not exists attendance_sent_month text not null default '';
