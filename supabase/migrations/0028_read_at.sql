-- TSB Studio: one place for the numbers (D-55, 2026-12-18). The Leaderboard and the Calendar now show only what is saved here, so they always agree
-- and never wait for YouTube or Instagram. This remembers when the numbers were last read, so a page can ask for a new reading when they are an hour old.
create table post_read (
  one boolean primary key default true check (one),
  at timestamptz not null default 'epoch',      -- the last reading that was saved
  asked timestamptz not null default 'epoch');  -- the last time a page asked for a reading
alter table post_read enable row level security; -- no policy: read through posts_data()
insert into post_read default values;

-- True for one caller only when the numbers are an hour old: many people opening a page together start one reading, not many.
create function claim_read(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  perform job_key(p_key);
  update post_read set asked = now() where at < now() - interval '1 hour' and asked < now() - interval '10 minutes' returning true into ok;
  return coalesce(ok, false);
end $$;
revoke execute on function claim_read(text) from public, anon, authenticated;
grant execute on function claim_read(text) to anon, authenticated; -- the key is the lock, as for save_views

-- As before, and notes the time.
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
  if jsonb_array_length(coalesce(p_posts, '[]')) > 0 then update post_read set at = now(); end if;
end $$;

-- As before, and says when the numbers were read.
create or replace function posts_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  return jsonb_build_object(
    'read_at', (select at from post_read),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('thumb', t.path) order by p.day desc), '[]')
      from post_views p left join post_thumbs t on p.source = 'IG' and t.post_id = p.post_id and t.ready),
    'credits', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from post_credits c join members x on x.id = c.member_id and x.org_id = m.org_id));
end $$;
