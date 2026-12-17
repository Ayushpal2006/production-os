-- TSB Studio: links the hiring team shares (the form, its answers, job descriptions) sit in the bank, next to assignments and questions (D-51, 2026-12-17).
alter table hire_bank drop constraint hire_bank_kind_check;
alter table hire_bank add constraint hire_bank_kind_check check (kind in ('assignment', 'question', 'link'));

-- As before, and takes links.
create or replace function save_bank(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); b uuid := p_id;
begin
  if coalesce(p->>'kind', '') not in ('assignment', 'question', 'link') then raise exception 'Pick assignment, question or link'; end if;
  if coalesce(trim(p->>'title'), '') = '' then raise exception 'It needs a title'; end if;
  if nullif(trim(p->>'url'), '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  if p->>'kind' = 'link' and coalesce(trim(p->>'url'), '') = '' then raise exception 'Put in the link'; end if;
  if b is null then
    insert into hire_bank (org_id, kind, title) values (m.org_id, p->>'kind', trim(p->>'title')) returning id into b;
  end if;
  update hire_bank set kind = p->>'kind', title = trim(p->>'title'), role = nullif(trim(p->>'role'), ''), body = nullif(trim(p->>'body'), ''),
    url = nullif(trim(p->>'url'), '') where id = b and org_id = m.org_id;
  if not found then raise exception 'Not found in the bank'; end if;
  return b;
end $$;

-- Where a candidate came from, in three parts: the channel (source), the person they came through, and who on our side reached out first (D-52, 2026-12-17).
alter table hire_people add column referred_by text, add column contacted_by text;

create or replace function add_people(p_job uuid, p_rows jsonb, p_stage text default 'applied', p_bank uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); b hire_bank; ids uuid[];
begin
  if not exists (select 1 from hire_jobs where id = p_job and org_id = m.org_id) then raise exception 'Role not found'; end if;
  if coalesce(p_stage, '') not in ('applied', 'screen', 'assignment', 'interview', 'offer') then raise exception 'Pick a stage'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'Add at most 500 people at a time'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where coalesce(trim(r->>'name'), '') = '') then raise exception 'Every candidate needs a name'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where nullif(r->>'cv_url', '') !~ '^https?://' or nullif(r->>'work_url', '') !~ '^https?://') then
    raise exception 'A link must start with https://';
  end if;
  if p_bank is not null then
    select * into b from hire_bank where id = p_bank and org_id = m.org_id and kind = 'assignment';
    if b.id is null then raise exception 'Pick an assignment from the bank'; end if;
  end if;
  with n as (
    insert into hire_people (job_id, name, email, phone, cv_url, work_url, source, referred_by, contacted_by, note, stage)
      select p_job, trim(r->>'name'), nullif(trim(r->>'email'), ''), nullif(trim(r->>'phone'), ''), nullif(r->>'cv_url', ''), nullif(r->>'work_url', ''),
        nullif(trim(r->>'source'), ''), nullif(trim(r->>'referred_by'), ''), nullif(trim(r->>'contacted_by'), ''), nullif(trim(r->>'note'), ''), p_stage from jsonb_array_elements(p_rows) r
    on conflict do nothing returning id)
  select coalesce(array_agg(id), '{}') into ids from n;
  if p_stage = 'assignment' then
    insert into hire_tests (person_id, bank_id, title, body, url, work_url, status, handed_at)
      select h.id, b.id, coalesce(b.title, 'Assignment'), b.body, b.url, h.work_url, case when h.work_url is null then 'sent' else 'handed' end,
        case when h.work_url is null then null else now() end from hire_people h where h.id = any(ids);
  end if;
  return cardinality(ids);
end $$;

create or replace function update_person(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m);
begin
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'Every candidate needs a name'; end if;
  if nullif(p->>'cv_url', '') !~ '^https?://' or nullif(p->>'work_url', '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  update hire_people set name = trim(p->>'name'), email = nullif(trim(p->>'email'), ''), phone = nullif(trim(p->>'phone'), ''),
    cv_url = nullif(p->>'cv_url', ''), work_url = nullif(p->>'work_url', ''), source = nullif(trim(p->>'source'), ''),
    referred_by = nullif(trim(p->>'referred_by'), ''), contacted_by = nullif(trim(p->>'contacted_by'), ''),
    note = nullif(trim(p->>'note'), ''), rating = nullif(p->>'rating', '')::int where id = x.id;
exception when unique_violation then raise exception 'Another candidate on this role has that email';
end $$;
