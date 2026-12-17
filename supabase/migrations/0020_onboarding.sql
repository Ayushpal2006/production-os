-- TSB Studio: the role guide as modules that open one after another, and a first piece of work that a manager reviews (D-37, 2026-12-17).

-- One row per finished module. `misses` counts the wrong answers before the right one, so a manager sees where help is needed.
create table guide_steps (
  member_id uuid not null references members on delete cascade,
  guide text not null check (guide in ('writer', 'presenter', 'editor', 'designer')),
  module text not null check (module ~ '^[a-z-]{1,30}$'),
  misses int not null default 0, done_at timestamptz not null default now(),
  primary key (member_id, guide, module));

create table guide_tests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members on delete cascade,
  guide text not null check (guide in ('writer', 'presenter', 'editor', 'designer')),
  url text not null, note text,
  status text not null default 'sent' check (status in ('sent', 'passed', 'again')),
  feedback text, reviewed_by uuid references members on delete set null,
  created_at timestamptz not null default now(), reviewed_at timestamptz);
create unique index one_open_test on guide_tests (member_id, guide) where status = 'sent';

alter table guide_steps enable row level security;
alter table guide_tests enable row level security;
-- Your own, or everyone's on your team for the project manager and co-founders.
create policy read_guide_steps on guide_steps for select to authenticated
  using (member_id = (me()).id or ((me()).role in ('pm', 'lead') and member_id in (select id from members where org_id = (me()).org_id)));
create policy read_guide_tests on guide_tests for select to authenticated
  using (member_id = (me()).id or ((me()).role in ('pm', 'lead') and member_id in (select id from members where org_id = (me()).org_id)));
grant select on guide_steps, guide_tests to authenticated;

-- The first time counts: doing a module again changes nothing.
create function guide_step(p_guide text, p_module text, p_misses int) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  insert into guide_steps (member_id, guide, module, misses)
    values (m.id, p_guide, p_module, least(greatest(coalesce(p_misses, 0), 0), 9)) on conflict do nothing;
end $$;

create function submit_test(p_guide text, p_url text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  if coalesce(trim(p_url), '') !~ '^https?://' then raise exception 'The link must start with https://'; end if;
  if exists (select 1 from guide_tests where member_id = m.id and guide = p_guide and status = 'sent') then
    raise exception 'Your work is already waiting for review';
  end if;
  insert into guide_tests (member_id, guide, url, note) values (m.id, p_guide, trim(p_url), nullif(trim(p_note), ''));
  perform notify((select array_agg(id) from members where org_id = m.org_id and role = 'pm'), null,
    m.name || ' sent their first piece of work. Review it under Learn your role', m.id);
end $$;

create function review_test(p_test uuid, p_ok boolean, p_feedback text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); t guide_tests;
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can review this'; end if;
  select g.* into t from guide_tests g join members x on x.id = g.member_id where g.id = p_test and x.org_id = m.org_id and g.status = 'sent' for update of g;
  if t.id is null then raise exception 'This is already reviewed'; end if;
  if not coalesce(p_ok, false) and coalesce(trim(p_feedback), '') = '' then raise exception 'Write what to fix'; end if;
  update guide_tests set status = case when p_ok then 'passed' else 'again' end, feedback = nullif(trim(p_feedback), ''),
    reviewed_by = m.id, reviewed_at = now() where id = t.id;
  perform notify(array[t.member_id], null, case when p_ok then 'Your first piece of work passed' else 'Your first piece of work needs a fix: ' || trim(p_feedback) end, m.id);
end $$;

revoke execute on function guide_step(text, text, int), submit_test(text, text, text), review_test(uuid, boolean, text) from public, anon;
grant execute on function guide_step(text, text, int), submit_test(text, text, text), review_test(uuid, boolean, text) to authenticated;
