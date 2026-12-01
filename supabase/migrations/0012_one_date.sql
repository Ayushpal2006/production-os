-- TSB Studio: one date only (decision D-20, 2026-12-01). Every step is due on the planned publish date.
-- The per-step "days before publishing" was not understood by the team. The column stays, so step dates can come back later.
update stages set days_before = 0;

create or replace function seed_stages(p_channel uuid) returns void
language sql security definer set search_path = public as $$
  insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist, days_before) values
  (p_channel, 'long', 1, 'Script', 'writer', false, 'script_url', '{}', 0),
  (p_channel, 'long', 2, 'Script OK', 'pm', true, null, array[
    'Hook and title are strong',
    'Facts and prices have a source'], 0),
  (p_channel, 'long', 3, 'Shoot', 'presenter', false, 'footage_url', '{}', 0),
  (p_channel, 'long', 4, 'Edit', 'editor', false, 'review_url', '{}', 0),
  (p_channel, 'long', 5, 'Final review', 'pm', true, 'live_url', array[
    'Watched the full video',
    'Title and thumbnail ready',
    'No clips, music or images without rights'], 0),
  (p_channel, 'long', 6, 'Published', 'pm', false, null, '{}', 0),
  (p_channel, 'short', 1, 'Script', 'writer', false, 'script_url', '{}', 0),
  (p_channel, 'short', 2, 'Edit', 'editor', false, 'review_url', '{}', 0),
  (p_channel, 'short', 3, 'Review', 'pm', true, 'live_url', array[
    'Watched the full Short',
    'No clips or music without rights'], 0),
  (p_channel, 'short', 4, 'Published', 'pm', false, null, '{}', 0)
$$;
revoke execute on function seed_stages(uuid) from public, anon, authenticated;
