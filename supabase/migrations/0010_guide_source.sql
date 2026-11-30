-- 0010: who finished the role guide, and the long video a repurposed Short is cut from.

alter table members add column guide_done_at timestamptz;

-- Called when a person finishes the guide of their own role. Keeps the first date.
create function guide_done() returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  update members set guide_done_at = coalesce(guide_done_at, now()) where id = m.id;
end $$;

alter table videos add column source_url text;

-- Same people who may start a video may say what it is cut from. An empty link clears it.
create function set_source(p_video uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); v videos; u text := nullif(trim(p_url), '');
begin
  v := load_video(p_video, m);
  if m.role not in ('pm', 'writer') then raise exception 'Only the PM or a writer can change this'; end if;
  if u is not null and u !~ '^https?://' then raise exception 'The link must start with https://'; end if;
  update videos set source_url = u where id = v.id;
end $$;

grant execute on function guide_done(), set_source(uuid, text) to authenticated;
