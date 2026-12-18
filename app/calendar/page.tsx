import Link from "next/link";
import { Suspense } from "react";
import { admin, pipeline, session, today, when, type Video } from "@/lib/supabase";
import { apifyCredit } from "@/lib/instagram";
import { monthGrid, shiftMonth } from "@/lib/month";
import { JOBS, jobName, peopleOf, short, type Job } from "@/lib/pieces";
import { MAIN, isMain } from "@/lib/pages";
import { livePosts } from "@/lib/posts";
import { group, type Group } from "@/lib/rank";
import type { Upload } from "@/lib/youtube";
import { planOnDay, setCredits, trackLive } from "../actions";
import { Go } from "../go";
import { Live } from "../leaderboard/live";
import { Picture } from "../picture";
import { PlanDay } from "./plan";
import { Alert, Shell, Tell } from "../ui";

const SHOWS = [["", "All"], ["yt", "YouTube"], ["ig", "Instagram"], ["carousel", "Carousels"], ["planned", "Planned"], ["live", "Live"]] as const;
const MAX = 2; // cards a day shows before "+N more": each has its picture
// Filled: it is out. Outlined: it is still a plan.
const LIVE = "bg-emerald-100 text-emerald-900";
const CAROUSEL = "bg-violet-100 text-violet-900";
const PLAN_LONG = "border-[1.5px] border-dashed border-amber-500 bg-amber-50 text-amber-950";
const PLAN_SHORT = "border-[1.5px] border-dashed border-sky-500 bg-sky-50 text-sky-950";

/** Managers only: a warning when the Apify credit that pays for the Instagram numbers is nearly used. Asked apart, so the calendar never waits for Apify. */
async function Credit() {
  const credit = await apifyCredit();
  if (!credit || credit.used < 0.8 * credit.max) return null;
  return (
    <p className="mt-2 text-sm font-semibold text-amber-700">
      Instagram cards: ${credit.used.toFixed(2)} of the ${credit.max} Apify credit is used this month. The cards stop updating when it runs out; it starts again after {new Date(`${credit.resets}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}.
    </p>
  );
}

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string; show?: string; error?: string }> }) {
  const { sb, me } = await session();
  const sp = await searchParams;
  const [p, { posts: every, credits, readAt }, ch] = await Promise.all([pipeline(sb), livePosts(sb), sb.from("channels").select("id, name").order("name")]);
  const channels = ch.data ?? [];
  // The calendar is The Skilled Brains' own plan. The other pages show on the Leaderboard.
  const posts = every.filter(isMain);
  // One piece is one card, by the same rule as the Leaderboard (lib/rank.ts): a video we track is our own card, anything else live is a card of its own.
  const groups = group(posts, p.videos);
  const live = groups.filter((g) => !g.video);
  const outOf = new Map(groups.flatMap((g) => (g.video ? [[g.video.id, g] as const] : [])));
  /** What is out of a video we track. Nothing until it reaches its last step. */
  const out = (v: Video) => (p.live(v) ? outOf.get(v.id)?.parts ?? [] : []);
  /** The day a video is shown on: the day it really went out once it is live, as on the Leaderboard; its planned day before that. */
  const dayOf = (v: Video) => (out(v).length ? outOf.get(v.id)!.day : v.planned_publish);

  const start = today();
  // One month at a time, as in Google Calendar: ?m=2026-12, this month when absent or unreadable.
  const month = sp.m && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m) ? sp.m : start.slice(0, 7);
  const days = monthGrid(month);
  const soon = new Date(`${start}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 7);
  const weekAhead = soon.toISOString().slice(0, 10);
  // ?show= narrows the cards. A Short is on Instagram too; "Planned" is our own videos that are not out yet.
  const show = SHOWS.some(([k]) => k === sp.show) ? sp.show! : "";
  const wantVideo = (v: Video) => show === "" || show === "yt" || (show === "ig" && v.kind === "short") || (show === "planned" && !p.live(v)) || (show === "live" && p.live(v));
  const wantLive = (g: Group) => show === "" || show === "live" || (show === "yt" && g.parts[0].on === "YT") || (show === "ig" && g.parts.some((u) => u.on === "IG")) || (show === "carousel" && g.parts[0].kind === "Carousel");
  const href = (m: string, s: string) => `/calendar?m=${m}${s ? `&show=${s}` : ""}`;
  // Mirrors create_video() in the database: the project manager, a co-founder or the writer.
  const canPlan = (admin(me) || me.role === "writer") && channels.length > 0;

  // Noon UTC keeps the date stable when it is formatted for India.
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
  const longDay = (iso: string) => part(iso, { weekday: "long", day: "numeric", month: "long" });
  const lateOnes = p.videos.filter(p.late);
  const card = "block w-full cursor-pointer rounded-xl px-2 py-1.5 text-left text-xs leading-snug transition-transform active:scale-[0.98]";
  const pop = "m-auto w-[min(92vw,28rem)] rounded-3xl border border-slate-200 bg-white p-6 text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40";
  const small = "btn-plain min-h-10 px-4 py-2 text-sm";
  const badge = (on: string) => <span key={on} className={`shrink-0 rounded px-1 text-[10px] font-bold text-white ${on === "YT" ? "bg-red-600" : "bg-pink-600"}`}>{on}</span>;
  const close = (id: string) => <button type="button" popoverTarget={id} popoverTargetAction="hide" className="btn-plain">Close</button>;
  // One channel: nothing to choose, so the field is not shown.
  const channelField = (id: string) => channels.length === 1
    ? <input type="hidden" name="channel" value={channels[0].id} />
    : <div><label htmlFor={id}>Channel</label><select id={id} name="channel">{channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>;

  const person = (id?: string | null) => p.members.find((m) => m.id === id)?.name;
  const views = (us: Upload[]) => (us.some((u) => u.views !== undefined) ? us.reduce((n, u) => n + (u.views ?? 0), 0) : undefined);
  /** What a card says in one glance: views, or likes for a carousel, which has no public view count. */
  const score = (us: Upload[]) => {
    const n = views(us), likes = us.find((u) => u.likes !== undefined)?.likes;
    return n !== undefined ? `${short(n)} views` : likes !== undefined ? `${short(likes)} likes` : undefined;
  };
  const Counts = ({ us }: { us: Upload[] }) => (
    <dl className="mt-4 grid gap-2">
      {us.map((u) => (
        <div key={u.on + u.id} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2.5">
          <dt className="flex items-center gap-1.5 font-semibold">{badge(u.on)}{u.kind === "Video" ? "Video" : u.kind}</dt>
          <dd className="ml-auto text-right">
            {u.views !== undefined ? <><b className="num text-xl">{u.views.toLocaleString("en-IN")}</b> views</> : u.on === "IG" && (u.kind === "Carousel" || u.kind === "Post") ? <span className="text-slate-500">Instagram shows no views here</span> : <span className="text-slate-500">Views not read yet</span>}
            {(u.likes !== undefined || u.comments !== undefined) && <span className="block text-xs text-slate-500">{[u.likes !== undefined && `${u.likes.toLocaleString("en-IN")} likes`, u.comments !== undefined && `${u.comments.toLocaleString("en-IN")} comments`].filter(Boolean).join(" · ")}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
  // Script, camera and edit for a video; script and maker for a carousel.
  const jobsOf = (kind: string): Job[] => (kind === "Carousel" || kind === "Post" ? ["designer", "writer"] : ["writer", "presenter", "editor"]);
  const Who = ({ kind, ids }: { kind: string; ids: Partial<Record<Job, string | null>> }) => (
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
      {JOBS.filter((j) => jobsOf(kind).includes(j) || ids[j]).map((j) => (
        <div key={j}><dt className="text-xs font-semibold text-slate-500">{jobName(j, kind)}</dt><dd className="font-bold">{person(ids[j]) ?? <span className="font-medium text-slate-400">Not added</span>}</dd></div>
      ))}
    </dl>
  );

  // One card and its pop-up. The pop-up is the browser's own popover: it opens in the middle and closes on Esc or a tap outside, with no script.
  const Card = ({ id, title, on, label, tone, day, stat, info, note, pic, children }: { pic?: Upload; id: string; title: string; on: string[]; label: string; tone: string; day: string | null; stat?: string; info?: React.ReactNode; note?: string; children: React.ReactNode }) => (
    <li className="min-w-0">
      <button type="button" popoverTarget={id} title={title} className={`${card} ${tone} ${pic ? "overflow-hidden p-0!" : ""}`}>
        {pic && <Picture u={pic} className={`w-full ${pic.on === "YT" && pic.kind !== "Short" ? "aspect-video" : "aspect-square"}`} />}
        <span className={pic ? "block px-2 py-1.5" : "block"}>
        <span className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">{title}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[10px] opacity-80">{on.map(badge)}<span className="truncate">{label}</span></span>
        {stat && <span className="mt-0.5 block text-sm font-bold">{stat}</span>}
        </span>
      </button>
      <div id={id} popover="auto" className={pop}>
        {pic && <Picture u={pic} className={`mb-4 rounded-2xl ${pic.on === "YT" && pic.kind !== "Short" ? "aspect-video w-full" : "mx-auto aspect-4/5 w-48"}`} />}
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{on.map(badge)}{label}</p>
        <h2 className="mt-2 [overflow-wrap:anywhere]">{title}</h2>
        {day && <p className="muted mt-1">{longDay(day)}</p>}
        {info}
        {note && <p className="muted mt-3">{note}</p>}
        <div className="mt-5 flex flex-wrap gap-2">{children}{close(id)}</div>
      </div>
    </li>
  );

  // A Short is cross-posted as a Reel, so it is on both; a long video is YouTube only. `at` keeps the pop-up id unique when a late video is also shown on its day.
  const Item = ({ v, at }: { v: Video; at: string }) => {
    const us = out(v);
    return (
    <Card id={`${at}-${v.id}`} title={v.title} on={v.kind === "long" ? ["YT"] : ["YT", "IG"]} label={`${v.kind === "long" ? "Long video" : "Short"} · ${p.stageOf.get(v.stage_id)!.name}`}
      tone={p.live(v) ? LIVE : v.kind === "long" ? PLAN_LONG : PLAN_SHORT} day={dayOf(v)} stat={score(us)} pic={us.find((u) => u.pic)}
      info={<>{!!us.length && <Counts us={us} />}<Who kind={v.kind} ids={{ writer: v.writer_id, presenter: v.presenter_id, editor: v.editor_id, designer: v.designer_id }} /></>}
      note={p.live(v) ? "Published. The video page has the links and full history." : "Planned publish date. The video page has the links and full history."}>
      <Link href={`/videos/${v.id}`} className="btn">Open video page</Link>
      {us.map((u) => <a key={u.on + u.id} href={u.url} target="_blank" rel="noreferrer" className="btn-plain">{u.on === "YT" ? "YouTube" : "Instagram"}</a>)}
    </Card>
    );
  };

  // Live, and made outside the tool. A super admin can say who made it, or take a YouTube upload in with one tap.
  const LiveCard = ({ g }: { g: Group }) => {
    const both = g.parts, u = both[0];
    const ids = both.map((x) => peopleOf(x, p.videos, credits)).find((x) => Object.keys(x).length) ?? {};
    return (
    <Card id={`live-${u.id}`} title={u.title} on={[...new Set(both.map((x) => x.on))]} label={`${u.kind} · Live`} tone={u.kind === "Carousel" ? CAROUSEL : LIVE} day={g.day} stat={score(both)} pic={both.find((x) => x.pic)}
      info={<>
        <Counts us={both} />
        <Who kind={u.kind} ids={ids} />
        {admin(me) && (
          <details className="mt-4 rounded-2xl border border-slate-200 p-3">
            <summary className="cursor-pointer font-bold">{Object.keys(ids).length ? "Change the people" : "Add who made it"}</summary>
            <form action={setCredits} className="mt-3 grid gap-3">
              <input type="hidden" name="m" value={month} />
              {both.map((x) => <input key={x.on + x.id} type="hidden" name="post" value={`${x.on}:${x.id}`} />)}
              {jobsOf(u.kind).map((j) => (
                <div key={j}>
                  <label htmlFor={`${j}-${u.id}`}>{jobName(j, u.kind)}</label>
                  <select id={`${j}-${u.id}`} name={j} defaultValue={ids[j] ?? ""}><option value="">Not added</option>{p.members.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                </div>
              ))}
              <Go className="btn-plain">Save people</Go>
            </form>
          </details>
        )}
      </>}>
      <a href={u.url} target="_blank" rel="noreferrer" className="btn">Open on {u.on === "YT" ? "YouTube" : "Instagram"}</a>
      {both.slice(1).map((x) => <a key={x.on + x.id} href={x.url} target="_blank" rel="noreferrer" className="btn-plain">Open on {x.on === "YT" ? "YouTube" : "Instagram"}</a>)}
      {admin(me) && u.on === "YT" && channels.length > 0 && (
        <form action={trackLive} className="flex flex-wrap items-end gap-2">
          {channelField(`lc-${u.id}`)}
          <input type="hidden" name="kind" value={u.kind === "Short" ? "short" : "long"} />
          <input type="hidden" name="title" value={u.title} />
          <input type="hidden" name="day" value={u.day} />
          <input type="hidden" name="url" value={u.url} />
          <Go className="btn-plain">Add to TSB Studio</Go>
        </form>
      )}
    </Card>
    );
  };

  // The month in one line.
  const monthVideos = p.videos.filter((v) => dayOf(v)?.startsWith(month));
  const monthLive = live.filter((g) => g.day.startsWith(month));
  const monthPosts = posts.filter((u) => u.day.startsWith(month));
  const sums = [
    ["Live", String(monthVideos.filter(p.live).length + monthLive.length)], ["Planned", String(monthVideos.filter((v) => !p.live(v)).length)],
    ["Carousels", String(monthPosts.filter((u) => u.kind === "Carousel").length)], ["Views so far of this month’s posts", short(views(monthPosts) ?? 0)],
  ];

  return (
    <Shell me={me} wide>
      <Live />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Calendar</h1>
        <Link href="/ideas" className={small}>Idea bank: plan from ideas</Link>
      </div>
      <p className="muted mt-1">One month at a time, YouTube and Instagram together. Tap a card to see its views and who made it{canPlan ? ", or + on a day to plan a video" : ""}. The Skilled Brains only: the other pages are on the Leaderboard.{readAt && ` Numbers read ${when(readAt)}.`}</p>
      <Alert error={sp.error} />
      {admin(me) && <Suspense><Credit /></Suspense>}
      {!!lateOnes.length && (
        <section className="card mt-4 border-red-300 bg-red-50">
          <h2 className="text-red-800">Late ({lateOnes.length})</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{lateOnes.map((v) => <Item key={v.id} v={v} at="late" />)}</ul>
        </section>
      )}
      <nav className="mt-4 flex flex-wrap items-center gap-2" aria-label="Month">
        <Link href={href(shiftMonth(month, -1), show)} className={small} aria-label="Previous month">‹</Link>
        <Link href={href(shiftMonth(month, 1), show)} className={small} aria-label="Next month">›</Link>
        <h2 className="mx-2">{part(`${month}-01`, { month: "long", year: "numeric" })}</h2>
        {month !== start.slice(0, 7) && <Link href={href(start.slice(0, 7), show)} className={small}>Today</Link>}
      </nav>
      <nav className="mt-3 flex flex-wrap gap-2" aria-label="Show">
        {SHOWS.map(([k, name]) => (
          <Link key={k} href={href(month, k)} aria-current={k === show ? "true" : undefined} className={`chip ${k === show ? "bg-indigo-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{name}</Link>
        ))}
      </nav>
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {sums.map(([k, n]) => <div key={k} className="rounded-2xl border border-slate-200 bg-white px-4 py-3"><dt className="text-xs font-semibold text-slate-500">{k}</dt><dd className="num mt-1.5 text-2xl">{n}</dd>
          {/* The same sum, post by post: the Leaderboard's "This month" for our page. */}
          {k.startsWith("Views") && month === start.slice(0, 7) && <dd><Link href={`/leaderboard?p=m&pg=${MAIN}`} className="text-xs font-semibold text-slate-500 underline hover:text-slate-900">See them ranked</Link></dd>}
        </div>)}
      </dl>
      <ul aria-label="Colours" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
        {[["Live video", LIVE], ["Live carousel", CAROUSEL], ["Planned long video", PLAN_LONG], ["Planned Short", PLAN_SHORT]].map(([k, tone]) => <li key={k} className="flex items-center gap-1.5"><span aria-hidden className={`h-3.5 w-5 rounded ${tone}`} />{k}</li>)}
      </ul>
      <div className="mt-3 hidden grid-cols-7 text-center text-xs font-semibold text-slate-500 sm:grid">
        {days.slice(0, 7).map((d) => <span key={d}>{part(d, { weekday: "short" })}</span>)}
      </div>
      {/* A phone gets a list of this month's days, without the empty ones that are over or filtered out; a wider screen gets the month grid with the neighbouring days greyed. */}
      <ol className="mt-1 grid gap-2 sm:grid-cols-7 sm:gap-px sm:overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-slate-200">
        {days.map((d) => {
          const here = p.videos.filter((v) => dayOf(v) === d);
          const cards = [...here.filter(wantVideo).map((v) => <Item key={v.id} v={v} at="day" />), ...live.filter((g) => g.day === d && wantLive(g)).map((g) => <LiveCard key={g.id} g={g} />)];
          const out = !d.startsWith(month);
          // Only the coming week is flagged; a month of warnings is noise.
          const noLong = d >= start && d < weekAhead && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`flex min-w-0 gap-3 p-2 max-sm:rounded-2xl max-sm:border max-sm:border-slate-200 sm:min-h-32 sm:flex-col sm:gap-1 ${out ? "bg-slate-50 max-sm:hidden" : "bg-white"} ${!cards.length && (d < start || show) ? "max-sm:hidden" : ""}`}>
              <div className="flex w-24 shrink-0 items-start justify-between gap-1 sm:w-auto sm:items-center">
                <p className="text-xs font-semibold text-slate-500">
                  <span className="sm:hidden">{part(d, { weekday: "short" })} </span>
                  <span className={`text-sm ${d === start ? "rounded-full bg-indigo-600 px-2 py-0.5 text-white" : out ? "" : "text-slate-900"}`}>{out || d.endsWith("-01") ? part(d, { day: "numeric", month: "short" }) : Number(d.slice(8))}</span>
                </p>
                {canPlan && d >= start && <PlanDay day={d} label={longDay(d)} />}
              </div>
              <div className="min-w-0 flex-1">
                {!!cards.length && <ul className="space-y-1">{cards.slice(0, MAX)}</ul>}
                {cards.length > MAX && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-600">+{cards.length - MAX} more</summary>
                    <ul className="mt-1 space-y-1">{cards.slice(MAX)}</ul>
                  </details>
                )}
                {noLong && <p className="text-xs text-amber-700">No long video</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {/* One window for the whole month: the + of a day opens it with that day filled in (plan.tsx). */}
      {canPlan && (
        <div id="new-day" popover="auto" className={pop}>
          <h2>Plan a video</h2>
          <p className="muted mt-1"><span id="new-day-name" />. People and links can be added later on the video page.</p>
          <form action={planOnDay} className="mt-4 grid gap-3">
            <input type="hidden" name="planned" />
            {channelField("nc")}
            <div><label htmlFor="nt">Working title</label><input id="nt" name="title" required /></div>
            <div><label htmlFor="nk">Type</label><select id="nk" name="kind"><option value="long">Long video</option><option value="short">Short</option></select></div>
            {admin(me) && <Tell who="the team" phone={false} />}
            <div className="mt-2 flex flex-wrap gap-2"><Go className="btn">Add to plan</Go>{close("new-day")}</div>
          </form>
        </div>
      )}
    </Shell>
  );
}
