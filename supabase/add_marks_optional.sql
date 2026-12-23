-- Marks are optional on the admission form: a student may leave them blank.
alter table public.applications alter column result_obtained drop not null;
alter table public.applications alter column result_total drop not null;
-- The existing checks (obtained <= total, total > 0) and the generated percentage all pass or give null when blank.
