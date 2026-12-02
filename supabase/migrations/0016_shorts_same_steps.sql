-- TSB Studio: a Short goes through the same steps as a long video (decision D-25, 2026-12-02).
-- One flow to learn. A Short cut from a long video still passes Shoot: a super admin presses Done there.

create or replace function seed_stages(p_channel uuid) returns void
language sql security definer set search_path = public as $$
  insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist, days_before)
  select p_channel, k, s.* from unnest(array['long', 'short']) k, (values
    (1, 'Script', 'writer'::member_role, false, 'script_url', '{}'::text[], 0),
    (2, 'Script OK', 'pm', true, null, array[
      'Hook and title are strong',
      'Facts and prices have a source'], 0),
    (3, 'Shoot', 'presenter', false, 'footage_url', '{}', 0),
    (4, 'Edit', 'editor', false, 'review_url', '{}', 0),
    (5, 'Final review', 'pm', true, 'live_url', array[
      'Watched the full video',
      'Title and thumbnail ready',
      'No clips, music or images without rights'], 0),
    (6, 'Published', 'pm', false, null, '{}', 0)) s
$$;
revoke execute on function seed_stages(uuid) from public, anon, authenticated;

-- A channel with no Shorts yet gets a copy of its own long steps (keeps its "how to" links). A channel with Shorts keeps its steps.
do $$
declare c uuid;
begin
  for c in select id from channels where id not in (select channel_id from videos where kind = 'short') loop
    delete from stages where channel_id = c and kind = 'short';
    insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist, days_before, sop_url)
      select channel_id, 'short', pos, name, owner_role, is_check, requires, checklist, days_before, sop_url
      from stages where channel_id = c and kind = 'long';
  end loop;
end $$;
