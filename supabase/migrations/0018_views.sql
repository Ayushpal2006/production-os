-- TSB Studio: views for the project manager and co-founders (decision D-33, 2026-12-09).
-- The morning job saves the channel's public view total and the views of each recent upload and Reel. Nothing is typed in,
-- except an optional Instagram month figure copied from Insights. A folder is a set of uploads picked by hand, with its own total.
-- shortcut: one brand. The channel and the Instagram handle are fixed in the code (lib/youtube.ts, lib/instagram.ts), so these
-- tables carry no organisation; add org_id when a second brand joins.
create table view_totals (day date primary key, yt_total bigint not null);
create table post_views (
  source text not null check (source in ('YT', 'IG')), post_id text not null, title text not null, url text not null,
  day date not null, kind text not null, views bigint not null, primary key (source, post_id));
create table ig_months (month text primary key check (month ~ '^\d{4}-\d{2}$'), views bigint not null check (views >= 0));
create table view_folders (id uuid primary key default gen_random_uuid(), name text not null);
create table view_folder_items (
  folder_id uuid not null references view_folders on delete cascade, source text not null, post_id text not null,
  primary key (folder_id, source, post_id), foreign key (source, post_id) references post_views);
-- No policy: the browser reads these only through views_data(), which checks the role.
alter table view_totals enable row level security;
alter table post_views enable row level security;
alter table ig_months enable row level security;
alter table view_folders enable row level security;
alter table view_folder_items enable row level security;

-- Called by the morning job, and by "Refresh now" on the Views page, with the cron key.
create function save_views(p_key text, p_day date, p_yt_total bigint, p_posts jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from cron_keys where hash = encode(sha256(convert_to(coalesce(p_key, ''), 'utf8')), 'hex')) then
    raise exception 'Not allowed';
  end if;
  if p_yt_total is not null then
    insert into view_totals values (p_day, p_yt_total) on conflict (day) do update set yt_total = excluded.yt_total;
  end if;
  insert into post_views (source, post_id, title, url, day, kind, views)
    select x.source, x.post_id, x.title, x.url, x.day, x.kind, x.views
    from jsonb_to_recordset(coalesce(p_posts, '[]')) as x(source text, post_id text, title text, url text, day date, kind text, views bigint)
    where x.views is not null
  on conflict (source, post_id) do update set views = excluded.views, title = excluded.title;
end $$;

create function views_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can see views'; end if;
  return jsonb_build_object(
    'totals', (select coalesce(jsonb_agg(to_jsonb(t) order by t.day), '[]') from view_totals t),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) order by p.views desc), '[]') from post_views p),
    'months', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from ig_months g),
    'folders', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name,
        'items', (select coalesce(jsonb_agg(jsonb_build_object('source', i.source, 'post_id', i.post_id)), '[]') from view_folder_items i where i.folder_id = f.id)
      ) order by f.name), '[]') from view_folders f));
end $$;

-- The Instagram figure for one month, copied from Insights. Null removes it, and the Reel plays are used again.
create function set_ig_month(p_month text, p_views bigint) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can change views'; end if;
  if coalesce(p_month, '') !~ '^\d{4}-\d{2}$' then raise exception 'Pick a month'; end if;
  if p_views is null then delete from ig_months where month = p_month;
  elsif p_views < 0 then raise exception 'Views cannot be below zero';
  else insert into ig_months values (p_month, p_views) on conflict (month) do update set views = excluded.views;
  end if;
end $$;

create function add_view_folder(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := me(); f uuid;
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can change views'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'A folder needs a name'; end if;
  insert into view_folders (name) values (trim(p_name)) returning id into f;
  return f;
end $$;

create function delete_view_folder(p_folder uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can change views'; end if;
  delete from view_folders where id = p_folder;
end $$;

-- Puts one upload in a folder, or takes it out.
create function set_folder_item(p_folder uuid, p_source text, p_post text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is null or not is_admin(m) then raise exception 'Only the PM or a co-founder can change views'; end if;
  if p_on then
    if not exists (select 1 from view_folders where id = p_folder) then raise exception 'Folder not found'; end if;
    if not exists (select 1 from post_views where source = p_source and post_id = p_post) then raise exception 'Upload not found'; end if;
    insert into view_folder_items values (p_folder, p_source, p_post) on conflict do nothing;
  else delete from view_folder_items where folder_id = p_folder and source = p_source and post_id = p_post;
  end if;
end $$;

revoke execute on function save_views(text, date, bigint, jsonb), views_data(), set_ig_month(text, bigint), add_view_folder(text),
  delete_view_folder(uuid), set_folder_item(uuid, text, text, boolean) from public;
grant execute on function save_views(text, date, bigint, jsonb) to anon, authenticated;
grant execute on function views_data(), set_ig_month(text, bigint), add_view_folder(text), delete_view_folder(uuid),
  set_folder_item(uuid, text, text, boolean) to authenticated;
