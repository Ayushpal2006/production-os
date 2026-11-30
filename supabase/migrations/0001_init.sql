-- Production OS: schema, gates and row security.
-- Every write goes through the functions below, so a gate cannot be skipped from the browser.

create type member_role as enum ('pm', 'writer', 'presenter', 'editor', 'designer', 'lead');
create type error_class as enum
  ('execution', 'unclear_instruction', 'missing_information', 'broken_sop', 'technical_failure', 'coordination');

create table orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table channels (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs on delete cascade,
  name text not null
);

create table members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs on delete cascade,
  user_id uuid references auth.users on delete set null,
  email text not null,
  name text not null,
  role member_role not null,
  unique (org_id, email)
);

create table stages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references channels on delete cascade,
  kind text not null check (kind in ('long', 'short')),
  pos int not null,
  name text not null,
  owner_role member_role not null,
  is_check boolean not null default false,
  checklist text[] not null default '{}',
  requires text, -- videos column that must be filled before the video leaves this stage
  unique (channel_id, kind, pos)
);

create table videos (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references channels on delete cascade,
  kind text not null check (kind in ('long', 'short')),
  code text not null,
  title text not null,
  stage_id uuid not null references stages,
  stage_entered_at timestamptz not null default now(),
  writer_id uuid references members,
  presenter_id uuid references members,
  editor_id uuid references members,
  designer_id uuid references members,
  heavy boolean not null default false,
  planned_publish date,
  date_moves int not null default 0,
  script_url text,
  footage_url text,
  review_url text,
  edit_minutes int check (edit_minutes > 0),
  created_at timestamptz not null default now(),
  unique (channel_id, code)
);

-- One row per stage change: this is the audit log and the source of time-in-stage.
create table events (
  id bigint generated always as identity primary key,
  video_id uuid not null references videos on delete cascade,
  actor_id uuid references members,
  kind text not null check (kind in ('create', 'advance', 'reject', 'date_move')),
  from_stage uuid references stages,
  to_stage uuid references stages,
  note text,
  at timestamptz not null default now()
);

create table rejections (
  id bigint generated always as identity primary key,
  video_id uuid not null references videos on delete cascade,
  found_stage uuid not null references stages,
  origin_stage uuid not null references stages,
  return_stage uuid not null references stages,
  person_id uuid references members, -- null for process faults (broken SOP, technical failure)
  class error_class not null,
  issue text not null,
  ref text,
  expected_fix text not null,
  deadline date not null,
  created_by uuid not null references members,
  created_at timestamptz not null default now(),
  fixed_at timestamptz
);

create table notifications (
  id bigint generated always as identity primary key,
  member_id uuid not null references members on delete cascade,
  video_id uuid references videos on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index on videos (channel_id, stage_id);
create index on events (video_id);
create index on rejections (video_id);
create index on notifications (member_id) where read_at is null;

-- ---------- helpers ----------

-- shortcut: one organisation per user, upgrade when a person must belong to two organisations
create function me() returns members
language sql stable security definer set search_path = public as $$
  select * from members where user_id = auth.uid() limit 1
$$;

-- Who is accountable for a video at a given stage.
create function stage_people(v videos, s stages) returns uuid[]
language sql stable security definer set search_path = public as $$
  select array_remove(case s.owner_role
    when 'writer' then array[v.writer_id]
    when 'presenter' then array[v.presenter_id]
    when 'editor' then array[v.editor_id]
    when 'designer' then array[v.designer_id]
    else (select array_agg(m.id) from members m
          join channels c on c.org_id = m.org_id
          where c.id = v.channel_id and m.role = s.owner_role)
  end, null)
$$;

create function notify(p_members uuid[], p_video uuid, p_body text, p_except uuid) returns void
language sql security definer set search_path = public as $$
  insert into notifications (member_id, video_id, body)
  select distinct x, p_video, p_body from unnest(p_members) x where x is not null and x is distinct from p_except
$$;

-- Loads a video the caller's organisation owns, locked for update.
create function load_video(p_video uuid, m members) returns videos
language plpgsql security definer set search_path = public as $$
declare v videos;
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  select vv.* into v from videos vv join channels c on c.id = vv.channel_id
    where vv.id = p_video and c.org_id = m.org_id for update of vv;
  if v.id is null then raise exception 'Video not found'; end if;
  return v;
end $$;

-- ---------- onboarding ----------

create function seed_stages(p_channel uuid) returns void
language sql security definer set search_path = public as $$
  insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist) values
  (p_channel, 'long', 1, 'Idea', 'writer', false, null, array[
    'Working title written',
    'Thumbnail idea in one line',
    'Hook written',
    '3 reference videos with their views noted']),
  (p_channel, 'long', 2, 'Idea approval', 'pm', true, null, array[
    'Title and thumbnail idea would earn a click',
    'Fits a content pillar']),
  (p_channel, 'long', 3, 'Script', 'writer', false, 'script_url', array[
    'Hook lands in the first 15 seconds',
    'Follows Hook / Proof / Process / CTA',
    'Source link beside every fact, price and tool claim',
    'Written in the presenter''s own voice',
    'Course mention placed mid-video',
    '2-3 clip moments marked for Shorts',
    'Editor notes included']),
  (p_channel, 'long', 4, 'Script check', 'pm', true, null, array[
    'Hook and title are strong',
    'Every claim has a source and I opened at least two',
    'Nothing promotes a paused offer']),
  (p_channel, 'long', 5, 'Shoot', 'presenter', false, 'footage_url', array[
    'Every script section recorded',
    'Audio checked on headphones',
    'Files complete and named with the video code',
    'Retake notes written for the editor']),
  (p_channel, 'long', 6, 'Footage check', 'editor', true, null, array[
    'All files open and none are missing',
    'Audio is usable throughout']),
  (p_channel, 'long', 7, 'Edit', 'editor', false, 'edit_minutes', array[
    'Audio clean and level throughout',
    'No wrong cuts or jump errors',
    'On-screen text spell-checked and English only',
    'B-roll and graphics match the script notes',
    'Export settings correct',
    'Watched once start to finish',
    'Review link added']),
  (p_channel, 'long', 8, 'Edit check', 'pm', true, 'review_url', array[
    'Watched the full cut',
    'No open issue left']),
  (p_channel, 'long', 9, 'Publish gate', 'pm', true, 'planned_publish', array[
    'Title final, options ready for A/B test',
    'Thumbnail options loaded',
    'Policy check: no clips, music or footage without rights',
    'Description, links and pinned comment tested',
    'End screen and cards set',
    'Schedule date and time match the calendar']),
  (p_channel, 'long', 10, 'Scheduled', 'pm', false, null, array['Video is live on the channel']),
  (p_channel, 'long', 11, 'Live', 'pm', false, null, '{}'),
  (p_channel, 'short', 1, 'Script', 'writer', false, 'script_url', array[
    'Hook in the first 2 seconds',
    'One idea only',
    'Facts sourced']),
  (p_channel, 'short', 2, 'Script check', 'pm', true, null, array['Hook is strong', 'Claim is sourced']),
  (p_channel, 'short', 3, 'Shoot and edit', 'presenter', false, 'review_url', array[
    'Audio clean',
    'On-screen text spell-checked and English only',
    'Watched once start to finish']),
  (p_channel, 'short', 4, 'Final check', 'pm', true, 'planned_publish', array[
    'Watched the full Short',
    'Title and description final',
    'Policy check: no clips or music without rights']),
  (p_channel, 'short', 5, 'Scheduled', 'pm', false, null, array['Short is live on the channel']),
  (p_channel, 'short', 6, 'Live', 'pm', false, null, '{}')
$$;

-- First sign-in: join a team that already listed this email, or create a new organisation.
create function join_or_create(p_org text, p_channel text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid; c uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (me()).id is not null then return; end if;
  update members set user_id = auth.uid()
    where id = (select id from members where lower(email) = lower(auth.email()) and user_id is null limit 1);
  if found then return; end if;
  if coalesce(trim(p_org), '') = '' or coalesce(trim(p_channel), '') = '' or coalesce(trim(p_name), '') = '' then
    raise exception 'Your email is not on any team yet. Ask your manager to add you, or fill all three fields to create a new team';
  end if;
  insert into orgs (name) values (trim(p_org)) returning id into o;
  insert into channels (org_id, name) values (o, trim(p_channel)) returning id into c;
  insert into members (org_id, user_id, email, name, role) values (o, auth.uid(), lower(auth.email()), trim(p_name), 'pm');
  perform seed_stages(c);
end $$;

create function add_member(p_email text, p_name text, p_role member_role) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can add people'; end if;
  if position('@' in coalesce(p_email, '')) = 0 or coalesce(trim(p_name), '') = '' then
    raise exception 'Name and a valid email are needed';
  end if;
  insert into members (org_id, email, name, role) values (m.org_id, lower(trim(p_email)), trim(p_name), p_role);
end $$;

-- ---------- video actions ----------

create function create_video(
  p_channel uuid, p_kind text, p_title text, p_planned date,
  p_writer uuid, p_presenter uuid, p_editor uuid, p_designer uuid, p_heavy boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := me(); s uuid; n int; vid uuid;
begin
  if m.role is null or m.role not in ('pm', 'writer') then raise exception 'Only the PM or the writer can add a video'; end if;
  if not exists (select 1 from channels where id = p_channel and org_id = m.org_id) then raise exception 'Channel not found'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'A working title is needed'; end if;
  if exists (select 1 from unnest(array[p_writer, p_presenter, p_editor, p_designer]) x
             where x is not null and x not in (select id from members where org_id = m.org_id)) then
    raise exception 'Assigned person is not on this team';
  end if;
  select id into s from stages where channel_id = p_channel and kind = p_kind and pos = 1;
  if s is null then raise exception 'Unknown video type'; end if;
  perform pg_advisory_xact_lock(hashtext(p_channel::text)); -- keeps codes unique when two people add at once
  select count(*) + 1 into n from videos where channel_id = p_channel and kind = p_kind;
  insert into videos (channel_id, kind, code, title, stage_id, planned_publish, writer_id, presenter_id, editor_id, designer_id, heavy)
    values (p_channel, p_kind, upper(left(p_kind, 1)) || '-' || lpad(n::text, 4, '0'), trim(p_title), s, p_planned,
            p_writer, p_presenter, p_editor, p_designer, coalesce(p_heavy, false))
    returning id into vid;
  insert into events (video_id, actor_id, kind, to_stage) values (vid, m.id, 'create', s);
  return vid;
end $$;

-- Links and edit minutes: the current stage owner or the PM. Title, people and edit level: PM only.
create function update_video(p_video uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; s stages; k text;
begin
  v := load_video(p_video, m);
  select * into s from stages where id = v.stage_id;
  for k in select jsonb_object_keys(p) loop
    if k in ('script_url', 'footage_url', 'review_url', 'edit_minutes') then
      if not (m.role = 'pm' or m.id = any (stage_people(v, s))) then raise exception 'Only the stage owner or the PM can change this'; end if;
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
    edit_minutes = case when p ? 'edit_minutes' then (p->>'edit_minutes')::int else edit_minutes end,
    writer_id = case when p ? 'writer_id' then (p->>'writer_id')::uuid else writer_id end,
    presenter_id = case when p ? 'presenter_id' then (p->>'presenter_id')::uuid else presenter_id end,
    editor_id = case when p ? 'editor_id' then (p->>'editor_id')::uuid else editor_id end,
    designer_id = case when p ? 'designer_id' then (p->>'designer_id')::uuid else designer_id end,
    heavy = case when p ? 'heavy' then (p->>'heavy')::boolean else heavy end
  where id = v.id;
end $$;

-- The gate: every checklist item ticked, required field filled, right person.
create function advance(p_video uuid, p_checks boolean[]) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; s stages; nxt stages; val text;
begin
  v := load_video(p_video, m);
  select * into s from stages where id = v.stage_id;
  -- The PM may act for an owner who is not at a screen; the event still records who clicked.
  if not (m.role = 'pm' or m.id = any (stage_people(v, s))) then
    raise exception 'Only the stage owner or the PM can move this video';
  end if;
  if coalesce(cardinality(p_checks), 0) <> cardinality(s.checklist)
     or exists (select 1 from unnest(p_checks) x where x is not true) then
    raise exception 'Tick every checklist item before handing over';
  end if;
  if s.requires is not null then
    execute format('select ($1).%I::text', s.requires) into val using v;
    if coalesce(val, '') = '' then raise exception 'Fill in "%" before handing over', replace(s.requires, '_', ' '); end if;
  end if;
  select * into nxt from stages where channel_id = v.channel_id and kind = v.kind and pos = s.pos + 1;
  if nxt.id is null then raise exception 'This video is already at the last stage'; end if;
  update videos set stage_id = nxt.id, stage_entered_at = now() where id = v.id returning * into v;
  insert into events (video_id, actor_id, kind, from_stage, to_stage) values (v.id, m.id, 'advance', s.id, nxt.id);
  update rejections set fixed_at = now() where video_id = v.id and return_stage = s.id and fixed_at is null;
  perform notify(stage_people(v, nxt), v.id, v.code || ' is with you: ' || nxt.name, m.id);
end $$;

-- A checker sends work back. The error is logged against the stage where it was made.
create function reject(
  p_video uuid, p_origin uuid, p_return uuid, p_class error_class,
  p_issue text, p_ref text, p_fix text, p_deadline date
) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; s stages; o stages; r stages; person uuid;
begin
  v := load_video(p_video, m);
  select * into s from stages where id = v.stage_id;
  if not s.is_check then raise exception 'Work can only be rejected at a check stage'; end if;
  if not (m.role = 'pm' or m.id = any (stage_people(v, s))) then
    raise exception 'Only the checker or the PM can reject this';
  end if;
  select * into o from stages where id = p_origin and channel_id = v.channel_id and kind = v.kind and pos < s.pos;
  select * into r from stages where id = p_return and channel_id = v.channel_id and kind = v.kind and pos < s.pos;
  if o.id is null or r.id is null then raise exception 'Origin and return stage must be earlier stages of this video'; end if;
  if coalesce(trim(p_issue), '') = '' or coalesce(trim(p_fix), '') = '' then
    raise exception 'Write the exact issue and the expected fix';
  end if;
  if p_deadline is null or p_deadline < current_date then raise exception 'Give a fix deadline, today or later'; end if;
  -- A broken SOP or a technical failure is a process fault, not a person's error.
  if p_class not in ('broken_sop', 'technical_failure') then
    person := (stage_people(v, o))[1];
  end if;
  insert into rejections (video_id, found_stage, origin_stage, return_stage, person_id, class, issue, ref, expected_fix, deadline, created_by)
    values (v.id, s.id, o.id, r.id, person, p_class, trim(p_issue), nullif(trim(p_ref), ''), trim(p_fix), p_deadline, m.id);
  update videos set stage_id = r.id, stage_entered_at = now() where id = v.id returning * into v;
  insert into events (video_id, actor_id, kind, from_stage, to_stage, note) values (v.id, m.id, 'reject', s.id, r.id, trim(p_issue));
  perform notify(stage_people(v, r) || array[person], v.id,
    v.code || ' sent back to ' || r.name || ': ' || trim(p_issue) || ' (fix by ' || to_char(p_deadline, 'DD Mon') || ')', m.id);
end $$;

create function move_date(p_video uuid, p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos;
begin
  v := load_video(p_video, m);
  if m.role <> 'pm' then raise exception 'Only the PM can change the publish date'; end if;
  if p_date is null or p_date is not distinct from v.planned_publish then return; end if;
  update videos set planned_publish = p_date,
    date_moves = date_moves + (v.planned_publish is not null)::int where id = v.id;
  insert into events (video_id, actor_id, kind, note)
    values (v.id, m.id, 'date_move', coalesce(v.planned_publish::text, 'none') || ' to ' || p_date::text);
end $$;

create function mark_read() returns void
language sql security definer set search_path = public as $$
  update notifications set read_at = now() where member_id = (me()).id and read_at is null
$$;

-- ---------- row security: read your own organisation, write only through the functions ----------

alter table orgs enable row level security;
alter table channels enable row level security;
alter table members enable row level security;
alter table stages enable row level security;
alter table videos enable row level security;
alter table events enable row level security;
alter table rejections enable row level security;
alter table notifications enable row level security;

create policy read_org on orgs for select to authenticated using (id = (me()).org_id);
create policy read_channels on channels for select to authenticated using (org_id = (me()).org_id);
create policy read_members on members for select to authenticated using (org_id = (me()).org_id);
create policy read_stages on stages for select to authenticated
  using (channel_id in (select id from channels where org_id = (me()).org_id));
create policy read_videos on videos for select to authenticated
  using (channel_id in (select id from channels where org_id = (me()).org_id));
create policy read_events on events for select to authenticated
  using (video_id in (select id from videos));
-- Error records: the person concerned, whoever raised it, the PM and the leads.
create policy read_rejections on rejections for select to authenticated
  using (video_id in (select id from videos)
         and ((me()).role in ('pm', 'lead') or person_id = (me()).id or created_by = (me()).id));
create policy read_notifications on notifications for select to authenticated using (member_id = (me()).id);

-- Helpers must not be callable from the browser: load_video trusts the member row it is given.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  me(), join_or_create(text, text, text), add_member(text, text, member_role),
  create_video(uuid, text, text, date, uuid, uuid, uuid, uuid, boolean),
  update_video(uuid, jsonb), advance(uuid, boolean[]),
  reject(uuid, uuid, uuid, error_class, text, text, text, date),
  move_date(uuid, date), mark_read()
  to authenticated;
