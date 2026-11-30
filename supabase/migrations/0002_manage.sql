-- Production OS: PM housekeeping. Change or remove a team member, delete a video added by mistake.

create function update_member(p_member uuid, p_name text, p_role member_role) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can change people'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'A name is needed'; end if;
  -- The team must never be left without a PM.
  if p_member = m.id and p_role <> 'pm' then raise exception 'You cannot remove your own PM role'; end if;
  update members set name = trim(p_name), role = p_role where id = p_member and org_id = m.org_id;
  if not found then raise exception 'Person not found'; end if;
end $$;

create function remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can remove people'; end if;
  if p_member = m.id then raise exception 'You cannot remove yourself'; end if;
  begin
    delete from members where id = p_member and org_id = m.org_id;
  exception when foreign_key_violation then
    raise exception 'This person has work on record, so they cannot be removed. Take them off their videos instead';
  end;
end $$;

-- For videos added by mistake. The history and error records of that video go with it.
create function delete_video(p_video uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m members := me();
begin
  if m.role is distinct from 'pm' then raise exception 'Only the PM can delete a video'; end if;
  perform load_video(p_video, m);
  delete from videos where id = p_video;
end $$;

revoke execute on function update_member(uuid, text, member_role), remove_member(uuid), delete_video(uuid) from public, anon;
grant execute on function update_member(uuid, text, member_role), remove_member(uuid), delete_video(uuid) to authenticated;
