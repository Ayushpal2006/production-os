-- TSB Studio: nobody gets in until the project manager approves them and picks their role (decision D-12, 2026-11-30).
-- A new sign-in becomes a join request. It has no member row, so row-level security shows it nothing.

create table join_requests (
  user_id uuid primary key references auth.users on delete cascade,
  org_id uuid not null references orgs on delete cascade,
  email text not null,
  name text not null,
  created_at timestamptz not null default now()
);
alter table join_requests enable row level security;
create policy read_join_requests on join_requests for select to authenticated
  using (user_id = auth.uid() or (org_id = (me()).org_id and (me()).role = 'pm'));
grant select on join_requests to authenticated;

create or replace function join_or_create(p_org text, p_channel text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare o uuid; c uuid; nm text := coalesce(nullif(trim(p_name), ''), split_part(auth.email(), '@', 1));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (me()).id is not null then return; end if;
  -- An email the project manager added beforehand joins at once, with the role already chosen.
  update members set user_id = auth.uid()
    where id = (select id from members where lower(email) = lower(auth.email()) and user_id is null limit 1);
  if found then return; end if;
  if coalesce(trim(p_org), '') <> '' and coalesce(trim(p_channel), '') <> '' and coalesce(trim(p_name), '') <> '' then
    insert into orgs (name) values (trim(p_org)) returning id into o;
    insert into channels (org_id, name) values (o, trim(p_channel)) returning id into c;
    insert into members (org_id, user_id, email, name, role) values (o, auth.uid(), lower(auth.email()), trim(p_name), 'pm');
    perform seed_stages(c);
    return;
  end if;
  -- shortcut: one team per installation, so a request goes to the oldest team; add a team picker when a second company uses this.
  select id into o from orgs order by created_at limit 1;
  if o is null then raise exception 'No team exists yet. Fill all three fields to create one'; end if;
  insert into join_requests (user_id, org_id, email, name) values (auth.uid(), o, lower(auth.email()), nm)
    on conflict (user_id) do nothing;
  if found then
    insert into notifications (member_id, body)
      select id, nm || ' wants to join. Approve them on the Team page.' from members where org_id = o and role = 'pm';
  end if;
end $$;

create function approve_request(p_user uuid, p_name text, p_role member_role) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me(); r join_requests;
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can approve people'; end if;
  select * into r from join_requests where user_id = p_user and org_id = m.org_id;
  if r.user_id is null then raise exception 'This request no longer exists'; end if;
  insert into members (org_id, user_id, email, name, role)
    values (m.org_id, r.user_id, r.email, coalesce(nullif(trim(p_name), ''), r.name), p_role);
  delete from join_requests where user_id = p_user;
end $$;

create function decline_request(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can decline people'; end if;
  delete from join_requests where user_id = p_user and org_id = m.org_id;
end $$;

revoke execute on function approve_request(uuid, text, member_role), decline_request(uuid) from public, anon;
grant execute on function approve_request(uuid, text, member_role), decline_request(uuid) to authenticated;
