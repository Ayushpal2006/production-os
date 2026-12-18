-- TSB Studio: 0028 failed on the live database, which refuses an UPDATE without a WHERE (pg-safeupdate), so no reading could be saved. Same function, with the WHERE.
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
  -- A reading where nothing answered is not a reading: the page may ask again.
  if jsonb_array_length(coalesce(p_posts, '[]')) > 0 then update post_read set at = now() where one; end if;
end $$;

-- The page may ask for a reading again at once.
update post_read set asked = 'epoch' where one;
