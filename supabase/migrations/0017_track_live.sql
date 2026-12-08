-- TSB Studio: take in a video that is already live (decision D-32, 2026-12-08).
-- The Calendar shows uploads that were made outside the tool. A super admin can add one with one tap:
-- it lands on the last step with its live link, so it counts as published. It passed no gate here, and its history says so.
create function track_live(p_channel uuid, p_kind text, p_title text, p_day date, p_url text) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := me(); s uuid; n int; vid uuid;
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can add a live video'; end if;
  if not exists (select 1 from channels where id = p_channel and org_id = m.org_id) then raise exception 'Channel not found'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'A title is needed'; end if;
  if coalesce(p_url, '') !~ '^https://' then raise exception 'The live link must start with https://'; end if;
  if exists (select 1 from videos where channel_id = p_channel and live_url = p_url) then raise exception 'This video is already in TSB Studio'; end if;
  select id into s from stages where channel_id = p_channel and kind = p_kind order by pos desc limit 1;
  if s is null then raise exception 'Unknown video type'; end if;
  perform pg_advisory_xact_lock(hashtext(p_channel::text)); -- keeps codes unique when two people add at once
  select coalesce(max(substr(code, 3)::int), 0) + 1 into n from videos where channel_id = p_channel and kind = p_kind;
  insert into videos (channel_id, kind, code, title, stage_id, planned_publish, live_url)
    values (p_channel, p_kind, upper(left(p_kind, 1)) || '-' || lpad(n::text, 4, '0'), trim(p_title), s, p_day, p_url)
    returning id into vid;
  insert into events (video_id, actor_id, kind, to_stage, note) values (vid, m.id, 'create', s, 'Added from the Calendar when it was already live');
  return vid;
end $$;

revoke execute on function track_live(uuid, text, text, date, text) from public, anon;
grant execute on function track_live(uuid, text, text, date, text) to authenticated;
