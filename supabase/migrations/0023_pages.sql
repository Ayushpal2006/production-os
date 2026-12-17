-- TSB Studio: our other pages next to The Skilled Brains (D-42, 2026-12-17). The pages themselves are listed in lib/pages.ts.
-- Everyone sees the posts of every page on the Leaderboard. The Views page stays about The Skilled Brains only.
alter table post_views add column page text not null default 'theskilledbrains';

create or replace function save_views(p_key text, p_day date, p_yt_total bigint, p_posts jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then
    raise exception 'Not allowed';
  end if;
  if p_yt_total is not null then
    insert into view_totals values (p_day, p_yt_total) on conflict (day) do update set yt_total = excluded.yt_total;
  end if;
  insert into post_views (source, post_id, title, url, day, kind, views, likes, comments, page)
    select x.source, x.post_id, x.title, x.url, x.day, x.kind, x.views, x.likes, x.comments, coalesce(x.page, 'theskilledbrains')
    from jsonb_to_recordset(coalesce(p_posts, '[]')) as x(source text, post_id text, title text, url text, day date, kind text, views bigint, likes bigint, comments bigint, page text)
  -- A reading without a count never wipes the last one that had it.
  on conflict (source, post_id) do update set title = excluded.title, views = coalesce(excluded.views, post_views.views),
    likes = coalesce(excluded.likes, post_views.likes), comments = coalesce(excluded.comments, post_views.comments),
    kind = case when excluded.kind = 'Video' then post_views.kind else excluded.kind end;
end $$;

-- As before, for The Skilled Brains only.
create or replace function views_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can see views'; end if;
  return jsonb_build_object(
    'totals', (select coalesce(jsonb_agg(to_jsonb(t) order by t.day), '[]') from view_totals t),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) order by p.views desc), '[]') from post_views p where p.views is not null and p.page = 'theskilledbrains'),
    'months', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from ig_months g),
    'folders', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name,
        'items', (select coalesce(jsonb_agg(jsonb_build_object('source', i.source, 'post_id', i.post_id)), '[]') from view_folder_items i where i.folder_id = f.id)
      ) order by f.name), '[]') from view_folders f));
end $$;
