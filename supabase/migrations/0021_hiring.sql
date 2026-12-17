-- TSB Studio: hiring (decision D-38, 2026-12-17). Open roles, the people who applied, and their way from Applied to Hired.
-- Candidates' names, phones and CVs are private: only the project manager and co-founders can read or change anything here.
create table hire_jobs (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade,
  title text not null, team text, kind text not null default 'full_time' check (kind in ('full_time', 'part_time', 'freelance', 'intern')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'paused', 'closed')),
  target date, note text, created_by uuid references members on delete set null, created_at timestamptz not null default now());
create table hire_people (
  id uuid primary key default gen_random_uuid(), job_id uuid not null references hire_jobs on delete cascade,
  name text not null, email text, phone text, cv_url text check (cv_url ~ '^https?://'), work_url text check (work_url ~ '^https?://'),
  source text, note text, rating int check (rating between 1 and 5),
  stage text not null default 'applied' check (stage in ('applied', 'screen', 'interview', 'offer', 'hired', 'rejected')),
  stage_at timestamptz not null default now(), created_at timestamptz not null default now());
create index on hire_people (job_id);
create unique index one_email_per_job on hire_people (job_id, lower(email)) where email is not null;
create table hire_moves (
  id bigint generated always as identity primary key, person_id uuid not null references hire_people on delete cascade,
  from_stage text not null, to_stage text not null, by_id uuid references members on delete set null, at timestamptz not null default now());
create table hire_interviews (
  id uuid primary key default gen_random_uuid(), person_id uuid not null references hire_people on delete cascade,
  at timestamptz not null, with_id uuid references members on delete set null, link text check (link ~ '^https?://'), created_at timestamptz not null default now());

alter table hire_jobs enable row level security;
alter table hire_people enable row level security;
alter table hire_moves enable row level security;
alter table hire_interviews enable row level security;
-- Each table reads through the one above it, so a person is visible only when their job is.
create policy read_hire_jobs on hire_jobs for select to authenticated using (org_id = (me()).org_id and (me()).role in ('pm', 'lead'));
create policy read_hire_people on hire_people for select to authenticated using (job_id in (select id from hire_jobs));
create policy read_hire_moves on hire_moves for select to authenticated using (person_id in (select id from hire_people));
create policy read_hire_interviews on hire_interviews for select to authenticated using (person_id in (select id from hire_people));
grant select on hire_jobs, hire_people, hire_moves, hire_interviews to authenticated;

create function hire_admin() returns members
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can use hiring'; end if;
  return m;
end $$;

create function hire_person(p_id uuid, m members) returns hire_people
language plpgsql stable security definer set search_path = public as $$
declare p hire_people;
begin
  select x.* into p from hire_people x join hire_jobs j on j.id = x.job_id where x.id = p_id and j.org_id = m.org_id;
  if p.id is null then raise exception 'Candidate not found'; end if;
  return p;
end $$;

-- A null id adds a role; an id changes it. Every field is sent each time.
create function save_job(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); j uuid;
begin
  if coalesce(trim(p->>'title'), '') = '' then raise exception 'A role needs a title'; end if;
  if p_id is null then
    insert into hire_jobs (org_id, title, created_by) values (m.org_id, trim(p->>'title'), m.id) returning id into j;
  else
    select id into j from hire_jobs where id = p_id and org_id = m.org_id;
    if j is null then raise exception 'Role not found'; end if;
  end if;
  update hire_jobs set title = trim(p->>'title'), team = nullif(trim(p->>'team'), ''), kind = coalesce(nullif(p->>'kind', ''), kind),
    priority = coalesce(nullif(p->>'priority', ''), priority), status = coalesce(nullif(p->>'status', ''), status),
    target = nullif(p->>'target', '')::date, note = nullif(trim(p->>'note'), '') where id = j;
  return j;
end $$;

create function delete_job(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin();
begin
  delete from hire_jobs where id = p_id and org_id = m.org_id;
end $$;

-- One candidate from the form, or many pasted from a sheet. Someone already on this role (same email) is skipped. Returns how many were added.
create function add_people(p_job uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); n int;
begin
  if not exists (select 1 from hire_jobs where id = p_job and org_id = m.org_id) then raise exception 'Role not found'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'Add at most 500 people at a time'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where coalesce(trim(r->>'name'), '') = '') then raise exception 'Every candidate needs a name'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where nullif(r->>'cv_url', '') !~ '^https?://' or nullif(r->>'work_url', '') !~ '^https?://') then
    raise exception 'A link must start with https://';
  end if;
  insert into hire_people (job_id, name, email, phone, cv_url, work_url, source, note)
    select p_job, trim(r->>'name'), nullif(trim(r->>'email'), ''), nullif(trim(r->>'phone'), ''), nullif(r->>'cv_url', ''), nullif(r->>'work_url', ''),
      nullif(trim(r->>'source'), ''), nullif(trim(r->>'note'), '') from jsonb_array_elements(p_rows) r
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function update_person(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m);
begin
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'Every candidate needs a name'; end if;
  if nullif(p->>'cv_url', '') !~ '^https?://' or nullif(p->>'work_url', '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  update hire_people set name = trim(p->>'name'), email = nullif(trim(p->>'email'), ''), phone = nullif(trim(p->>'phone'), ''),
    cv_url = nullif(p->>'cv_url', ''), work_url = nullif(p->>'work_url', ''), source = nullif(trim(p->>'source'), ''),
    note = nullif(trim(p->>'note'), ''), rating = nullif(p->>'rating', '')::int where id = x.id;
exception when unique_violation then raise exception 'Another candidate on this role has that email';
end $$;

create function move_person(p_id uuid, p_stage text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m);
begin
  if coalesce(p_stage, '') not in ('applied', 'screen', 'interview', 'offer', 'hired', 'rejected') then raise exception 'Pick a stage'; end if;
  if x.stage = p_stage then return; end if;
  update hire_people set stage = p_stage, stage_at = now() where id = x.id;
  insert into hire_moves (person_id, from_stage, to_stage, by_id) values (x.id, x.stage, p_stage, m.id);
end $$;

create function delete_person(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m);
begin
  delete from hire_people where id = x.id;
end $$;

create function add_interview(p_person uuid, p_at timestamptz, p_with uuid, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_person, m);
begin
  if p_at is null then raise exception 'Pick a date and time'; end if;
  if nullif(trim(p_link), '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  if p_with is not null and not exists (select 1 from members where id = p_with and org_id = m.org_id) then raise exception 'Person not found'; end if;
  insert into hire_interviews (person_id, at, with_id, link) values (x.id, p_at, p_with, nullif(trim(p_link), ''));
end $$;

create function delete_interview(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin();
begin
  delete from hire_interviews i using hire_people x, hire_jobs j where i.id = p_id and x.id = i.person_id and j.id = x.job_id and j.org_id = m.org_id;
end $$;

revoke execute on function hire_admin(), hire_person(uuid, members), save_job(uuid, jsonb), delete_job(uuid), add_people(uuid, jsonb), update_person(uuid, jsonb),
  move_person(uuid, text), delete_person(uuid), add_interview(uuid, timestamptz, uuid, text), delete_interview(uuid) from public, anon, authenticated;
grant execute on function save_job(uuid, jsonb), delete_job(uuid), add_people(uuid, jsonb), update_person(uuid, jsonb),
  move_person(uuid, text), delete_person(uuid), add_interview(uuid, timestamptz, uuid, text), delete_interview(uuid) to authenticated;
