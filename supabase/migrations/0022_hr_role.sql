-- TSB Studio: HR as a role on the team (D-41, 2026-12-17). Alone in this file: Postgres lets a new role be used only after the statement that adds it is committed.
alter type member_role add value if not exists 'hr';
