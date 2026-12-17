-- TSB Studio: the pictures of our Instagram posts (D-45, 2026-12-17). Instagram's picture links stop working after some days, so the morning job keeps a small copy.
-- YouTube's picture addresses never change, so they are not stored.
-- shortcut: the copies (20 to 70 KB each) live in the database; move them to file storage past about 5,000 posts.
create table post_thumbs (
  post_id text primary key,
  img text not null check (length(img) <= 200000), -- webp, base64
  added_at timestamptz not null default now()
);
alter table post_thumbs enable row level security;

-- For the job: which of these posts have no picture yet.
create function need_thumbs(p_key text, p_ids text[]) returns text[]
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then raise exception 'Not allowed'; end if;
  return (select coalesce(array_agg(i), '{}') from unnest(p_ids) i where not exists (select 1 from post_thumbs where post_id = i));
end $$;

create function save_thumb(p_key text, p_id text, p_img text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then raise exception 'Not allowed'; end if;
  insert into post_thumbs (post_id, img) values (p_id, p_img) on conflict (post_id) do update set img = excluded.img, added_at = now();
end $$;

create function post_thumb(p_id text) returns text
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  return (select img from post_thumbs where post_id = p_id);
end $$;

-- As before, and says which posts have a stored picture.
create or replace function posts_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  return jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('thumb', t.post_id is not null) order by p.day desc), '[]')
      from post_views p left join post_thumbs t on p.source = 'IG' and t.post_id = p.post_id),
    'credits', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from post_credits c join members x on x.id = c.member_id and x.org_id = m.org_id));
end $$;

revoke execute on function need_thumbs(text, text[]), save_thumb(text, text, text), post_thumb(text) from public, anon, authenticated;
grant execute on function need_thumbs(text, text[]), save_thumb(text, text, text) to anon, authenticated; -- the job has no sign-in: the key is the lock, as for save_views
grant execute on function post_thumb(text) to authenticated;
