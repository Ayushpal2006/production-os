-- TSB Studio: hiring from application to first day (D-43, 2026-12-17). Adds the HR role to hiring, an assignment stage with review,
-- a bank (assignments, interview questions, people kept for later), a public apply page per role, and one-click onboarding.

-- ---------- who: the project manager, co-founders and HR ----------
create or replace function hire_admin() returns members
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not (is_admin(m) or m.role = 'hr') then raise exception 'Only the PM or a co-founder, or HR, can use hiring'; end if;
  return m;
end $$;
drop policy read_hire_jobs on hire_jobs;
create policy read_hire_jobs on hire_jobs for select to authenticated using (org_id = (me()).org_id and (me()).role in ('pm', 'lead', 'hr'));

-- HR follows new people through their guide and can review their first piece of work.
drop policy read_guide_steps on guide_steps;
create policy read_guide_steps on guide_steps for select to authenticated
  using (member_id = (me()).id or ((me()).role in ('pm', 'lead', 'hr') and member_id in (select id from members where org_id = (me()).org_id)));
drop policy read_guide_tests on guide_tests;
create policy read_guide_tests on guide_tests for select to authenticated
  using (member_id = (me()).id or ((me()).role in ('pm', 'lead', 'hr') and member_id in (select id from members where org_id = (me()).org_id)));
create or replace function review_test(p_test uuid, p_ok boolean, p_feedback text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); t guide_tests;
begin
  if m.role is null or not (is_admin(m) or m.role = 'hr') then raise exception 'Only the PM or a co-founder, or HR, can review this'; end if;
  select g.* into t from guide_tests g join members x on x.id = g.member_id where g.id = p_test and x.org_id = m.org_id and g.status = 'sent' for update of g;
  if t.id is null then raise exception 'This is already reviewed'; end if;
  if not coalesce(p_ok, false) and coalesce(trim(p_feedback), '') = '' then raise exception 'Write what to fix'; end if;
  update guide_tests set status = case when p_ok then 'passed' else 'again' end, feedback = nullif(trim(p_feedback), ''),
    reviewed_by = m.id, reviewed_at = now() where id = t.id;
  perform notify(array[t.member_id], null, case when p_ok then 'Your first piece of work passed' else 'Your first piece of work needs a fix: ' || trim(p_feedback) end, m.id);
end $$;

-- ---------- tables ----------
alter table hire_people drop constraint hire_people_stage_check;
alter table hire_people add constraint hire_people_stage_check check (stage in ('applied', 'screen', 'assignment', 'interview', 'offer', 'hired', 'rejected'));
alter table hire_people add column keep boolean not null default false; -- worth asking again for another role
alter table hire_people add column member_id uuid references members on delete set null; -- set once they are on the team
alter table hire_jobs add column public boolean not null default false; -- the apply page is open

create table hire_bank (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade,
  kind text not null check (kind in ('assignment', 'question')), role text, title text not null, body text,
  url text check (url ~ '^https?://'), created_at timestamptz not null default now());
create table hire_tests (
  id uuid primary key default gen_random_uuid(), person_id uuid not null references hire_people on delete cascade,
  bank_id uuid references hire_bank on delete set null, title text not null, body text, url text, due date,
  token uuid not null unique default gen_random_uuid(), -- the candidate's private link
  status text not null default 'sent' check (status in ('sent', 'handed', 'passed', 'failed')),
  work_url text check (work_url ~ '^https?://'), work_note text, sent_at timestamptz not null default now(), handed_at timestamptz,
  score int check (score between 1 and 5), feedback text, reviewed_by uuid references members on delete set null, reviewed_at timestamptz);
create unique index one_open_hire_test on hire_tests (person_id) where status in ('sent', 'handed');
alter table hire_bank enable row level security;
alter table hire_tests enable row level security;
create policy read_hire_bank on hire_bank for select to authenticated using (org_id = (me()).org_id and (me()).role in ('pm', 'lead', 'hr'));
create policy read_hire_tests on hire_tests for select to authenticated using (person_id in (select id from hire_people));
grant select on hire_bank, hire_tests to authenticated;

-- ---------- inside helpers ----------
create function hire_move(x hire_people, p_stage text, p_by uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if x.stage = p_stage then return; end if;
  update hire_people set stage = p_stage, stage_at = now() where id = x.id;
  insert into hire_moves (person_id, from_stage, to_stage, by_id) values (x.id, x.stage, p_stage, p_by);
  -- The decision is made, so an assignment still open closes with it: no more hand-ins, nothing left to review.
  if p_stage in ('hired', 'rejected') then
    update hire_tests set status = case p_stage when 'hired' then 'passed' else 'failed' end, reviewed_by = p_by, reviewed_at = now()
      where person_id = x.id and status in ('sent', 'handed');
  end if;
end $$;
create function hire_tell(p_org uuid, p_body text) returns void
language sql security definer set search_path = public as $$
  select notify((select array_agg(id) from members where org_id = p_org and role::text in ('pm', 'hr')), null, p_body, null) $$;

create or replace function move_person(p_id uuid, p_stage text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m);
begin
  if coalesce(p_stage, '') not in ('applied', 'screen', 'assignment', 'interview', 'offer', 'hired', 'rejected') then raise exception 'Pick a stage'; end if;
  perform hire_move(x, p_stage, m.id);
end $$;

create function keep_person(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m);
begin
  update hire_people set keep = coalesce(p_on, false) where id = x.id;
end $$;

-- Opens or closes the public apply page of a role.
create function set_job_public(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin();
begin
  update hire_jobs set public = coalesce(p_on, false) where id = p_id and org_id = m.org_id;
  if not found then raise exception 'Role not found'; end if;
end $$;

-- ---------- the bank ----------
create function save_bank(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); b uuid := p_id;
begin
  if coalesce(p->>'kind', '') not in ('assignment', 'question') then raise exception 'Pick assignment or question'; end if;
  if coalesce(trim(p->>'title'), '') = '' then raise exception 'It needs a title'; end if;
  if nullif(trim(p->>'url'), '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  if b is null then
    insert into hire_bank (org_id, kind, title) values (m.org_id, p->>'kind', trim(p->>'title')) returning id into b;
  end if;
  update hire_bank set kind = p->>'kind', title = trim(p->>'title'), role = nullif(trim(p->>'role'), ''), body = nullif(trim(p->>'body'), ''),
    url = nullif(trim(p->>'url'), '') where id = b and org_id = m.org_id;
  if not found then raise exception 'Not found in the bank'; end if;
  return b;
end $$;
create function delete_bank(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin();
begin
  delete from hire_bank where id = p_id and org_id = m.org_id;
end $$;

-- ---------- assignments ----------
-- Gives one assignment to several people at once and moves them to that stage. Someone who already has one open is left out.
-- Returns who got it, with their private link, for the email.
create function send_test(p_people uuid[], p_bank uuid, p_due date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); b hire_bank; x hire_people; t uuid; got jsonb := '[]';
begin
  select * into b from hire_bank where id = p_bank and org_id = m.org_id and kind = 'assignment';
  if b.id is null then raise exception 'Pick an assignment from the bank'; end if;
  if coalesce(cardinality(p_people), 0) = 0 then raise exception 'Pick at least one person'; end if;
  if cardinality(p_people) > 100 then raise exception 'Send to at most 100 people at a time'; end if;
  for x in select h.* from hire_people h join hire_jobs j on j.id = h.job_id where h.id = any(p_people) and j.org_id = m.org_id order by h.name loop
    continue when exists (select 1 from hire_tests where person_id = x.id and status in ('sent', 'handed'));
    insert into hire_tests (person_id, bank_id, title, body, url, due) values (x.id, b.id, b.title, b.body, b.url, p_due) returning token into t;
    perform hire_move(x, 'assignment', m.id);
    got := got || jsonb_build_object('name', x.name, 'email', x.email, 'token', t, 'title', b.title);
  end loop;
  return got;
end $$;

-- Work that came back by WhatsApp or email: a manager or HR puts the link in.
create function record_work(p_test uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); t hire_tests;
begin
  select * into t from hire_tests where id = p_test;
  perform hire_person(t.person_id, m);
  if t.status not in ('sent', 'handed') then raise exception 'This is already reviewed'; end if;
  if coalesce(trim(p_url), '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  update hire_tests set work_url = trim(p_url), status = 'handed', handed_at = now() where id = t.id;
end $$;

-- p_next: where the person goes (interview, offer or rejected), or 'again' to ask for a better version on the same link.
create function review_hire_test(p_test uuid, p_score int, p_feedback text, p_next text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); t hire_tests; x hire_people;
begin
  select * into t from hire_tests where id = p_test for update;
  x := hire_person(t.person_id, m);
  if t.status <> 'handed' then raise exception 'There is no work to review yet'; end if;
  if coalesce(p_next, '') not in ('interview', 'offer', 'rejected', 'again') then raise exception 'Pick what happens next'; end if;
  if p_next = 'again' and coalesce(trim(p_feedback), '') = '' then raise exception 'Write what to fix'; end if;
  update hire_tests set score = p_score, feedback = nullif(trim(p_feedback), ''), reviewed_by = m.id, reviewed_at = now(),
    status = case p_next when 'again' then 'sent' when 'rejected' then 'failed' else 'passed' end where id = t.id;
  if p_score is not null then update hire_people set rating = p_score where id = x.id; end if;
  if p_next <> 'again' then perform hire_move(x, p_next, m.id); end if;
end $$;

-- ---------- one click from candidate to team member ----------
-- They sign in with this email and land in their role guide. HR cannot hand out the powers of a manager.
create function onboard_person(p_id uuid, p_role member_role) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); x hire_people := hire_person(p_id, m); who uuid;
begin
  if x.email is null or position('@' in x.email) = 0 then raise exception 'Add their email first. They sign in with it'; end if;
  if p_role is null then raise exception 'Pick a role'; end if;
  if p_role::text in ('pm', 'lead', 'hr') and not is_admin(m) then raise exception 'Only the PM or a co-founder can give this role'; end if;
  select id into who from members where org_id = m.org_id and lower(email) = lower(x.email);
  if who is null then
    insert into members (org_id, email, name, role) values (m.org_id, lower(x.email), x.name, p_role) returning id into who;
  end if;
  update hire_people set member_id = who where id = x.id;
  perform hire_move(x, 'hired', m.id);
  return who;
end $$;

-- ---------- people who already applied or already have an assignment ----------
drop function add_people(uuid, jsonb);
-- p_stage 'assignment': each gets an open assignment; a row with a work link counts as handed in, ready to review.
create function add_people(p_job uuid, p_rows jsonb, p_stage text default 'applied', p_bank uuid default null) returns int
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
    insert into hire_people (job_id, name, email, phone, cv_url, work_url, source, note, stage)
      select p_job, trim(r->>'name'), nullif(trim(r->>'email'), ''), nullif(trim(r->>'phone'), ''), nullif(r->>'cv_url', ''), nullif(r->>'work_url', ''),
        nullif(trim(r->>'source'), ''), nullif(trim(r->>'note'), ''), p_stage from jsonb_array_elements(p_rows) r
    on conflict do nothing returning id)
  select coalesce(array_agg(id), '{}') into ids from n;
  if p_stage = 'assignment' then
    insert into hire_tests (person_id, bank_id, title, body, url, work_url, status, handed_at)
      select h.id, b.id, coalesce(b.title, 'Assignment'), b.body, b.url, h.work_url, case when h.work_url is null then 'sent' else 'handed' end,
        case when h.work_url is null then null else now() end from hire_people h where h.id = any(ids);
  end if;
  return cardinality(ids);
end $$;

-- ---------- open to the public: no sign-in, so each gives out as little as it can ----------
create function open_job(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', title, 'team', team, 'kind', kind, 'note', note) from hire_jobs where id = p_id and public and status = 'open' $$;

create function apply_job(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare j hire_jobs; n int;
begin
  select * into j from hire_jobs where id = p_id and public and status = 'open' for update; -- the lock makes the daily count exact
  if j.id is null then raise exception 'This role is closed'; end if;
  if coalesce(trim(p->>'name'), '') = '' then raise exception 'Write your name'; end if;
  if coalesce(trim(p->>'email'), '') !~ '^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$' then raise exception 'Write a valid email'; end if;
  if nullif(trim(p->>'cv_url'), '') !~ '^https?://' or nullif(trim(p->>'work_url'), '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  if nullif(trim(p->>'cv_url'), '') is null and nullif(trim(p->>'work_url'), '') is null then raise exception 'Add a link to your CV or your work'; end if;
  if length(p->>'name') > 120 or length(p->>'email') > 200 or length(p->>'phone') > 40 or length(p->>'cv_url') > 600 or length(p->>'work_url') > 600 or length(p->>'note') > 2000 then
    raise exception 'One of the answers is too long';
  end if;
  if (select count(*) from hire_people where job_id = j.id and source = 'Apply page' and created_at > now() - interval '1 day') >= 200 then
    raise exception 'Too many applications today. Please try again tomorrow';
  end if;
  insert into hire_people (job_id, name, email, phone, cv_url, work_url, source, note)
    values (j.id, trim(p->>'name'), lower(trim(p->>'email')), nullif(trim(p->>'phone'), ''), nullif(trim(p->>'cv_url'), ''), nullif(trim(p->>'work_url'), ''), 'Apply page', nullif(trim(p->>'note'), ''))
    on conflict do nothing; -- the same answer either way, so nobody can find out who applied
  get diagnostics n = row_count;
  if n > 0 then perform hire_tell(j.org_id, 'New application for ' || j.title || ': ' || trim(p->>'name')); end if;
end $$;

create function open_test(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', split_part(x.name, ' ', 1), 'job', j.title, 'title', t.title, 'body', t.body, 'url', t.url, 'due', t.due, 'status', t.status,
    'work_url', t.work_url, 'fix', case when t.status = 'sent' then t.feedback end)
  from hire_tests t join hire_people x on x.id = t.person_id join hire_jobs j on j.id = x.job_id where t.token = p_token $$;

create function hand_in_test(p_token uuid, p_url text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare t hire_tests; x hire_people; j hire_jobs;
begin
  select * into t from hire_tests where token = p_token for update;
  if t.id is null then raise exception 'This link does not work'; end if;
  if t.status not in ('sent', 'handed') then raise exception 'This work is already reviewed'; end if;
  if coalesce(trim(p_url), '') !~ '^https?://' then raise exception 'The link must start with https://'; end if;
  if length(p_url) > 600 or length(p_note) > 2000 then raise exception 'One of the answers is too long'; end if;
  update hire_tests set work_url = trim(p_url), work_note = nullif(trim(p_note), ''), status = 'handed', handed_at = now() where id = t.id;
  if t.status = 'sent' then
    select * into x from hire_people where id = t.person_id;
    select * into j from hire_jobs where id = x.job_id;
    perform hire_tell(j.org_id, x.name || ' handed in their assignment for ' || j.title);
  end if;
end $$;

revoke execute on function hire_move(hire_people, text, uuid), hire_tell(uuid, text), keep_person(uuid, boolean), set_job_public(uuid, boolean), save_bank(uuid, jsonb),
  delete_bank(uuid), send_test(uuid[], uuid, date), record_work(uuid, text), review_hire_test(uuid, int, text, text), onboard_person(uuid, member_role),
  add_people(uuid, jsonb, text, uuid), open_job(uuid), apply_job(uuid, jsonb), open_test(uuid), hand_in_test(uuid, text, text) from public, anon, authenticated;
grant execute on function keep_person(uuid, boolean), set_job_public(uuid, boolean), save_bank(uuid, jsonb), delete_bank(uuid), send_test(uuid[], uuid, date),
  record_work(uuid, text), review_hire_test(uuid, int, text, text), onboard_person(uuid, member_role), add_people(uuid, jsonb, text, uuid) to authenticated;
grant execute on function open_job(uuid), apply_job(uuid, jsonb), open_test(uuid), hand_in_test(uuid, text, text) to anon, authenticated;

-- ---------- a starter bank, to edit or delete ----------
insert into hire_bank (org_id, kind, role, title, body)
select o.id, v.* from orgs o, (values
  ('assignment', 'Video editor', 'Edit one Short (30 to 40 seconds)', E'Use the raw clip in the link. If there is no link, pick any talking-head clip you have the right to use.\n\n1. Cut it to 30 to 40 seconds. The hook lands in the first 3 seconds.\n2. Vertical, 1080 x 1920.\n3. Captions on screen in English, correct spelling, readable on mute.\n4. Clean voice, music well below it.\n5. End the moment the point lands.\n\nShare a Drive link that anyone with the link can open.'),
  ('assignment', 'Script writer', 'Write one 60-second script', E'Topic: one AI tool that saves a working person an hour a week.\n\nFour parts: Hook, Proof, Process, CTA. Simple Hinglish. Explain any hard word the first time.\nProof must be real: add the source link for every number.\n\nShare a Google Doc that anyone with the link can read.'),
  ('assignment', 'Designer', 'Design one YouTube thumbnail and one carousel cover', E'Topic: how to price your first freelance project.\n\nThumbnail 1280 x 720, carousel cover 1080 x 1350. One clear message each, readable at phone size, English text only.\n\nShare the PNG files and the editable file in one Drive folder.'),
  ('question', null, 'Show me one piece of work you are proud of. What exactly did you do in it?', null),
  ('question', null, 'Tell me about feedback you did not agree with. What did you do?', null),
  ('question', null, 'How many hours a week can you give us, and from which date?', null),
  ('question', 'Video editor', 'How long does a 10-minute talking-head edit take you, from raw footage to the final export?', null),
  ('question', 'Video editor', 'A viewer drops off at 20 seconds. What do you check in the edit?', null),
  ('question', 'Script writer', 'How do you check a number before it goes into a script?', null)) v(kind, role, title, body);
