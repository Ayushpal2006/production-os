-- TSB Studio: an idea can carry one of the 23 content angles (lib/angles.ts). Optional. The funnel stage is worked out from the angle in the app.
alter table ideas add column angle text check (char_length(angle) <= 40);

-- Same function with the angle. The old four-argument call still works, so the live app keeps saving until the new code is out.
drop function add_idea(uuid, text, text, text);
create function add_idea(p_channel uuid, p_kind text, p_title text, p_note text, p_angle text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  if not exists (select 1 from channels where id = p_channel and org_id = m.org_id) then raise exception 'Channel not found'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'An idea needs a title'; end if;
  insert into ideas (channel_id, kind, title, note, angle, created_by)
    values (p_channel, p_kind, trim(p_title), nullif(trim(p_note), ''), nullif(trim(p_angle), ''), m.id);
end $$;
revoke execute on function add_idea(uuid, text, text, text, text) from public, anon;
grant execute on function add_idea(uuid, text, text, text, text) to authenticated;
