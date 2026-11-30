-- TSB Studio: SOP link per step, thumbnail link, idea bank, phone notifications, daily job (decision D-15, 2026-11-30).

-- ---------- steps: a "how to do this step" link, and the day count editable by the project manager ----------
alter table stages add column if not exists sop_url text;

create function set_stage(p_stage uuid, p_sop text, p_days int) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can change steps'; end if;
  if p_days is null or p_days < 0 or p_days > 60 then raise exception 'Days before publishing must be between 0 and 60'; end if;
  update stages s set sop_url = nullif(trim(p_sop), ''), days_before = p_days
    from channels c where s.id = p_stage and c.id = s.channel_id and c.org_id = m.org_id;
  if not found then raise exception 'Step not found'; end if;
end $$;

-- ---------- thumbnail: an optional link, filled by the designer or the project manager; never a gate ----------
alter table videos add column if not exists thumbnail_url text;

create or replace function update_video(p_video uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; s stages; k text;
begin
  v := load_video(p_video, m);
  select * into s from stages where id = v.stage_id;
  for k in select jsonb_object_keys(p) loop
    if k in ('script_url', 'footage_url', 'review_url', 'live_url', 'edit_minutes') then
      if not (m.role = 'pm' or m.id = any (stage_people(v, s))) then raise exception 'Only the stage owner or the PM can change this'; end if;
    elsif k = 'thumbnail_url' then -- "is not distinct from": designer_id can be empty, and a null comparison would let anyone through
      if not (m.role = 'pm' or m.id is not distinct from v.designer_id) then raise exception 'Only the designer or the PM can change this'; end if;
    elsif k in ('title', 'writer_id', 'presenter_id', 'editor_id', 'designer_id', 'heavy') then
      if m.role <> 'pm' then raise exception 'Only the PM can change this'; end if;
    else
      raise exception 'Field % cannot be changed here', k;
    end if;
  end loop;
  if exists (select 1 from unnest(array[p->>'writer_id', p->>'presenter_id', p->>'editor_id', p->>'designer_id']) x
             where x is not null and x::uuid not in (select id from members where org_id = m.org_id)) then
    raise exception 'Assigned person is not on this team';
  end if;
  update videos set
    title = coalesce(nullif(trim(p->>'title'), ''), title),
    script_url = case when p ? 'script_url' then nullif(trim(p->>'script_url'), '') else script_url end,
    footage_url = case when p ? 'footage_url' then nullif(trim(p->>'footage_url'), '') else footage_url end,
    review_url = case when p ? 'review_url' then nullif(trim(p->>'review_url'), '') else review_url end,
    thumbnail_url = case when p ? 'thumbnail_url' then nullif(trim(p->>'thumbnail_url'), '') else thumbnail_url end,
    live_url = case when p ? 'live_url' then nullif(trim(p->>'live_url'), '') else live_url end,
    edit_minutes = case when p ? 'edit_minutes' then (p->>'edit_minutes')::int else edit_minutes end,
    writer_id = case when p ? 'writer_id' then (p->>'writer_id')::uuid else writer_id end,
    presenter_id = case when p ? 'presenter_id' then (p->>'presenter_id')::uuid else presenter_id end,
    editor_id = case when p ? 'editor_id' then (p->>'editor_id')::uuid else editor_id end,
    designer_id = case when p ? 'designer_id' then (p->>'designer_id')::uuid else designer_id end,
    heavy = case when p ? 'heavy' then (p->>'heavy')::boolean else heavy end
  where id = v.id;
end $$;

-- ---------- idea bank ----------
create table ideas (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references channels on delete cascade,
  kind text not null check (kind in ('long', 'short')),
  title text not null,
  note text,
  created_by uuid references members on delete set null,
  created_at timestamptz not null default now()
);
alter table ideas enable row level security;
create policy read_ideas on ideas for select to authenticated
  using (channel_id in (select id from channels where org_id = (me()).org_id));

create function add_idea(p_channel uuid, p_kind text, p_title text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  if not exists (select 1 from channels where id = p_channel and org_id = m.org_id) then raise exception 'Channel not found'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'An idea needs a title'; end if;
  insert into ideas (channel_id, kind, title, note, created_by) values (p_channel, p_kind, trim(p_title), nullif(trim(p_note), ''), m.id);
end $$;

create function load_idea(p_idea uuid, m members) returns ideas
language plpgsql security definer set search_path = public as $$
declare i ideas;
begin
  select ii.* into i from ideas ii join channels c on c.id = ii.channel_id where ii.id = p_idea and c.org_id = m.org_id;
  if i.id is null then raise exception 'Idea not found'; end if;
  return i;
end $$;

create function delete_idea(p_idea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); i ideas;
begin
  i := load_idea(p_idea, m);
  if not (m.role in ('pm', 'writer') or m.id = i.created_by) then raise exception 'Only the PM, a writer or the person who added it can remove an idea'; end if;
  delete from ideas where id = i.id;
end $$;

-- Turns an idea into a video on a date. create_video() applies its own rule on who may add a video.
create function plan_idea(p_idea uuid, p_date date) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := me(); i ideas; vid uuid;
begin
  i := load_idea(p_idea, m);
  vid := create_video(i.channel_id, i.kind, i.title, p_date, case when m.role = 'writer' then m.id end, null, null, null, false);
  delete from ideas where id = i.id;
  return vid;
end $$;

-- ---------- phone notifications: one row per browser or phone that asked for them ----------
create table push_subs (
  endpoint text primary key,
  member_id uuid not null references members on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table push_subs enable row level security;
-- Team mates' rows are readable so that the person handing over can notify the next one. They are useless without the server's private key.
create policy read_push_subs on push_subs for select to authenticated
  using (member_id in (select id from members where org_id = (me()).org_id));

create function save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  if p_endpoint !~ '^https://' then raise exception 'Bad notification address'; end if;
  insert into push_subs (endpoint, member_id, p256dh, auth) values (p_endpoint, m.id, p_p256dh, p_auth)
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

-- A dead address (phone uninstalled the app) is removed by whoever finds it dead.
create function drop_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint and member_id in (select id from members where org_id = (me()).org_id)
$$;

-- ---------- daily job: runs with no signed-in person, so it proves itself with a key; only the key's hash is stored ----------
create table cron_keys (hash text primary key);
alter table cron_keys enable row level security; -- no policy: nobody reads it from the browser

create function cron_data(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then
    raise exception 'Not allowed';
  end if;
  return jsonb_build_object(
    'channels', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from channels c),
    'stages', (select coalesce(jsonb_agg(to_jsonb(s) order by s.pos), '[]') from stages s),
    'members', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from members m),
    'videos', (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from videos v),
    'subs', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from push_subs p),
    'events', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from events e where e.at > now() - interval '8 days'),
    'rejections', (select coalesce(jsonb_agg(jsonb_build_object('video_id', r.video_id, 'created_at', r.created_at)), '[]')
                   from rejections r where r.created_at > now() - interval '8 days'));
end $$;

revoke execute on function set_stage(uuid, text, int), add_idea(uuid, text, text, text), load_idea(uuid, members), delete_idea(uuid),
  plan_idea(uuid, date), save_push(text, text, text), drop_push(text), cron_data(text) from public, anon;
grant execute on function set_stage(uuid, text, int), add_idea(uuid, text, text, text), delete_idea(uuid),
  plan_idea(uuid, date), save_push(text, text, text), drop_push(text) to authenticated;
grant execute on function cron_data(text) to anon, authenticated;
