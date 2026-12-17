-- TSB Studio: the morning plan (D-44, 2026-12-17). Each morning a list of tasks is drafted from the repeating ones and shared out
-- evenly. A project manager or co-founder changes it, adds to it and approves it; only then does the team get the tasks.
create table routines (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, title text not null,
  member_id uuid references members on delete cascade, role member_role, -- one person, or shared among a role; neither means the whole team
  days int[] not null default '{1,2,3,4,5,6}' check (cardinality(days) > 0 and days <@ '{1,2,3,4,5,6,7}'), -- 1 is Monday
  created_at timestamptz not null default now(), check (member_id is null or role is null));
create table plan_items (
  id uuid primary key default gen_random_uuid(), org_id uuid not null references orgs on delete cascade, day date not null, title text not null,
  member_id uuid references members on delete cascade, urgent boolean not null default false, routine_id uuid references routines on delete set null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'dropped')), created_at timestamptz not null default now());
create unique index one_item_per_routine on plan_items (routine_id, day) where routine_id is not null;
create index on plan_items (org_id, day);
alter table routines enable row level security;
alter table plan_items enable row level security;
create policy read_routines on routines for select to authenticated using (org_id = (me()).org_id and (me()).role in ('pm', 'lead'));
create policy read_plan_items on plan_items for select to authenticated using (org_id = (me()).org_id and (me()).role in ('pm', 'lead'));
grant select on routines, plan_items to authenticated;

create function plan_admin(p_day date) returns members
language plpgsql stable security definer set search_path = public as $$
declare m members := me(); now_day date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can plan the day'; end if;
  if p_day is null or p_day < now_day or p_day > now_day + 7 then raise exception 'Pick a day from today to a week ahead'; end if;
  return m;
end $$;

-- Who takes the next task: the person with the fewest open ones for that day, then the fewest given this week. People on leave are passed over.
-- An editor's task can go to a senior editor. The whole team means everyone who makes videos, not managers or HR.
create function free_hand(p_org uuid, p_role member_role, p_day date) returns uuid
language sql stable security definer set search_path = public as $$
  select m.id from members m
  where m.org_id = p_org and not coalesce(p_day between m.leave_from and m.leave_to, false)
    and case when p_role is null then m.role::text not in ('pm', 'lead', 'hr') else m.role = p_role or (p_role::text = 'editor' and m.role::text = 'senior_editor') end
  order by (select count(*) from tasks t where t.member_id = m.id and t.done_at is null and coalesce(t.due, p_day) <= p_day)
         + (select count(*) from plan_items i where i.member_id = m.id and i.day = p_day and i.status = 'draft'),
    (select count(*) from tasks t where t.member_id = m.id and t.created_at > now() - interval '7 days'), m.name, m.id
  limit 1 $$;

create function draft_plan(p_org uuid, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare r routines;
begin
  for r in select * from routines where org_id = p_org and extract(isodow from p_day)::int = any(days) order by member_id nulls last, created_at, id loop
    continue when exists (select 1 from plan_items where routine_id = r.id and day = p_day);
    -- A named person on leave leaves the task without a name, so the manager chooses.
    insert into plan_items (org_id, day, title, routine_id, member_id) values (p_org, p_day, r.title, r.id,
      case when r.member_id is null then free_hand(p_org, r.role, p_day)
        else (select id from members where id = r.member_id and not coalesce(p_day between leave_from and leave_to, false)) end)
    on conflict do nothing;
  end loop;
end $$;

create function open_plan(p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare m members := plan_admin(p_day);
begin
  perform draft_plan(m.org_id, p_day);
end $$;

-- The 9:00 job. Says for each team how many tasks wait for approval and whether today's plan was already sent.
create function cron_plan(p_key text, p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then raise exception 'Not allowed'; end if;
  perform draft_plan(id, p_day) from orgs;
  return (select coalesce(jsonb_object_agg(o.id, jsonb_build_object(
    'draft', (select count(*) from plan_items where org_id = o.id and day = p_day and status = 'draft'),
    'sent', (select count(*) from plan_items where org_id = o.id and day = p_day and status = 'sent'))), '{}') from orgs o);
end $$;

-- Several tasks at once, for one person or shared out evenly.
create function add_plan(p_day date, p_titles text[], p_member uuid, p_role member_role) returns int
language plpgsql security definer set search_path = public as $$
declare m members := plan_admin(p_day); t text; n int := 0; who uuid;
begin
  if p_member is not null and not exists (select 1 from members where id = p_member and org_id = m.org_id) then raise exception 'Person not found'; end if;
  if cardinality(p_titles) > 50 then raise exception 'Add at most 50 tasks at a time'; end if;
  foreach t in array coalesce(p_titles, '{}') loop
    continue when coalesce(trim(t), '') = '';
    who := coalesce(p_member, free_hand(m.org_id, p_role, p_day));
    insert into plan_items (org_id, day, title, member_id) values (m.org_id, p_day, trim(t), who);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Write at least one task'; end if;
  return n;
end $$;

create function set_plan_item(p_id uuid, p_title text, p_member uuid, p_urgent boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); i plan_items;
begin
  select * into i from plan_items where id = p_id and org_id = m.org_id and status = 'draft';
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can plan the day'; end if;
  if i.id is null then raise exception 'This task is already sent or removed'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Write what the task is'; end if;
  if p_member is not null and not exists (select 1 from members where id = p_member and org_id = m.org_id) then raise exception 'Person not found'; end if;
  update plan_items set title = trim(p_title), member_id = p_member, urgent = coalesce(p_urgent, false) where id = i.id;
end $$;

-- Kept as dropped, so a repeating task is not drafted again the same day.
create function drop_plan_item(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can plan the day'; end if;
  update plan_items set status = 'dropped' where id = p_id and org_id = m.org_id and status = 'draft';
end $$;

-- Approve: the drafts become tasks due that day. Returns who got what, for the phone notifications.
create function send_plan(p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members := plan_admin(p_day); got jsonb; g record; missing text;
begin
  perform 1 from plan_items where org_id = m.org_id and day = p_day and status = 'draft' for update; -- two managers pressing at once send it once
  select string_agg(title, ', ') into missing from plan_items where org_id = m.org_id and day = p_day and status = 'draft' and member_id is null;
  if missing is not null then raise exception 'Choose a person for: %', missing; end if;
  with s as (update plan_items set status = 'sent' where org_id = m.org_id and day = p_day and status = 'draft' returning member_id, title, urgent),
    t as (insert into tasks (org_id, member_id, created_by, title, due, urgent) select m.org_id, member_id, m.id, title, p_day, urgent from s returning member_id, title, urgent)
  select coalesce(jsonb_agg(x), '[]') into got from (select member_id, jsonb_agg(title order by urgent desc, title) titles, bool_or(urgent) urgent from t group by member_id) x;
  if got = '[]' then raise exception 'There is nothing to send'; end if;
  for g in select (x->>'member_id')::uuid id, jsonb_array_length(x->'titles') n, x->'titles'->>0 first from jsonb_array_elements(got) x loop
    perform notify(array[g.id], null, case when g.n = 1 then 'New task: ' || g.first else g.n || ' new tasks for ' || to_char(p_day, 'DD Mon') || ', first: ' || g.first end, m.id);
  end loop;
  return got;
end $$;

create function save_routine(p_id uuid, p_title text, p_member uuid, p_role member_role, p_days int[]) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can plan the day'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Write what the task is'; end if;
  if coalesce(cardinality(p_days), 0) = 0 then raise exception 'Pick at least one day'; end if;
  if p_member is not null and not exists (select 1 from members where id = p_member and org_id = m.org_id) then raise exception 'Person not found'; end if;
  if p_id is null then insert into routines (org_id, title, member_id, role, days) values (m.org_id, trim(p_title), p_member, p_role, p_days);
  else
    update routines set title = trim(p_title), member_id = p_member, role = p_role, days = p_days where id = p_id and org_id = m.org_id;
    if not found then raise exception 'Repeating task not found'; end if;
  end if;
end $$;

-- Its drafts go too; tasks already sent stay.
create function delete_routine(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can plan the day'; end if;
  delete from plan_items where routine_id = p_id and org_id = m.org_id and status <> 'sent';
  delete from routines where id = p_id and org_id = m.org_id;
end $$;

revoke execute on function plan_admin(date), free_hand(uuid, member_role, date), draft_plan(uuid, date), open_plan(date), cron_plan(text, date), add_plan(date, text[], uuid, member_role),
  set_plan_item(uuid, text, uuid, boolean), drop_plan_item(uuid), send_plan(date), save_routine(uuid, text, uuid, member_role, int[]), delete_routine(uuid) from public, anon, authenticated;
grant execute on function open_plan(date), add_plan(date, text[], uuid, member_role), set_plan_item(uuid, text, uuid, boolean), drop_plan_item(uuid), send_plan(date),
  save_routine(uuid, text, uuid, member_role, int[]), delete_routine(uuid) to authenticated;
grant execute on function cron_plan(text, date) to anon, authenticated;
