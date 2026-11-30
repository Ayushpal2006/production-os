-- TSB Studio: Google Calendar invites for each task (decision D-14, 2026-11-30).
-- The studio's own Google account creates an event on the step's due date and invites whoever holds the step.
-- calendar_sync is each person's switch; calendar_event_id remembers the event so it can be replaced when the video moves.
alter table videos add column if not exists calendar_event_id text;
alter table members add column if not exists calendar_sync boolean not null default true;

create function set_calendar_sync(p_on boolean) returns void
language sql security definer set search_path = public as $$
  update members set calendar_sync = coalesce(p_on, false) where id = (me()).id
$$;

create function set_calendar_event(p_video uuid, p_event text) returns void
language plpgsql security definer set search_path = public as $$
declare v videos;
begin
  v := load_video(p_video, me());
  update videos set calendar_event_id = p_event where id = v.id;
end $$;

revoke execute on function set_calendar_sync(boolean), set_calendar_event(uuid, text) from public, anon;
grant execute on function set_calendar_sync(boolean), set_calendar_event(uuid, text) to authenticated;
