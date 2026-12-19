-- Self-check for the gates. Run against a throwaway local Postgres, never against the real project:
--   createdb pos_test && psql -v ON_ERROR_STOP=1 -d pos_test -f supabase/test.sql && dropdb pos_test
-- Stubs the parts of Supabase the schema relies on.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.email() returns text language sql stable as $$ select email from auth.users where id = auth.uid() $$;
grant usage on schema auth to authenticated;
grant select on auth.users to authenticated;
\i supabase/migrations/0001_init.sql
\i supabase/migrations/0002_manage.sql
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;

insert into auth.users values
  ('00000000-0000-0000-0000-000000000001', 'pm@x.in'), ('00000000-0000-0000-0000-000000000002', 'writer@x.in'),
  ('00000000-0000-0000-0000-000000000003', 'editor@x.in'), ('00000000-0000-0000-0000-000000000004', 'outsider@y.in');

create function pg_temp.fails(q text, want text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not like '%' || want || '%' then raise exception 'wrong error for [%]: %', q, sqlerrm; end if;
    return;
  end;
  raise exception 'should have failed: %', q;
end $$;

set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
select join_or_create('TSB', 'Main', 'PM');
select add_member('writer@x.in', 'Writer', 'writer');
select add_member('editor@x.in', 'Editor', 'editor');
select add_member('sheetal@x.in', 'Sheetal', 'presenter');

select set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
select join_or_create('', '', '');
select pg_temp.fails($q$select add_member('a@b.c', 'A', 'editor')$q$, 'Only the PM');

do $$
declare ch uuid; vid uuid; w uuid; e uuid; p uuid; st uuid; origin uuid; n int;
begin
  select id into ch from channels;
  select id into w from members where role = 'writer';
  select id into e from members where role = 'editor';
  select id into p from members where role = 'presenter';
  vid := create_video(ch, 'long', 'Test video', current_date + 14, w, p, e, null, false);
  perform set_config('test.vid', vid::text, false);
  assert (select code from videos where id = vid) = 'L-0001';

  -- writer: idea gate needs all 4 ticks
  perform pg_temp.fails(format('select advance(%L, array[true,true,true,false])', vid), 'Tick every');
  perform pg_temp.fails(format('select advance(%L, array[true])', vid), 'Tick every');
  perform advance(vid, array[true, true, true, true]);
  -- writer cannot pass the PM's approval stage
  perform pg_temp.fails(format('select advance(%L, array[true,true])', vid), 'Only the stage owner');
  perform pg_temp.fails(format($q$select move_date(%L, current_date + 20)$q$, vid), 'Only the PM');

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  perform advance(vid, array[true, true]);                       -- idea approved, now Script
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  perform pg_temp.fails(format('select advance(%L, array[true,true,true,true,true,true,true])', vid), 'script url');
  perform update_video(vid, '{"script_url": "https://docs/x"}');
  perform pg_temp.fails(format($q$select update_video(%L, '{"title": "hack"}')$q$, vid), 'Only the PM');
  perform advance(vid, array[true, true, true, true, true, true, true]);
  assert (select count(*) from notifications) = 1, 'writer sees only the one notice addressed to them';

  -- PM rejects at Script check: error returns to the writer
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  assert (select count(*) from notifications where read_at is null) = 2;
  select id into origin from stages where kind = 'long' and pos = 3;
  perform pg_temp.fails(format($q$select reject(%L, %L, %L, 'execution', '', null, 'x', current_date)$q$, vid, origin, origin), 'exact issue');
  perform reject(vid, origin, origin, 'execution', 'Price of tool is wrong', 'line 12', 'Correct it and add the source', current_date + 1);
  assert (select person_id from rejections) = w;
  assert (select stage_id from videos where id = vid) = origin;
  perform pg_temp.fails(format($q$select reject(%L, %L, %L, 'execution', 'a', null, 'b', current_date)$q$, vid, origin, origin), 'check stage');

  -- writer fixes and resubmits: rejection closes
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  assert (select count(*) from rejections) = 1, 'writer sees own rejection';
  perform advance(vid, array[true, true, true, true, true, true, true]);
  assert (select fixed_at from rejections) is not null;

  -- a broken SOP is logged against nobody
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  perform reject(vid, origin, origin, 'broken_sop', 'Checklist has no line for prices', null, 'PM to add the line', current_date);
  assert (select count(*) from rejections where person_id is null) = 1;
  perform move_date(vid, current_date + 20);
  assert (select date_moves from videos where id = vid) = 1;

  -- editor does not see the writer's error record; outsider sees nothing at all
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false);
  perform join_or_create('', '', '');
  assert (select count(*) from videos) = 1;
  assert (select count(*) from rejections) = 0, 'editor must not see writer errors';
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000004', false);
  assert (select count(*) from videos) = 0 and (select count(*) from members) = 0 and (select count(*) from stages) = 0;
  perform pg_temp.fails(format('select advance(%L, array[true])', vid), 'not a member');
  perform pg_temp.fails($q$select join_or_create('', '', '')$q$, 'not on any team');
  perform pg_temp.fails(format($q$select load_video(%L, null)$q$, vid), 'permission denied');
  perform pg_temp.fails($q$insert into videos (channel_id, kind, code, title, stage_id) select channel_id, kind, 'X', 'x', id from stages limit 1$q$, 'permission denied');

  -- housekeeping: PM only; no self-lockout; people with work on record stay; deleting a video takes its records
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false);
  perform pg_temp.fails(format('select delete_video(%L)', vid), 'Only the PM');
  perform pg_temp.fails(format($q$select update_member(%L, 'X', 'pm')$q$, (me()).id), 'Only the PM');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  perform pg_temp.fails(format($q$select update_member(%L, 'Me', 'editor')$q$, (me()).id), 'own PM role');
  perform pg_temp.fails(format('select remove_member(%L)', (me()).id), 'remove yourself');
  perform update_member((select id from members where role = 'editor' limit 1), 'Renamed', 'editor');
  assert (select count(*) from members where name = 'Renamed') = 1;
  perform pg_temp.fails(format('select remove_member(%L)', (select id from members where role = 'writer' limit 1)), 'work on record');
  perform delete_video(vid);
  assert (select count(*) from videos) = 0 and (select count(*) from rejections) = 0 and (select count(*) from events) = 0;
end $$;
reset role;

-- The simpler flow replaces the steps of a channel that has no videos; a step with no checklist needs no ticks.
\i supabase/migrations/0003_simple_flow.sql
\i supabase/migrations/0004_senior_editor.sql
set role authenticated;
do $$
declare vid uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  assert (select count(*) from stages where kind = 'long') = 7 and (select count(*) from stages where kind = 'short') = 4;
  vid := create_video((select id from channels limit 1), 'long', 'Simple', null, null, null, null, null, false);
  perform advance(vid, '{}');
  perform pg_temp.fails(format($q$select advance(%L, '{}')$q$, vid), 'script url');
  perform update_video(vid, '{"script_url": "https://x.test/s"}');
  perform advance(vid, '{}');
  perform pg_temp.fails(format($q$select advance(%L, '{}')$q$, vid), 'Tick every');
  perform pg_temp.fails($q$select seed_stages(gen_random_uuid())$q$, 'permission denied');
end $$;
reset role;

-- The published link: the final review cannot be approved without it. (The channel has a video, so its steps stay as they were.)
\i supabase/migrations/0005_live_link.sql
set role authenticated;
do $$
declare vid uuid := (select id from videos where title = 'Simple');
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  perform update_video(vid, '{"live_url": "https://youtu.be/x"}');
  assert (select live_url from videos where id = vid) = 'https://youtu.be/x';
end $$;
reset role;

-- Approval first: a stranger becomes a request, sees nothing, and gets in only when the PM approves with a role.
\i supabase/migrations/0006_join_requests.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000009', 'new@x.in');
set role authenticated;
do $$
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000009', false);
  perform join_or_create('', '', 'New Person');
  perform join_or_create('', '', 'New Person');
  assert (me()).id is null and (select count(*) from join_requests) = 1 and (select count(*) from videos) = 0;
  perform pg_temp.fails($q$select approve_request('00000000-0000-0000-0000-000000000009', '', 'editor')$q$, 'Only the PM');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  perform pg_temp.fails($q$select approve_request('00000000-0000-0000-0000-000000000009', '', 'editor')$q$, 'Only the PM');
  assert (select count(*) from join_requests) = 0;
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  assert (select count(*) from join_requests) = 1;
  assert (select count(*) from notifications where body like 'New Person wants to join%') = 1;
  perform approve_request('00000000-0000-0000-0000-000000000009', '', 'editor');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000009', false);
  assert (me()).role = 'editor' and (select count(*) from join_requests) = 0 and (select count(*) from videos) > 0;
end $$;
reset role;

\i supabase/migrations/0007_step_due.sql
do $$ begin
  -- This test channel still has the first step list; the column exists and new channels get the day counts.
  assert (select count(*) from information_schema.columns where table_name = 'stages' and column_name = 'days_before') = 1;
end $$;
\i supabase/migrations/0008_calendar.sql
set role authenticated;
do $$
declare vid uuid := (select id from videos limit 1);
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  perform set_calendar_sync(false);
  assert not (me()).calendar_sync;
  perform set_calendar_event(vid, 'evt1');
  assert (select calendar_event_id from videos where id = vid) = 'evt1';
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000004', false);
  perform pg_temp.fails(format($q$select set_calendar_event(%L, 'x')$q$, vid), 'not');
end $$;
reset role;
\i supabase/migrations/0009_scale.sql
\i supabase/migrations/0010_guide_source.sql
grant select on ideas, push_subs to authenticated;
insert into cron_keys values (encode(sha256(convert_to('k1', 'utf8')), 'hex'));
set role authenticated;
do $$
declare ch uuid; st uuid; idea uuid; vid uuid; d jsonb;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- editor
  select id into ch from channels limit 1;
  select id into st from stages limit 1;
  perform pg_temp.fails(format($q$select set_stage(%L, 'https://x', 3)$q$, st), 'Only the PM');
  perform add_idea(ch, 'short', ' Idea one ', '');
  select id into idea from ideas;
  perform pg_temp.fails(format($q$select plan_idea(%L, '2027-01-05')$q$, idea), 'Only the PM or the writer');
  assert (select count(*) from ideas) = 1, 'a refused plan must keep the idea';
  perform save_push('https://push.example/abc', 'k', 'a');
  perform pg_temp.fails($q$select save_push('ftp://x', 'k', 'a')$q$, 'Bad notification');

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- writer
  vid := plan_idea(idea, '2027-01-05');
  assert (select writer_id from videos where id = vid) = (me()).id, 'a writer who plans an idea becomes its writer';
  assert (select count(*) from ideas) = 0;
  perform pg_temp.fails(format($q$select update_video(%L, '{"thumbnail_url":"https://t"}')$q$, vid), 'Only the designer');

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- pm
  perform set_stage(st, ' https://sop ', 4);
  assert (select sop_url || days_before from stages where id = st) = 'https://sop4';
  perform update_video(vid, '{"thumbnail_url":"https://t"}');
  assert (select thumbnail_url from videos where id = vid) = 'https://t';
  perform set_source(vid, ' https://youtu.be/x ');
  assert (select source_url from videos where id = vid) = 'https://youtu.be/x';
  perform pg_temp.fails(format($q$select set_source(%L, 'javascript:x')$q$, vid), 'must start with');
  perform set_source(vid, '');
  assert (select source_url from videos where id = vid) is null;
  perform guide_done();
  assert (select guide_done_at from members where id = (me()).id) is not null;
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- not pm, not writer
  perform pg_temp.fails(format($q$select set_source(%L, 'https://y')$q$, vid), 'Only the PM or a writer');

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000004', false); -- outsider
  perform pg_temp.fails($q$select add_idea((select id from channels limit 1), 'long', 'x', '')$q$, 'not');
  perform pg_temp.fails($q$select cron_data('wrong')$q$, 'Not allowed');
  d := cron_data('k1');
  assert jsonb_array_length(d->'subs') = 1 and jsonb_array_length(d->'videos') >= 1;
end $$;
reset role;

\i supabase/migrations/0011_video_code.sql
set role authenticated;
do $$
declare ch uuid; a uuid; b uuid; c uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  select id into ch from channels limit 1;
  a := create_video(ch, 'short', 'Code A', null, null, null, null, null, false);
  b := create_video(ch, 'short', 'Code B', null, null, null, null, null, false);
  perform delete_video(a);
  c := create_video(ch, 'short', 'Code C', null, null, null, null, null, false); -- failed before 0011
  assert (select code from videos where id = c) <> (select code from videos where id = b);
end $$;
reset role;

\i supabase/migrations/0012_one_date.sql
do $$ begin assert not exists (select 1 from stages where days_before <> 0); end $$;
-- Leave, urgent videos and tasks.
\i supabase/migrations/0013_leave_urgent_tasks.sql
set role authenticated;
do $$
declare vid uuid; w uuid; pm uuid; t uuid; n int;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- writer
  w := (me()).id;
  select id into pm from members where role = 'pm';
  select id into vid from videos limit 1;
  perform pg_temp.fails(format($q$select set_leave(%L, current_date, current_date + 2)$q$, pm), 'Only the PM');
  perform pg_temp.fails(format($q$select set_leave(%L, current_date, null)$q$, w), 'both dates');
  perform pg_temp.fails(format($q$select set_leave(%L, current_date + 2, current_date)$q$, w), 'cannot be before');
  perform set_leave(w, current_date, current_date + 2);
  assert (select leave_to from members where id = w) = current_date + 2;
  perform pg_temp.fails(format('select set_urgent(%L, true)', vid), 'Only the PM or a co-founder');
  perform pg_temp.fails(format($q$select add_task(%L, 'x', null, false)$q$, pm), 'Only the PM or a co-founder');
  perform pg_temp.fails(format($q$select add_task(%L, ' ', null, false)$q$, w), 'what the task is');
  perform add_task(w, 'Own note', null, false);

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- pm
  assert (select count(*) from notifications where body like '%is on leave from%') = 1, 'the PM hears about leave';
  perform set_leave(w, null, null);
  assert (select leave_from from members where id = w) is null;
  perform set_urgent(vid, true);
  assert (select urgent from videos where id = vid);
  t := add_task(w, ' Book the studio ', current_date + 1, true);
  assert (select count(*) from tasks) = 2, 'the PM sees every task';

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- editor: not theirs
  assert (select count(*) from tasks) = 0, 'a task is private to its people';
  perform pg_temp.fails(format('select done_task(%L)', t), 'Only the person');

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  assert (select count(*) from notifications where body like 'URGENT task: Book the studio%') = 1;
  perform done_task(t);
  perform pg_temp.fails(format('select done_task(%L)', t), 'Task not found');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  assert (select count(*) from notifications where body like '%closed the task: Book the studio') = 1;
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000004', false); -- outsider
  perform pg_temp.fails(format($q$select add_task(%L, 'x', null, false)$q$, w), 'not a member');
end $$;
reset role;
-- Co-founders are super admins: every PM power, and nobody else gains anything.
\i supabase/migrations/0014_cofounder_admin.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000010', 'lead@x.in'), ('00000000-0000-0000-0000-000000000011', 'late@x.in');
set role authenticated;
do $$
declare ch uuid; vid uuid; w uuid; lead uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- pm still can
  perform add_member('lead@x.in', 'Founder', 'lead');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000011', false);
  perform join_or_create('', '', 'Late Joiner');

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000010', false); -- co-founder
  perform join_or_create('', '', '');
  lead := (me()).id;
  assert (me()).role = 'lead';
  select id into ch from channels limit 1;
  select id into w from members where role = 'writer' limit 1;
  vid := create_video(ch, 'long', 'Founder video', current_date + 5, w, null, null, null, false);
  perform update_video(vid, '{"title": "Founder video 2", "script_url": "https://x.test/s"}');
  perform move_date(vid, current_date + 6);
  perform advance(vid, (select array_fill(true, array[cardinality(checklist)]) from stages s join videos v on v.stage_id = s.id where v.id = vid));
  perform set_leave(w, current_date, current_date);
  perform set_leave(w, null, null);
  perform set_stage((select id from stages limit 1), '', 0);
  assert (select count(*) from join_requests) = 1, 'a co-founder sees who is waiting';
  perform approve_request('00000000-0000-0000-0000-000000000011', '', 'designer');
  perform update_member(w, 'Writer again', 'writer');
  perform pg_temp.fails(format($q$select update_member(%L, 'Me', 'editor')$q$, lead), 'own role');
  perform delete_video(vid);

  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- editor gains nothing
  perform pg_temp.fails($q$select add_member('a@b.c', 'A', 'editor')$q$, 'Only the PM or a co-founder');
  perform pg_temp.fails(format($q$select set_leave(%L, current_date, current_date)$q$, w), 'Only the PM or a co-founder');
  perform pg_temp.fails(format($q$select update_member(%L, 'X', 'pm')$q$, (me()).id), 'Only the PM or a co-founder');
  perform pg_temp.fails($q$select create_video((select id from channels limit 1), 'long', 'x', null, null, null, null, null, false)$q$, 'Only the PM or the writer');
  assert (select count(*) from join_requests) = 0;
end $$;
reset role;
\i supabase/migrations/0015_cron_tasks.sql
do $$ begin
  assert jsonb_array_length(cron_data('k1')->'tasks') = (select count(*) from tasks where done_at is null) and (select count(*) from tasks where done_at is null) > 0;
end $$;
delete from videos where kind = 'short';
\i supabase/migrations/0016_shorts_same_steps.sql
do $$
declare ch uuid; vid uuid;
begin
  assert (select count(*) from stages where kind = 'short') = (select count(*) from stages where kind = 'long');
  assert not exists (select pos, name, owner_role, is_check, requires, checklist from stages where kind = 'long'
    except select pos, name, owner_role, is_check, requires, checklist from stages where kind = 'short'), 'a Short has the long steps';
  insert into channels (org_id, name) select org_id, 'Second channel' from channels limit 1 returning id into ch;
  perform seed_stages(ch);
  assert (select count(*) from stages where channel_id = ch and kind = 'short') = 6
    and (select count(*) from stages where channel_id = ch and kind = 'long') = 6, 'a new channel seeds six steps for each kind';
end $$;
\i supabase/migrations/0017_track_live.sql
set role authenticated;
do $$
declare ch uuid := (select id from channels order by name limit 1); vid uuid; n int := (select count(*) from videos);
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- the writer
  perform pg_temp.fails(format($q$select track_live(%L, 'short', 'Live one', current_date, 'https://youtu.be/abc')$q$, ch), 'Only the PM or a co-founder');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- the PM
  perform pg_temp.fails(format($q$select track_live(%L, 'short', 'Live one', current_date, 'youtu.be/abc')$q$, ch), 'must start with https://');
  perform pg_temp.fails(format($q$select track_live(%L, 'short', ' ', current_date, 'https://youtu.be/abc')$q$, ch), 'A title is needed');
  vid := track_live(ch, 'short', 'Live one', current_date, 'https://youtu.be/abc');
  assert (select s.pos = (select max(pos) from stages where channel_id = ch and kind = 'short') and v.live_url = 'https://youtu.be/abc' and v.planned_publish = current_date
          from videos v join stages s on s.id = v.stage_id where v.id = vid), 'a tracked live video sits on the last step';
  assert (select count(*) from events where video_id = vid) = 1;
  perform pg_temp.fails(format($q$select track_live(%L, 'short', 'Again', current_date, 'https://youtu.be/abc')$q$, ch), 'already in TSB Studio');
  assert (select count(*) from videos) = n + 1;
end $$;
reset role;
\i supabase/migrations/0018_views.sql
set role authenticated;
do $$
declare f uuid; d jsonb;
begin
  perform pg_temp.fails($q$select save_views('wrong', current_date, 100, '[]')$q$, 'Not allowed');
  perform save_views('k1', current_date - 1, 1000, '[{"source":"YT","post_id":"a","title":"One","url":"https://youtu.be/a","day":"2026-12-01","kind":"Video","views":50}]');
  -- The next morning: the total and the upload's views are replaced, a post with no count is left out.
  perform save_views('k1', current_date, 1500, '[{"source":"YT","post_id":"a","title":"One","url":"https://youtu.be/a","day":"2026-12-01","kind":"Video","views":80},
    {"source":"IG","post_id":"b","title":"Carousel","url":"https://instagram.com/p/b","day":"2026-12-02","kind":"Carousel","views":null}]');
  perform save_views('k1', current_date, null, '[]'); -- YouTube did not answer: yesterday's reading stays
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- the writer
  perform pg_temp.fails($q$select views_data()$q$, 'Only the PM or a co-founder');
  perform pg_temp.fails($q$select set_ig_month('2026-12', 5)$q$, 'Only the PM or a co-founder');
  perform pg_temp.fails($q$select add_view_folder('X')$q$, 'Only the PM or a co-founder');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- the PM
  perform pg_temp.fails($q$select add_view_folder(' ')$q$, 'needs a name');
  perform pg_temp.fails($q$select set_ig_month('December', 5)$q$, 'Pick a month');
  f := add_view_folder('Series');
  perform pg_temp.fails(format($q$select set_folder_item(%L, 'YT', 'nope', true)$q$, f), 'Upload not found');
  perform set_folder_item(f, 'YT', 'a', true);
  perform set_folder_item(f, 'YT', 'a', true); -- twice is harmless
  perform set_ig_month('2026-12', 9000);
  d := views_data();
  assert jsonb_array_length(d->'totals') = 2 and (d->'totals'->1->>'yt_total')::int = 1500, 'one reading a day, the newest kept';
  assert jsonb_array_length(d->'posts') = 1 and (d->'posts'->0->>'views')::int = 80, 'views are replaced, not added';
  assert (d->'months'->0->>'views')::int = 9000;
  assert jsonb_array_length(d->'folders'->0->'items') = 1;
  perform set_folder_item(f, 'YT', 'a', false);
  perform set_ig_month('2026-12', null);
  d := views_data();
  assert jsonb_array_length(d->'months') = 0 and jsonb_array_length(d->'folders'->0->'items') = 0;
  perform delete_view_folder(f);
  assert jsonb_array_length(views_data()->'folders') = 0;
end $$;
reset role;
\i supabase/migrations/0019_posts.sql
set role authenticated;
do $$
declare d jsonb; w uuid := (select id from members where role = 'writer' limit 1); e uuid := (select id from members where role = 'editor' limit 1);
begin
  perform save_views('k1', current_date, null, '[{"source":"IG","post_id":"c","title":"Carousel","url":"https://instagram.com/p/c","day":"2026-12-02","kind":"Carousel","views":null,"likes":40,"comments":7}]');
  perform save_views('k1', current_date, null, '[{"source":"IG","post_id":"c","title":"Carousel","url":"https://instagram.com/p/c","day":"2026-12-02","kind":"Carousel"},
    {"source":"YT","post_id":"a","title":"One","url":"https://youtu.be/a","day":"2026-12-01","kind":"Short"}]'); -- a reading without counts
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000004', false); -- not on the team
  perform pg_temp.fails($q$select posts_data()$q$, 'not a member');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- the writer
  perform pg_temp.fails(format($q$select set_credits('IG', 'c', '{"writer":"%s"}')$q$, w), 'Only the PM or a co-founder');
  perform pg_temp.fails($q$select views_data()$q$, 'Only the PM or a co-founder');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- the PM
  perform pg_temp.fails($q$select set_credits('IG', 'c', '{"writer":"00000000-0000-0000-0000-0000000000ff"}')$q$, 'Person not found');
  perform set_credits('IG', 'c', jsonb_build_object('writer', w, 'designer', e));
  perform set_credits('IG', 'c', jsonb_build_object('writer', e, 'designer', ''));
  assert jsonb_array_length(views_data()->'posts') = 1, 'the Views page gets only posts with a view count';
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- a member sees posts and people, not totals
  d := posts_data();
  assert jsonb_array_length(d->'posts') = 2 and not d ? 'totals';
  assert (select (x->>'likes')::int = 40 and (x->>'comments')::int = 7 from jsonb_array_elements(d->'posts') x where x->>'post_id' = 'c'), 'likes are kept';
  assert (select (x->>'views')::int = 80 and x->>'kind' = 'Short' from jsonb_array_elements(d->'posts') x where x->>'post_id' = 'a'), 'an empty reading keeps the last count';
  assert jsonb_array_length(d->'credits') = 1 and (d->'credits'->0->>'member_id')::uuid = e, 'credits are replaced, an empty job is cleared';
end $$;
reset role;
\i supabase/migrations/0020_onboarding.sql
set role authenticated;
do $$
declare t uuid; n int;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000004', false);
  perform pg_temp.fails($q$select guide_step('editor', 'job', 0)$q$, 'not a member');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- the editor
  perform guide_step('editor', 'job', 2);
  perform guide_step('editor', 'job', 0);
  assert (select misses from guide_steps where module = 'job') = 2, 'the first try counts';
  perform pg_temp.fails($q$select submit_test('editor', 'drive.google.com/x', '')$q$, 'must start with https://');
  perform submit_test('editor', 'https://drive.google.com/x', '');
  perform pg_temp.fails($q$select submit_test('editor', 'https://drive.google.com/y', '')$q$, 'already waiting');
  select id into t from guide_tests;
  perform pg_temp.fails(format('select review_test(%L, true, null)', t), 'Only the PM or a co-founder');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- the writer sees none of it
  select count(*) into n from guide_steps; assert n = 0;
  select count(*) into n from guide_tests; assert n = 0;
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- the PM sees all of it
  select count(*) into n from guide_steps; assert n = 1;
  perform pg_temp.fails(format('select review_test(%L, false, %L)', t, ' '), 'Write what to fix');
  perform review_test(t, false, 'Audio is low');
  perform pg_temp.fails(format('select review_test(%L, true, null)', t), 'already reviewed');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false);
  perform submit_test('editor', 'https://drive.google.com/y', 'fixed');
  assert (select count(*) from guide_tests where status = 'sent') = 1;
end $$;
reset role;
\i supabase/migrations/0021_hiring.sql
set role authenticated;
do $$
declare j uuid; c uuid; n int; o uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- the editor
  perform pg_temp.fails($q$select save_job(null, '{"title":"Editor"}')$q$, 'Only the PM or a co-founder');
  perform pg_temp.fails($q$select hire_admin()$q$, 'permission denied');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false); -- the PM
  perform pg_temp.fails($q$select save_job(null, '{"title":" "}')$q$, 'needs a title');
  j := save_job(null, '{"title":"Video editor","priority":"high","target":"2026-12-31"}');
  perform save_job(j, '{"title":"Video editor","team":"Edit","priority":"high","status":"open","target":""}');
  assert (select team = 'Edit' and target is null and kind = 'full_time' from hire_jobs where id = j);
  assert add_people(j, '[{"name":"A","email":"a@x.in","cv_url":"https://x.in/cv"},{"name":"B"},{"name":"A again","email":"A@x.in"}]') = 2, 'the same email is taken once';
  perform pg_temp.fails(format($q$select add_people(%L, '[{"name":"C","cv_url":"javascript:alert(1)"}]')$q$, j), 'must start with https://');
  perform pg_temp.fails(format($q$select add_people(%L, '[{"name":""}]')$q$, j), 'needs a name');
  select id into c from hire_people where name = 'B';
  perform pg_temp.fails(format($q$select update_person(%L, '{"name":"B","email":"a@x.in"}')$q$, c), 'has that email');
  perform update_person(c, '{"name":"B","rating":"4","phone":"1"}');
  perform pg_temp.fails(format($q$select move_person(%L, 'boss')$q$, c), 'Pick a stage');
  perform move_person(c, 'interview');
  perform move_person(c, 'interview'); -- twice is one move
  assert (select count(*) from hire_moves) = 1 and (select stage from hire_people where id = c) = 'interview';
  perform pg_temp.fails(format($q$select add_interview(%L, now(), null, 'meet.google.com/x')$q$, c), 'must start with https://');
  perform add_interview(c, now() + interval '1 day', null, 'https://meet.google.com/x');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- the editor reads nothing, in any table
  select count(*) into n from hire_jobs; assert n = 0, 'jobs are private';
  select count(*) into n from hire_people; assert n = 0, 'candidates are private';
  select count(*) into n from hire_moves; assert n = 0;
  select count(*) into n from hire_interviews; assert n = 0;
  perform pg_temp.fails(format('select move_person(%L, %L)', c, 'hired'), 'Only the PM or a co-founder');
  perform pg_temp.fails(format('select delete_person(%L)', c), 'Only the PM or a co-founder');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  perform delete_interview((select id from hire_interviews));
  perform delete_person(c);
  perform delete_job(j);
  assert (select count(*) from hire_people) = 0;
end $$;
reset role;
\i supabase/migrations/0022_hr_role.sql
\i supabase/migrations/0023_pages.sql
set role authenticated;
do $$
declare d jsonb;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  perform save_views('k1', current_date, null, '[{"source":"IG","post_id":"p1","title":"Other page","url":"https://instagram.com/reel/p1","day":"2026-12-02","kind":"Reel","views":900,"page":"aiupdate.in"}]');
  assert not exists (select 1 from jsonb_array_elements(views_data()->'posts') x where x->>'post_id' = 'p1'), 'the Views page is about the main brand only';
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  d := posts_data();
  assert (select x->>'page' = 'aiupdate.in' from jsonb_array_elements(d->'posts') x where x->>'post_id' = 'p1'), 'everyone sees the other pages';
  assert (select x->>'page' = 'theskilledbrains' from jsonb_array_elements(d->'posts') x where x->>'post_id' = 'c'), 'posts without a page are ours';
end $$;
reset role;
\i supabase/migrations/0024_hiring_system.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000007', 'hr@x.in');
insert into members (org_id, user_id, email, name, role) select id, '00000000-0000-0000-0000-000000000007', 'hr@x.in', 'Hema', 'hr' from orgs limit 1;
grant usage on schema public to anon;
set role authenticated;
do $$
declare j uuid; a uuid; b uuid; c uuid; k uuid; t hire_tests; got jsonb; n int; who uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000007', false); -- HR runs hiring
  j := save_job(null, '{"title":"Video editor"}');
  perform pg_temp.fails($q$select views_data()$q$, 'Only the PM or a co-founder'); -- and nothing else of the managers
  perform pg_temp.fails($q$select add_member('z@x.in', 'Z', 'editor')$q$, 'Only the PM');
  assert add_people(j, '[{"name":"A","email":"a@x.in"},{"name":"B","email":"b@x.in"}]') = 2, 'the old two-argument call still works';
  select id into a from hire_people where name = 'A'; select id into b from hire_people where name = 'B';
  select id into k from hire_bank where kind = 'assignment' and role = 'Video editor';
  assert k is not null, 'the bank starts with examples';
  perform pg_temp.fails(format('select send_test(array[%L]::uuid[], %L, null)', a, (select id from hire_bank where kind = 'question' limit 1)), 'Pick an assignment');
  got := send_test(array[a, b], k, current_date + 3);
  assert jsonb_array_length(got) = 2 and (select stage from hire_people where id = a) = 'assignment';
  assert send_test(array[a, b], k, null) = '[]', 'nobody gets two at once';
  select * into t from hire_tests where person_id = a;
  perform pg_temp.fails(format($q$select review_hire_test(%L, 4, '', 'interview')$q$, t.id), 'no work to review');
  perform set_config('test.uid', '', false); -- the candidate, not signed in
  assert open_test(t.token)->>'name' = 'A' and open_test(gen_random_uuid()) is null;
  perform pg_temp.fails(format($q$select hand_in_test(%L, 'drive.google.com/x', '')$q$, t.token), 'must start with https://');
  perform hand_in_test(t.token, 'https://drive.google.com/x', 'done');
  perform pg_temp.fails(format('select send_test(array[%L]::uuid[], %L, null)', b, k), 'Only the PM or a co-founder, or HR');
  select count(*) into n from hire_tests; assert n = 0, 'a visitor reads no table';
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- the editor sees none of it
  select count(*) into n from hire_tests; assert n = 0;
  select count(*) into n from hire_bank; assert n = 0;
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000007', false);
  perform pg_temp.fails(format($q$select review_hire_test(%L, 2, '', 'again')$q$, t.id), 'Write what to fix');
  perform review_hire_test(t.id, 2, 'Captions are late', 'again');
  assert (select status = 'sent' from hire_tests where id = t.id) and open_test(t.token)->>'fix' = 'Captions are late';
  perform hand_in_test(t.token, 'https://drive.google.com/y', '');
  perform review_hire_test(t.id, 4, null, 'interview');
  assert (select stage = 'interview' and rating = 4 from hire_people where id = a);
  perform pg_temp.fails(format($q$select hand_in_test(%L, 'https://x.in', '')$q$, t.token), 'already reviewed');
  perform record_work((select id from hire_tests where person_id = b), 'https://drive.google.com/b');
  perform review_hire_test((select id from hire_tests where person_id = b), 1, 'Too slow', 'rejected');
  perform keep_person(b, true);
  assert (select stage = 'rejected' and keep from hire_people where id = b);
  -- people who got the assignment before this tool existed
  assert add_people(j, '[{"name":"C","email":"c@x.in","work_url":"https://drive.google.com/c"},{"name":"D"}]', 'assignment', k) = 2;
  assert (select status from hire_tests x join hire_people h on h.id = x.person_id where h.name = 'C') = 'handed';
  assert (select status from hire_tests x join hire_people h on h.id = x.person_id where h.name = 'D') = 'sent';
  perform move_person((select id from hire_people where name = 'C'), 'rejected');
  assert (select status from hire_tests x join hire_people h on h.id = x.person_id where h.name = 'C') = 'failed', 'a rejected person leaves no open assignment';
  -- onto the team
  select id into c from hire_people where name = 'D';
  perform pg_temp.fails(format($q$select onboard_person(%L, 'editor')$q$, c), 'Add their email');
  perform pg_temp.fails(format($q$select onboard_person(%L, 'pm')$q$, a), 'Only the PM or a co-founder can give this role');
  who := onboard_person(a, 'editor');
  assert onboard_person(a, 'editor') = who, 'pressing twice adds one person';
  assert (select role = 'editor' and email = 'a@x.in' from members where id = who) and (select stage = 'hired' and member_id = who from hire_people where id = a);
  -- the apply page
  assert open_job(j) is null, 'closed until it is switched on';
  perform pg_temp.fails(format($q$select apply_job(%L, '{"name":"E","email":"e@x.in","cv_url":"https://x.in"}')$q$, j), 'closed');
  perform set_job_public(j, true);
  perform set_config('test.uid', '', false);
  assert open_job(j)->>'title' = 'Video editor';
  perform pg_temp.fails(format($q$select apply_job(%L, '{"name":"E","email":"e","cv_url":"https://x.in"}')$q$, j), 'valid email');
  perform pg_temp.fails(format($q$select apply_job(%L, '{"name":"E","email":"e@x.in"}')$q$, j), 'Add a link');
  perform pg_temp.fails(format($q$select apply_job(%L, '{"name":"E","email":"e@x.in","cv_url":"javascript:alert(1)"}')$q$, j), 'must start with https://');
  perform apply_job(j, '{"name":"E","email":"e@x.in","cv_url":"https://x.in"}');
  perform apply_job(j, '{"name":"E","email":"E@x.in","cv_url":"https://x.in"}');
  perform pg_temp.fails(format('select hire_move(null, %L, null)', 'hired'), 'permission denied');
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000007', false);
  assert (select count(*) from hire_people where name = 'E') = 1 and (select count(*) from notifications where body like 'New application%') = 1;
  perform pg_temp.fails(format($q$select save_bank(null, '{"kind":"assignment","title":"x","url":"ftp://x"}')$q$), 'must start with https://');
  perform delete_bank(save_bank(null, '{"kind":"question","title":"Why us?"}'));
end $$;
set role anon;
select set_config('test.uid', '', false);
select pg_temp.fails($q$select count(*) from hire_people$q$, 'permission denied');
select pg_temp.fails($q$select send_test('{}', null, null)$q$, 'permission denied');
select open_job(gen_random_uuid());
reset role;
\i supabase/migrations/0025_morning_plan.sql
delete from tasks;
set role authenticated;
do $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; e uuid; w uuid; i uuid; n int; got jsonb;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000007', false);
  perform pg_temp.fails(format('select open_plan(%L)', d), 'Only the PM or a co-founder'); -- HR does not plan the day
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
  select id into e from members where email = 'editor@x.in'; select id into w from members where email = 'writer@x.in';
  perform set_leave(e, null, null); perform set_leave(w, null, null);
  perform pg_temp.fails(format('select open_plan(%L)', d - 1), 'from today');
  perform pg_temp.fails($q$select save_routine(null, 'x', null, null, '{}')$q$, 'at least one day');
  perform save_routine(null, 'Check comments', null, 'editor', '{1,2,3,4,5,6,7}');
  perform save_routine(null, 'Back up footage', w, null, '{1,2,3,4,5,6,7}');
  perform save_routine(null, 'Another day', null, null, array[(extract(isodow from d)::int % 7) + 1]);
  perform open_plan(d); perform open_plan(d);
  assert (select count(*) from plan_items) = 2, 'drafted once, and only for its day';
  assert add_plan(d, array['One', ' ', 'Two', 'Three'], null, 'editor') = 3;
  assert (select max(c) - min(c) <= 1 and sum(c) = 4 from (select count(i.id) c from members m left join plan_items i on i.member_id = m.id
    where m.role::text in ('editor', 'senior_editor') group by m.id) x), 'shared evenly between the editors';
  assert (select count(*) from tasks) = 0, 'nobody gets a task before the plan is approved';
  select id into i from plan_items where title = 'Three'; perform set_plan_item(i, 'Three', null, true);
  perform pg_temp.fails(format('select send_plan(%L)', d), 'Choose a person for: Three');
  perform set_plan_item(i, 'Three', w, true);
  select id into i from plan_items where title = 'Check comments'; perform drop_plan_item(i); perform open_plan(d);
  assert (select count(*) from plan_items where title = 'Check comments' and status = 'draft') = 0, 'a removed one stays removed';
  got := send_plan(d);
  assert (select count(*) from tasks where due = d) = 4 and jsonb_array_length(got) >= 2;
  perform pg_temp.fails(format('select send_plan(%L)', d), 'nothing to send');
  perform set_leave(w, d, d + 3); perform open_plan(d + 1);
  assert (select member_id is null from plan_items where day = d + 1 and title = 'Back up footage'), 'a person on leave is not given work';
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false);
  select count(*) into n from plan_items; assert n = 0, 'the team does not see drafts';
  perform pg_temp.fails(format('select send_plan(%L)', d + 1), 'Only the PM or a co-founder');
end $$;
set role anon;
select pg_temp.fails($q$select cron_plan('wrong', current_date)$q$, 'Not allowed');
select cron_plan('k1', (now() at time zone 'Asia/Kolkata')::date);
reset role;
-- A stand-in for Supabase's file storage.
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text); alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated; grant insert on storage.objects to anon, authenticated;
\i supabase/migrations/0026_thumbs.sql
set role anon;
do $$
declare p text;
begin
  perform pg_temp.fails($q$select need_thumbs('wrong', array['c'])$q$, 'Not allowed');
  perform pg_temp.fails($q$select reserve_thumb('wrong', 'c')$q$, 'Not allowed');
  perform pg_temp.fails($q$select save_thumb('wrong', 'c')$q$, 'Not allowed');
  perform pg_temp.fails($q$insert into storage.objects values ('thumbs', 'ig/mine.webp')$q$, 'row-level security');
  assert need_thumbs('k1', array['c', 'p1']) = array['c', 'p1'];
  p := reserve_thumb('k1', 'c');
  insert into storage.objects values ('thumbs', p);
  perform pg_temp.fails(format($q$insert into storage.objects values ('other', %L)$q$, p), 'row-level security');
  assert 'c' = any(need_thumbs('k1', array['c'])), 'a reserved picture is not there yet';
  perform save_thumb('k1', p);
  assert need_thumbs('k1', array['c', 'p1']) = array['p1'], 'a stored picture is not fetched again';
  perform pg_temp.fails(format($q$insert into storage.objects values ('thumbs', %L)$q$, p), 'row-level security');
end $$;
reset role;
set role authenticated;
do $$
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  assert (select x->>'thumb' like 'ig/%.webp' from jsonb_array_elements(posts_data()->'posts') x where x->>'post_id' = 'c');
  assert (select x->>'thumb' is null from jsonb_array_elements(posts_data()->'posts') x where x->>'post_id' = 'p1');
  perform pg_temp.fails('select * from post_thumbs', 'permission denied');
end $$;
reset role;

\i supabase/migrations/0027_hiring_links.sql
set role authenticated;
do $$
declare j uuid; z uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000007', false); -- HR
  perform delete_bank(save_bank(null, '{"kind":"link","title":"Form","url":"https://x.in/form"}'));
  perform pg_temp.fails($q$select save_bank(null, '{"kind":"link","title":"Form"}')$q$, 'Put in the link');
  perform pg_temp.fails($q$select save_bank(null, '{"kind":"link","title":"Form","url":"javascript:alert(1)"}')$q$, 'must start with https://');
  perform pg_temp.fails($q$select save_bank(null, '{"kind":"other","title":"Form"}')$q$, 'Pick assignment, question or link');
  -- where a candidate came from
  j := save_job(null, '{"title":"Origin test","kind":"full_time","priority":"medium","status":"open"}');
  assert add_people(j, '[{"name":"Z","source":"Naukri.com","referred_by":" Kiran ","contacted_by":"Meena"}]') = 1;
  select id into z from hire_people where job_id = j;
  assert (select source = 'Naukri.com' and referred_by = 'Kiran' and contacted_by = 'Meena' from hire_people where id = z);
  perform update_person(z, '{"name":"Z","referred_by":"","contacted_by":"Asha"}');
  assert (select referred_by is null and contacted_by = 'Asha' from hire_people where id = z);
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false); -- a writer
  perform pg_temp.fails($q$select save_bank(null, '{"kind":"link","title":"Form","url":"https://x.in/form"}')$q$, 'can use hiring');
end $$;
reset role;
\i supabase/migrations/0028_read_at.sql
\i supabase/migrations/0029_read_at_fix.sql
set role authenticated;
do $$
begin
  perform pg_temp.fails($q$select claim_read('wrong')$q$, 'Not allowed');
  assert claim_read('k1'), 'never read: the first page that asks starts a reading';
  assert not claim_read('k1'), 'a second page at the same moment does not';
  perform save_views('k1', current_date, null, '[]'); -- nothing answered
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
  assert (posts_data()->>'read_at')::timestamptz < now() - interval '1 hour', 'an empty reading is not a reading';
  perform save_views('k1', current_date, null, '[{"source":"YT","post_id":"a","title":"One","url":"https://youtu.be/a","day":"2026-12-01","kind":"Short","views":90}]');
  assert (posts_data()->>'read_at')::timestamptz > now() - interval '1 minute', 'a reading notes its time';
  assert not claim_read('k1'), 'fresh numbers are not read again';
  perform pg_temp.fails('select * from post_read', 'permission denied');
end $$;
reset role;
\i supabase/migrations/0030_idea_angle.sql
set role authenticated;
do $$
declare ch uuid;
begin
  perform set_config('test.uid', '00000000-0000-0000-0000-000000000003', false); -- editor
  select id into ch from channels limit 1;
  perform add_idea(ch, 'short', 'With an angle', '', ' Myth ');
  assert (select angle = 'Myth' from ideas where title = 'With an angle'), 'the angle is saved, trimmed';
  perform add_idea(ch, 'short', 'Old call', '');
  assert (select angle is null from ideas where title = 'Old call'), 'the four-argument call still works';
  perform pg_temp.fails(format($q$select add_idea(%L, 'short', 'Long', '', repeat('x', 41))$q$, ch), 'check');
end $$;
reset role;
select 'ALL GATE TESTS PASSED' as result;
