-- TSB Studio: the morning job also reads open tasks, so an urgent or due task is in the 9:00 message (decision D-24, 2026-12-02).
create or replace function cron_data(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then
    raise exception 'Not allowed';
  end if;
  return jsonb_build_object(
    'channels', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from channels c),
    'stages', (select coalesce(jsonb_agg(to_jsonb(s) order by s.pos), '[]') from stages s),
    'members', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from members m),
    'videos', (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from videos v),
    'subs', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from push_subs p),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from tasks t where t.done_at is null),
    'events', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from events e where e.at > now() - interval '8 days'),
    'rejections', (select coalesce(jsonb_agg(jsonb_build_object('video_id', r.video_id, 'created_at', r.created_at)), '[]')
                   from rejections r where r.created_at > now() - interval '8 days'));
end $$;
