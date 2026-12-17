-- TSB Studio: the pictures of our Instagram posts (D-45, D-46, 2026-12-17). Instagram's picture links stop working after some days, so each picture is
-- copied once into our own file storage, a public bucket: the posts are public already. YouTube's picture addresses never change, so they are not stored.
create table post_thumbs (
  post_id text primary key,
  path text not null unique,
  ready boolean not null default false, -- true once the file is there
  added_at timestamptz not null default now()
);
alter table post_thumbs enable row level security;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('thumbs', 'thumbs', true, 512000, array['image/webp']);

-- The job has no sign-in, so it first asks here, with its key, for a name to upload to. Only that name is open, for ten minutes, until save_thumb().
create function thumb_open(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from post_thumbs where path = p_path and not ready and added_at > now() - interval '10 minutes') $$;
create policy "thumbs: upload to a reserved name" on storage.objects for insert to anon, authenticated with check (bucket_id = 'thumbs' and thumb_open(name));

create function job_key(p_key text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then raise exception 'Not allowed'; end if;
end $$;

-- Which of these posts have no picture yet.
create function need_thumbs(p_key text, p_ids text[]) returns text[]
language plpgsql stable security definer set search_path = public as $$
begin
  perform job_key(p_key);
  return (select coalesce(array_agg(i), '{}') from unnest(p_ids) i where not exists (select 1 from post_thumbs where post_id = i and ready));
end $$;

create function reserve_thumb(p_key text, p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare p text := 'ig/' || gen_random_uuid() || '.webp';
begin
  perform job_key(p_key);
  insert into post_thumbs (post_id, path) values (p_id, p) on conflict (post_id) do update set path = excluded.path, ready = false, added_at = now();
  return p;
end $$;

create function save_thumb(p_key text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform job_key(p_key);
  update post_thumbs set ready = true where path = p_path;
end $$;

-- As before, and gives the stored picture of each post.
create or replace function posts_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.id is null then raise exception 'You are not a member of any team'; end if;
  return jsonb_build_object(
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('thumb', t.path) order by p.day desc), '[]')
      from post_views p left join post_thumbs t on p.source = 'IG' and t.post_id = p.post_id and t.ready),
    'credits', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from post_credits c join members x on x.id = c.member_id and x.org_id = m.org_id));
end $$;

revoke execute on function job_key(text), need_thumbs(text, text[]), reserve_thumb(text, text), save_thumb(text, text), thumb_open(text) from public, anon, authenticated;
grant execute on function need_thumbs(text, text[]), reserve_thumb(text, text), save_thumb(text, text), thumb_open(text) to anon, authenticated; -- the key is the lock, as for save_views
