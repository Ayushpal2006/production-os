-- TSB Studio: co-founders are super admins, with the same powers as the project manager (decision D-23, 2026-12-02).
-- Every rule that said "the PM" now says "the PM or a co-founder". Alerts still go to project managers only:
-- a co-founder has the power to act, and is not sent every notice.
--
-- The rules live in many functions, so this file rewrites their role checks in place instead of repeating each
-- function. After it has run, read a function's current text with: select pg_get_functiondef('advance'::regproc);

create function is_admin(m members) returns boolean
language sql immutable as $$ select coalesce(m.role in ('pm', 'lead'), false) $$;
revoke execute on function is_admin(members) from public, anon, authenticated;

do $$
declare f record; d text;
begin
  for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname <> 'is_admin' loop
    d := pg_get_functiondef(f.oid);
    d := replace(d, 'p_member = m.id and p_role <> ''pm'' then raise exception ''You cannot remove your own PM role''',
                    'p_member = m.id and p_role is distinct from m.role then raise exception ''You cannot change your own role''');
    d := replace(d, 'm.role is distinct from ''pm''', 'not is_admin(m)');
    d := replace(d, 'm.role <> ''pm''', 'not is_admin(m)');
    d := replace(d, 'm.role = ''pm''', 'is_admin(m)');
    d := replace(d, '(''pm'', ''writer'')', '(''pm'', ''lead'', ''writer'')');
    d := replace(d, 'Only the PM can', 'Only the PM or a co-founder can');
    if d <> pg_get_functiondef(f.oid) then execute d; end if;
  end loop;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
             and (p.prosrc like '%m.role = ''pm''%' or p.prosrc like '%m.role <> ''pm''%' or p.prosrc like '%m.role is distinct from ''pm''%')) then
    raise exception 'A PM-only rule was left behind';
  end if;
end $$;

drop policy read_join_requests on join_requests;
create policy read_join_requests on join_requests for select to authenticated
  using (user_id = auth.uid() or (org_id = (me()).org_id and (me()).role in ('pm', 'lead')));
