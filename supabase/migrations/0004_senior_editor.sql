-- Production OS: "Senior editor" as a role on the team. Works like an editor: can be assigned as a video's editor.
alter type member_role add value if not exists 'senior_editor';
