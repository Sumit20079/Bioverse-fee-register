-- Marks and the marksheet file are optional on the admission form: a student may leave them blank.
alter table public.applications alter column result_obtained drop not null;
alter table public.applications alter column result_total drop not null;
-- The existing checks (obtained <= total, total > 0) and the generated percentage all pass or give null when blank.

-- The marksheet is no longer required for any class (everything else in the function is unchanged).
create or replace function public.submit_application(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_year  int := extract(year from (now() at time zone 'Asia/Kolkata'))::int;
  v_n     int;
  v_id    text;
  v_path  text := nullif(p->>'marksheet_path', '');
  v_sem   smallint := nullif(p->>'semester', '')::smallint;
begin
  if coalesce(p->>'website', '') <> '' then raise exception 'rejected'; end if;
  if coalesce((p->>'elapsed_ms')::int, 0) < 4000 then raise exception 'too fast'; end if;

  if v_path is not null and v_path !~ '^incoming/[0-9a-f-]{36}\.(pdf|jpg|jpeg|png)$' then
    raise exception 'bad file path';
  end if;
  -- semester is asked for class 11 and 12 and their NEET batches: 11 -> 1 or 2, 12 -> 3 or 4
  if (p->>'class') in ('11','11+NEET') then
    if v_sem is null or v_sem not between 1 and 2 then raise exception 'semester required'; end if;
  elsif (p->>'class') in ('12','12+NEET') then
    if v_sem is null or v_sem not between 3 and 4 then raise exception 'semester required'; end if;
  else
    v_sem := null;
  end if;

  select owner_id into v_owner from public.batches order by created_at limit 1;
  if v_owner is null then raise exception 'not set up'; end if;

  insert into public.admission_counters (year, last) values (v_year, 1)
    on conflict (year) do update set last = public.admission_counters.last + 1
    returning last into v_n;
  v_id := 'BV' || lpad((v_year % 100)::text, 2, '0') || '-' || lpad(v_n::text, 4, '0');

  insert into public.applications (
    owner_id, admission_id,
    student_name, gender, class, semester, school, board, student_phone, student_email, address, blood_group, hobby,
    father_name, father_phone, father_profession, mother_name, mother_phone, mother_profession, main_contact,
    result_obtained, result_total, marksheet_path,
    careers, career_other, batch_location, result_expectation, referred_from,
    wants_counselling, wants_scholarship, consent
  ) values (
    v_owner, v_id,
    trim(p->>'student_name'), p->>'gender', p->>'class', v_sem, trim(p->>'school'), p->>'board', p->>'student_phone',
    trim(p->>'student_email'), trim(p->>'address'), nullif(p->>'blood_group', ''), nullif(trim(p->>'hobby'), ''),
    nullif(trim(p->>'father_name'), ''), nullif(p->>'father_phone', ''), nullif(trim(p->>'father_profession'), ''),
    nullif(trim(p->>'mother_name'), ''), nullif(p->>'mother_phone', ''), nullif(trim(p->>'mother_profession'), ''),
    p->>'main_contact',
    (p->>'result_obtained')::numeric, (p->>'result_total')::numeric, v_path,
    array(select jsonb_array_elements_text(p->'careers')), nullif(trim(p->>'career_other'), ''),
    p->>'batch_location', nullif(trim(p->>'result_expectation'), ''), p->>'referred_from',
    (p->>'wants_counselling')::boolean, (p->>'wants_scholarship')::boolean, (p->>'consent')::boolean
  );
  return v_id;
end $$;

revoke all on function public.submit_application(jsonb) from public;
revoke execute on function public.submit_application(jsonb) from authenticated;
grant execute on function public.submit_application(jsonb) to anon;
