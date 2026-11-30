-- TSB Studio: every step gets a due date, counted back from the planned publish date (decision D-13, 2026-11-30).
-- days_before = how many days before publishing this step must be finished. Starting values are an estimate; change them per channel.
alter table stages add column if not exists days_before int not null default 0;

update stages set days_before = case
  when kind = 'long' then case name when 'Script' then 6 when 'Script OK' then 5 when 'Shoot' then 4 when 'Edit' then 2 when 'Final review' then 1 else 0 end
  else case name when 'Script' then 3 when 'Edit' then 2 when 'Review' then 1 else 0 end end;

create or replace function seed_stages(p_channel uuid) returns void
language sql security definer set search_path = public as $$
  insert into stages (channel_id, kind, pos, name, owner_role, is_check, requires, checklist, days_before) values
  (p_channel, 'long', 1, 'Script', 'writer', false, 'script_url', '{}', 6),
  (p_channel, 'long', 2, 'Script OK', 'pm', true, null, array[
    'Hook and title are strong',
    'Facts and prices have a source'], 5),
  (p_channel, 'long', 3, 'Shoot', 'presenter', false, 'footage_url', '{}', 4),
  (p_channel, 'long', 4, 'Edit', 'editor', false, 'review_url', '{}', 2),
  (p_channel, 'long', 5, 'Final review', 'pm', true, 'live_url', array[
    'Watched the full video',
    'Title and thumbnail ready',
    'No clips, music or images without rights'], 1),
  (p_channel, 'long', 6, 'Published', 'pm', false, null, '{}', 0),
  (p_channel, 'short', 1, 'Script', 'writer', false, 'script_url', '{}', 3),
  (p_channel, 'short', 2, 'Edit', 'editor', false, 'review_url', '{}', 2),
  (p_channel, 'short', 3, 'Review', 'pm', true, 'live_url', array[
    'Watched the full Short',
    'No clips or music without rights'], 1),
  (p_channel, 'short', 4, 'Published', 'pm', false, null, '{}', 0)
$$;
revoke execute on function seed_stages(uuid) from public, anon, authenticated;
