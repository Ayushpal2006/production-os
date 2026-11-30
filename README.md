# TSB Studio (repo: production-os)

Internal tool that runs a YouTube production team: every video moves through fixed stages, each stage has an owner and a checklist, and a checker can send work back to the stage where the mistake was made. Built first for The Skilled Brains; the database already separates organisations and channels.

Status: version 0.1. The database rules are tested (`supabase/test.sql`). The screens were run against a live Supabase project on 2026-11-30: sign-in by email link, team setup, new video, hand-over, a blocked gate, a rejection and the log all worked.

## What version 0.1 does

| Screen | What it shows |
|---|---|
| My work (`/`) | Videos waiting on you, notices, four team-health numbers |
| Board (`/board`) | Every video as a card in the column of its step, long videos and Shorts |
| Video (`/videos/<id>`) | Stage, owner, links, human edit minutes, the stage checklist, "send back" form at check stages, rejection records, full history |
| Calendar (`/calendar`) | Next 28 days by planned publish date, overdue list, days with no long video marked |
| New video (`/videos/new`) | PM or writer adds a video and assigns people |
| Sent back (`/rejections`) | Error log, repeat-error warnings (3 of the same kind by one person in 30 days), escaped-gate flag |
| Team (`/team`) | PM adds people, changes name or role, removes people with no work on record |

Not built yet: shoot and edit calendars, scorecards and reports, email alerts, YouTube analytics, editing the stages and checklists from the screen (they are seeded in SQL).

## How the rules are enforced

All writes go through database functions in `supabase/migrations/0001_init.sql`. The browser has read-only access, limited to its own organisation.

- `advance`: only the stage owner or the PM; every checklist line ticked; the stage's required field filled (script link, footage link, edit minutes, review link, publish date).
- `reject`: only at a check stage; needs the origin stage, exact issue, expected fix and a deadline. The record goes against the person who owned the origin stage. Broken SOP and technical failure are logged against nobody.
- `move_date`: PM only; counts every change of publish date.
- Rejection records are visible to the person concerned, whoever raised it, the PM and leads.

## Set up

1. Create a project at supabase.com (free plan).
2. In the Supabase SQL editor, run `supabase/migrations/0001_init.sql`, then `0002_manage.sql`, `0003_simple_flow.sql`, `0004_senior_editor.sql`, `0005_live_link.sql`, `0006_join_requests.sql`, `0007_step_due.sql`, `0008_calendar.sql` and `0009_scale.sql`, in that order.
3. Authentication → Providers: enable Google (needs a Google Cloud OAuth client; add the Supabase callback URL it shows you). Email sign-in links work without this.
4. Authentication → URL configuration: add your site URL and `<site>/auth/callback`.
5. Copy `.env.example` to `.env.local` and fill in the project URL and anon key.
6. `npm install && npm run dev`, open http://localhost:3000, sign in. The first person creates the team and becomes PM; then add everyone on the Team page.
7. Deploy on Vercel with the same two environment variables.

## Check the database rules

Needs a local Postgres. Never run this against the real project: it creates stub `auth` objects.

```
createdb pos_test && psql -q -v ON_ERROR_STOP=1 -d pos_test -f supabase/test.sql; dropdb pos_test
```

It should end with `ALL GATE TESTS PASSED`.

## Known limits

- One organisation per user and one channel per screen. The tables support more; the screens do not yet.
- The PM can move any video on behalf of its owner. The history records who clicked.
- A checklist tick is the person's own statement. The tool records it; it cannot verify it.
