-- TSB Studio: view counts and the people behind every live post, for the Leaderboard and the Calendar (decision D-36, 2026-12-17).
-- Everyone on the team may see the views of a single post and who made it. Channel totals, the Instagram month figure and folders
-- stay with the project manager and co-founders (views_data).

-- A carousel has no public view count, so it is kept with its likes and comments.
alter table post_views alter column views drop not null;
alter table post_views add column likes bigint;
alter table post_views add column comments bigint;

-- Who made a post that did not go through TSB Studio. A tracked video already carries its people.
create table post_credits (
  source text not null check (source in ('YT', 'IG')), post_id text not null,
  job text not null check (job in ('writer', 'presenter', 'editor', 'designer')),
  member_id uuid not null references members, primary key (source, post_id, job));
alter table post_credits enable row level security; -- no policy: read through posts_data()

create or replace function save_views(p_key text, p_day date, p_yt_total bigint, p_posts jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then
    raise exception 'Not allowed';
  end if;
  if p_yt_total is not null then
    insert into view_totals values (p_day, p_yt_total) on conflict (day) do update set yt_total = excluded.yt_total;
  end if;
  insert into post_views (source, post_id, title, url, day, kind, views, likes, comments)
    select x.source, x.post_id, x.title, x.url, x.day, x.kind, x.views, x.likes, x.comments
    from jsonb_to_recordset(coalesce(p_posts, '[]')) as x(source text, post_id text, title text, url text, day date, kind text, views bigint, likes bigint, comments bigint)
  -- A reading without a count never wipes the last one that had it.
  on conflict (source, post_id) do update set title = excluded.title, views = coalesce(excluded.views, post_views.views),
    likes = coalesce(excluded.likes, post_views.likes), comments = coalesce(excluded.comments, post_views.comments),
    kind = case when excluded.kind = 'Video' then post_views.kind else excluded.kind end;
end $$;

-- As before, without the posts that have no view count.
create or replace function views_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can see views'; end if;
  return jsonb_build_object(
    'totals', (select coalesce(jsonb_agg(to_jsonb(t) order by t.day), '[]') from view_totals t),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) order by p.views desc), '[]') from post_views p where p.views is not null),
    'months', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from ig_months g),
    'folders', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name,
        'items', (select coalesce(jsonb_agg(jsonb_build_object('source', i.source, 'post_id', i.post_id)), '[]') from view_folder_items i where i.folder_id = f.id)
      ) order by f.name), '[]') from view_folders f));
end $$;

-- For every member: each post with its counts, and its people. No totals.
create function posts_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  return jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) order by p.day desc), '[]') from post_views p),
    'credits', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from post_credits c join members x on x.id = c.member_id and x.org_id = m.org_id));
end $$;

-- p_people: {"writer": id, "editor": id, ...}. A job that is empty or left out is cleared.
create function set_credits(p_source text, p_post text, p_people jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); j text; who uuid;
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can say who made a post'; end if;
  if coalesce(p_source, '') not in ('YT', 'IG') or coalesce(trim(p_post), '') = '' then raise exception 'Post not found'; end if;
  foreach j in array array['writer', 'presenter', 'editor', 'designer'] loop
    who := nullif(p_people->>j, '')::uuid;
    if who is null then delete from post_credits where source = p_source and post_id = p_post and job = j;
    elsif not exists (select 1 from members where id = who and org_id = m.org_id) then raise exception 'Person not found';
    else insert into post_credits values (p_source, p_post, j, who) on conflict (source, post_id, job) do update set member_id = excluded.member_id;
    end if;
  end loop;
end $$;

revoke execute on function posts_data(), set_credits(text, text, jsonb) from public, anon;
grant execute on function posts_data(), set_credits(text, text, jsonb) to authenticated;
