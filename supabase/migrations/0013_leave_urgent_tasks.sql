-- TSB Studio: leave dates, urgent videos, and small tasks that are not a video (decision D-21, 2026-12-02).

-- ---------- leave: both dates set, or both empty. It ends on its own after leave_to. ----------
alter table members add column if not exists leave_from date;
alter table members add column if not exists leave_to date;

-- A person sets their own leave; the project manager sets anyone's. Two empty dates clear it.
create function set_leave(p_member uuid, p_from date, p_to date) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); who members;
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  if p_member is distinct from m.id and m.role <> 'pm' then raise exception 'Only the PM can set leave for someone else'; end if;
  if (p_from is null) <> (p_to is null) then raise exception 'Give both dates: the first and the last day of leave'; end if;
  if p_to < p_from then raise exception 'The last day of leave cannot be before the first day'; end if;
  update members set leave_from = p_from, leave_to = p_to where id = p_member and org_id = m.org_id returning * into who;
  if who.id is null then raise exception 'Person not found'; end if;
  if p_from is not null then
    perform notify((select array_agg(id) from members where org_id = m.org_id and role = 'pm'), null,
      who.name || ' is on leave from ' || to_char(p_from, 'DD Mon') || ' to ' || to_char(p_to, 'DD Mon') || '. Give their videos to someone else.', m.id);
  end if;
end $$;

-- ---------- urgent: a flag on the video, set by the project manager or a co-founder ----------
alter table videos add column if not exists urgent boolean not null default false;

create function set_urgent(p_video uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; s stages;
begin
  v := load_video(p_video, m);
  if m.role not in ('pm', 'lead') then raise exception 'Only the PM or a co-founder can mark a video urgent'; end if;
  if v.urgent = coalesce(p_on, false) then return; end if;
  update videos set urgent = coalesce(p_on, false) where id = v.id;
  if p_on then
    select * into s from stages where id = v.stage_id;
    perform notify(stage_people(v, s), v.id, 'URGENT: ' || v.code || ' ' || v.title, m.id);
  end if;
end $$;

-- ---------- tasks: one line of work for one person, not tied to a video ----------
create table tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs on delete cascade,
  member_id uuid not null references members on delete cascade,
  created_by uuid references members on delete set null,
  title text not null,
  due date,
  urgent boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on tasks (member_id) where done_at is null;
alter table tasks enable row level security;
-- The person it is for, the person who gave it, the PM and the co-founders.
create policy read_tasks on tasks for select to authenticated
  using (org_id = (me()).org_id and ((me()).role in ('pm', 'lead') or member_id = (me()).id or created_by = (me()).id));
grant select on tasks to authenticated;

-- The PM and co-founders give a task to anyone; everyone else can note one for themselves.
create function add_task(p_member uuid, p_title text, p_due date, p_urgent boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := me(); t uuid;
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  if p_member is distinct from m.id and m.role not in ('pm', 'lead') then raise exception 'Only the PM or a co-founder can give a task to someone else'; end if;
  if not exists (select 1 from members where id = p_member and org_id = m.org_id) then raise exception 'Person not found'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Write what the task is'; end if;
  insert into tasks (org_id, member_id, created_by, title, due, urgent)
    values (m.org_id, p_member, m.id, trim(p_title), p_due, coalesce(p_urgent, false)) returning id into t;
  perform notify(array[p_member], null,
    case when p_urgent then 'URGENT task: ' else 'New task: ' end || trim(p_title) || coalesce(' (by ' || to_char(p_due, 'DD Mon') || ')', ''), m.id);
  return t;
end $$;

-- Finished, or no longer needed: the person it is for, the person who gave it, or the PM.
create function done_task(p_task uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); t tasks;
begin
  select * into t from tasks where id = p_task and org_id = m.org_id and done_at is null;
  if t.id is null then raise exception 'Task not found'; end if;
  if not (m.role = 'pm' or m.id = t.member_id or m.id is not distinct from t.created_by) then
    raise exception 'Only the person it is for, the person who gave it or the PM can close a task';
  end if;
  update tasks set done_at = now() where id = t.id;
  perform notify(array[t.created_by], null, m.name || ' closed the task: ' || t.title, m.id);
end $$;

revoke execute on function set_leave(uuid, date, date), set_urgent(uuid, boolean), add_task(uuid, text, date, boolean), done_task(uuid) from public, anon;
grant execute on function set_leave(uuid, date, date), set_urgent(uuid, boolean), add_task(uuid, text, date, boolean), done_task(uuid) to authenticated;
