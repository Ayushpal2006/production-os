-- TSB Studio: the next video code follows the highest code in use, not the number of videos.
-- Counting videos gave a code that was already taken after a video in the middle was deleted, and adding a video then failed.
create or replace function create_video(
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
  select coalesce(max(substr(code, 3)::int), 0) + 1 into n from videos where channel_id = p_channel and kind = p_kind;
  insert into videos (channel_id, kind, code, title, stage_id, planned_publish, writer_id, presenter_id, editor_id, designer_id, heavy)
    values (p_channel, p_kind, upper(left(p_kind, 1)) || '-' || lpad(n::text, 4, '0'), trim(p_title), s, p_planned,
            p_writer, p_presenter, p_editor, p_designer, coalesce(p_heavy, false))
    returning id into vid;
  insert into events (video_id, actor_id, kind, to_stage) values (vid, m.id, 'create', s);
  return vid;
end $$;
