# TSB Studio (repo: production-os)

Internal tool that runs a YouTube production team: every video moves through fixed stages, each stage has an owner and a checklist, and a checker can send work back to the stage where the mistake was made. Built first for The Skilled Brains; the database already separates organisations and channels.

Status: version 1.0, ready for the team (2026-12-01). Live at https://production-os-blush.vercel.app. Database rules are tested (`supabase/test.sql`, migrations 0001 to 0021). On 2026-12-01 one long video was taken through every step on the live site. Not yet checked: install and notifications on a real phone, the automatic morning run, the Monday summary.

## What it does

| Screen | What it shows |
|---|---|
| My work (`/`) | Today: what is urgent, sent back, undated or due by today. Later: the rest, folded. Notices, four team-health numbers |
| Board (`/board`) | Every video as a card in the column of its step, long videos and Shorts |
| Video (`/videos/<id>`) | Stage, owner, links, human edit minutes, the stage checklist, "send back" form at check stages, rejection records, full history |
| Calendar (`/calendar`) | One calendar for YouTube and Instagram: small cards marked "Long video · YT" or "Short · YT + IG" (a Short is also a Reel); a card opens the video page with people, links and history. Last 14 and next 28 days by planned publish date, overdue list, days with no long video marked. The YouTube tab also shows what is already live, read from the public channel feed (`lib/youtube.ts`), and Instagram posts (Reel, Carousel, Post) once `INSTAGRAM_TOKEN` is set (`lib/instagram.ts`) |
| New video (`/videos/new`) | PM or writer adds a video and assigns people |
| Sent back (`/rejections`) | Error log, repeat-error warnings (3 of the same kind by one person in 30 days), escaped-gate flag |
| Team (`/team`) | PM adds people, changes name or role, removes people with no work on record |

Added after version 0.1:

| Screen or job | What it does |
|---|---|
| Step due dates | Each step is due a set number of days before the publish date (Settings, project manager) |
| Alerts | Google Calendar invite per step, phone notification when a video reaches you, one morning message with all of today's work and a count of what can wait (`/api/cron`, 9:00 IST), one end-of-day line to the project manager (`/api/cron/evening`, 7:00 pm), Monday summary to the project manager |
| Idea bank (`/ideas`) | Anyone drops an idea; a date turns it into a video |
| Scorecard (`/score`), My role (`/me`) | Steps finished, on time, days per step, sent back; worked out from hand-overs |
| Learn your role (`/guide`) | The SOPs as modules per role that open one after another, then a first real piece of work with a checklist. The Team page shows who finished; `/guide/review` (managers) shows progress, wrong answers and work to review |
| Leaderboard (`/leaderboard`) | Everyone, full window. Picture first: our eight pages with their logos and views (tap one to see only that page), then long videos, Reels and Shorts by views, carousels by likes; 7 days, 30 days, all time. A Short and its Reel count as one. `?tv=1` is the office screen |
| Today's plan (`/plan`) | Project manager and co-founders. Each morning: type or approve tasks, share them evenly among a role or everyone, change who does what, send. Repeating tasks fill in by themselves |
| Hiring (`/hiring`, also `/hire`) | Project manager, co-founders and HR, full window. Roles with a public apply link, board from Applied to Hired, Review work (score, then interview, offer, fix or reject), Bank of assignments and interview questions, paste from a Google Sheet, Add to the team |
| Public pages | `/apply/<role>` and `/assignment/<private link>` work without sign-in |
| Welcome tour | Points at the real controls one at a time and blurs the rest |
| Repurpose | A Short can link the long video it is cut from |
| Settings (`/settings`) | Calendar and phone notification switches, install as an app |
| Leave | A person (My role) or the project manager (Team) sets leave dates. During leave: no invite, notification or email; an "On leave" tag in pickers and on cards; My work lists videos stuck with someone on leave, each with a "Give it to" picker |
| Urgent | The project manager or a co-founder marks a video urgent: red tag, first in every list, alert and email marked URGENT |
| Tasks | Work that is not a video: a title, a person, an optional due date and an urgent tick. The project manager and co-founders give them to anyone; anyone can add one for themselves. Shown under "Do these now"; urgent or due tasks are in the morning message |
| Notify ticks | A super admin who adds a task, a video, a calendar plan or a plan change ticks "Phone notification" and "Email" to choose how people hear about it. An urgent or sent-back video is always emailed |
| Views (`/views`) | Project manager and co-founders only. Total views for a month or any date range, YouTube + Instagram. YouTube: the channel's public view total, read every morning with `YOUTUBE_API_KEY` (public data, no channel login); a period is the difference between two readings, so history starts on the first reading. Instagram: plays of Reels posted in the period, or a month figure typed in from Insights. Folders group uploads and show their all-time views together |
| Look and feel | Frosted bars, icon tab bar on phones, green banner after a save, red banner on failure, skeleton shapes while loading, an error screen with Try again, a bell with unread notices |

Not built yet: editing the step list and checklists from the screen, a channel switcher, a tour inside the video page.

## How the rules are enforced

Since migration 0014 a co-founder (`lead`) has every power of the project manager: wherever a rule below says PM, read "PM or co-founder". Alerts still go to project managers only.

All writes go through database functions in `supabase/migrations/0001_init.sql`. The browser has read-only access, limited to its own organisation.

- `advance`: only the stage owner or the PM; every checklist line ticked; the stage's required field filled (script link, footage link, edit minutes, review link, publish date).
- `reject`: only at a check stage; needs the origin stage, exact issue, expected fix and a deadline. The record goes against the person who owned the origin stage. Broken SOP and technical failure are logged against nobody.
- `move_date`: PM only; counts every change of publish date.
- Rejection records are visible to the person concerned, whoever raised it, the PM and leads.

## Set up

1. Create a project at supabase.com (free plan).
2. In the Supabase SQL editor, run `supabase/migrations/0001_init.sql`, then `0002_manage.sql`, `0003_simple_flow.sql`, `0004_senior_editor.sql`, `0005_live_link.sql`, `0006_join_requests.sql`, `0007_step_due.sql`, `0008_calendar.sql`, `0009_scale.sql`, `0010_guide_source.sql` , `0011_video_code.sql`, `0012_one_date.sql`, `0013_leave_urgent_tasks.sql`, `0014_cofounder_admin.sql`, `0015_cron_tasks.sql`, `0016_shorts_same_steps.sql`, `0017_track_live.sql`, `0018_views.sql`, `0019_posts.sql`, `0020_onboarding.sql` `0021_hiring.sql`, `0022_hr_role.sql` (run this one alone, before the next), `0023_pages.sql`, `0024_hiring_system.sql`, `0025_morning_plan.sql`, `0026_thumbs.sql` and `0027_hiring_links.sql`, in that order.

New posts show by themselves. YouTube calls `/api/hook/youtube` the moment a video is out (the morning job renews this each day). Apify calls `/api/hook/instagram` when a reading of Instagram has finished: in Apify, Post Scraper > Integrations > HTTP webhook, event "Run succeeded". Instagram pictures are copied into the public Supabase storage bucket `thumbs`.

A new page or YouTube channel: add it in `lib/pages.ts` and its logo as `public/pages/<instagram handle>.webp`.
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
