-- Production OS: simpler flow for rollout (decision D-08, 2026-11-30).
-- Fewer steps, no maker checklists: paste the link, press Done. Checklists stay on the PM's two reviews.
-- The gate rules in advance() and reject() are unchanged; only the step list changes.

create or replace function seed_stages(p_channel uuid) returns void
language sql security definer set search_path = public as $$
  insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist) values
  (p_channel, 'long', 1, 'Idea', 'writer', false, null, '{}'),
  (p_channel, 'long', 2, 'Script', 'writer', false, 'script_url', '{}'),
  (p_channel, 'long', 3, 'Script OK', 'pm', true, null, array[
    'Hook and title are strong',
    'Facts and prices have a source']),
  (p_channel, 'long', 4, 'Shoot', 'presenter', false, 'footage_url', '{}'),
  (p_channel, 'long', 5, 'Edit', 'editor', false, 'review_url', '{}'),
  (p_channel, 'long', 6, 'Final review', 'pm', true, null, array[
    'Watched the full video',
    'Title and thumbnail ready',
    'No clips, music or images without rights']),
  (p_channel, 'long', 7, 'Published', 'pm', false, null, '{}'),
  (p_channel, 'short', 1, 'Script', 'writer', false, 'script_url', '{}'),
  (p_channel, 'short', 2, 'Edit', 'editor', false, 'review_url', '{}'),
  (p_channel, 'short', 3, 'Review', 'pm', true, null, array[
    'Watched the full Short',
    'No clips or music without rights']),
  (p_channel, 'short', 4, 'Published', 'pm', false, null, '{}')
$$;
revoke execute on function seed_stages(uuid) from public, anon, authenticated;

-- Channels that have no videos yet get the new steps. Channels with videos keep theirs.
do $$
declare c uuid;
begin
  for c in select id from channels where id not in (select channel_id from videos) loop
    delete from stages where channel_id = c;
    perform seed_stages(c);
  end loop;
end $$;
