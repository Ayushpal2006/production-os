-- TSB Studio: links the hiring team shares (the form, its answers, job descriptions) sit in the bank, next to assignments and questions (D-51, 2026-12-17).
alter table hire_bank drop constraint hire_bank_kind_check;
alter table hire_bank add constraint hire_bank_kind_check check (kind in ('assignment', 'question', 'link'));

-- As before, and takes links.
create or replace function save_bank(p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare m members := hire_admin(); b uuid := p_id;
begin
  if coalesce(p->>'kind', '') not in ('assignment', 'question', 'link') then raise exception 'Pick assignment, question or link'; end if;
  if coalesce(trim(p->>'title'), '') = '' then raise exception 'It needs a title'; end if;
  if nullif(trim(p->>'url'), '') !~ '^https?://' then raise exception 'A link must start with https://'; end if;
  if p->>'kind' = 'link' and coalesce(trim(p->>'url'), '') = '' then raise exception 'Put in the link'; end if;
  if b is null then
    insert into hire_bank (org_id, kind, title) values (m.org_id, p->>'kind', trim(p->>'title')) returning id into b;
  end if;
  update hire_bank set kind = p->>'kind', title = trim(p->>'title'), role = nullif(trim(p->>'role'), ''), body = nullif(trim(p->>'body'), ''),
    url = nullif(trim(p->>'url'), '') where id = b and org_id = m.org_id;
  if not found then raise exception 'Not found in the bank'; end if;
  return b;
end $$;
