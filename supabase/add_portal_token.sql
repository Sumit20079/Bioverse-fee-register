-- Parent portal: each student gets a private, unguessable link token (128 bits).
alter table public.students add column if not exists portal_token text not null default replace(gen_random_uuid()::text, '-', '');
create unique index if not exists students_portal_token_key on public.students (portal_token);
