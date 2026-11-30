-- Production OS: the published video's link, and no empty "Idea" step (decision D-10, 2026-11-30).
-- A long video now starts at Script. The final review asks for the YouTube link, so "Published" is backed by a real link.
alter table videos add column if not exists live_url text;

create or replace function update_video(p_video uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; s stages; k text;
begin
  v := load_video(p_video, m);
  select * into s from stages where id = v.stage_id;
  for k in select jsonb_object_keys(p) loop
    if k in ('script_url', 'footage_url', 'review_url', 'live_url', 'edit_minutes') then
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
    live_url = case when p ? 'live_url' then nullif(trim(p->>'live_url'), '') else live_url end,
    edit_minutes = case when p ? 'edit_minutes' then (p->>'edit_minutes')::int else edit_minutes end,
    writer_id = case when p ? 'writer_id' then (p->>'writer_id')::uuid else writer_id end,
    presenter_id = case when p ? 'presenter_id' then (p->>'presenter_id')::uuid else presenter_id end,
    editor_id = case when p ? 'editor_id' then (p->>'editor_id')::uuid else editor_id end,
    designer_id = case when p ? 'designer_id' then (p->>'designer_id')::uuid else designer_id end,
    heavy = case when p ? 'heavy' then (p->>'heavy')::boolean else heavy end
  where id = v.id;
end $$;

create or replace function seed_stages(p_channel uuid) returns void
language sql security definer set search_path = public as $$
  insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist) values
  (p_channel, 'long', 1, 'Script', 'writer', false, 'script_url', '{}'),
  (p_channel, 'long', 2, 'Script OK', 'pm', true, null, array[
    'Hook and title are strong',
    'Facts and prices have a source']),
  (p_channel, 'long', 3, 'Shoot', 'presenter', false, 'footage_url', '{}'),
  (p_channel, 'long', 4, 'Edit', 'editor', false, 'review_url', '{}'),
  (p_channel, 'long', 5, 'Final review', 'pm', true, 'live_url', array[
    'Watched the full video',
    'Title and thumbnail ready',
    'No clips, music or images without rights']),
  (p_channel, 'long', 6, 'Published', 'pm', false, null, '{}'),
  (p_channel, 'short', 1, 'Script', 'writer', false, 'script_url', '{}'),
  (p_channel, 'short', 2, 'Edit', 'editor', false, 'review_url', '{}'),
  (p_channel, 'short', 3, 'Review', 'pm', true, 'live_url', array[
    'Watched the full Short',
    'No clips or music without rights']),
  (p_channel, 'short', 4, 'Published', 'pm', false, null, '{}')
$$;
revoke execute on function seed_stages(uuid) from public, anon, authenticated;

do $$
declare c uuid;
begin
  for c in select id from channels where id not in (select channel_id from videos) loop
    delete from stages where channel_id = c;
    perform seed_stages(c);
  end loop;
end $$;
