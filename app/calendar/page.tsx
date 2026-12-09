import Link from "next/link";
import { admin, pipeline, session, today, type Video } from "@/lib/supabase";
import { apifyCredit, posts, sameTitle } from "@/lib/instagram";
import { monthGrid, shiftMonth } from "@/lib/month";
import { uploads, type Upload } from "@/lib/youtube";
import { planOnDay, trackLive } from "../actions";
import { Go } from "../go";
import { Alert, Shell, Tell } from "../ui";

const SHOWS = [["", "All"], ["yt", "YouTube"], ["ig", "Instagram"], ["planned", "Planned"], ["live", "Live"]] as const;
const MAX = 3; // cards a day shows before "+N more"
/** A live upload; a Short carries its Reel in `also`, so the pair is one card. */
type Live = Upload & { also?: Upload };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string; show?: string; error?: string }> }) {
  const { sb, me } = await session();
  const sp = await searchParams;
  const [p, yt, ig, credit, ch] = await Promise.all([pipeline(sb), uploads(), posts(), apifyCredit(), sb.from("channels").select("id, name").order("name")]);
  const channels = ch.data ?? [];
  // Already live on YouTube. One we track with its live link is shown once, as our own card.
  const ytNew = yt.filter((u) => !p.videos.some((v) => v.live_url?.includes(u.id)));
  // A live Instagram post with the title of a video we track is the same piece: our own card already says "YT + IG".
  const igNew = (ig ?? []).filter((u) => !p.videos.some((v) => sameTitle(v.title, u.title)));
  const paired: Live[] = ytNew.map((u) => ({ ...u, also: u.kind === "Short" ? igNew.find((r) => r.kind === "Reel" && sameTitle(r.title, u.title)) : undefined }));
  const taken = new Set(paired.map((u) => u.also?.id));
  const live: Live[] = [...paired, ...igNew.filter((r) => !taken.has(r.id))];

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
  const wantLive = (u: Live) => show === "" || show === "live" || (show === "yt" && u.on === "YT") || (show === "ig" && (u.on === "IG" || !!u.also));
  const href = (m: string, s: string) => `/calendar?m=${m}${s ? `&show=${s}` : ""}`;
  // Mirrors create_video() in the database: the project manager, a co-founder or the writer.
  const canPlan = (admin(me) || me.role === "writer") && channels.length > 0;

  // Noon UTC keeps the date stable when it is formatted for India.
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
  const longDay = (iso: string) => part(iso, { weekday: "long", day: "numeric", month: "long" });
  const lateOnes = p.videos.filter(p.late);
  const card = "block w-full cursor-pointer rounded-lg px-2 py-1 text-left text-xs leading-snug";
  const pop = "m-auto w-[min(92vw,28rem)] rounded-3xl border border-slate-200 bg-white p-6 text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40";
  const small = "btn-plain min-h-10 px-4 py-2 text-sm";
  const badge = (on: string) => <span key={on} className={`shrink-0 rounded px-1 text-[10px] font-bold text-white ${on === "YT" ? "bg-red-600" : "bg-pink-600"}`}>{on}</span>;
  const close = (id: string) => <button type="button" popoverTarget={id} popoverTargetAction="hide" className="btn-plain">Close</button>;
  // One channel: nothing to choose, so the field is not shown.
  const channelField = (id: string) => channels.length === 1
    ? <input type="hidden" name="channel" value={channels[0].id} />
    : <div><label htmlFor={id}>Channel</label><select id={id} name="channel">{channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>;

  // One card and its pop-up. The pop-up is the browser's own popover: it opens in the middle and closes on Esc or a tap outside, with no script.
  const Card = ({ id, title, on, label, tone, day, note, children }: { id: string; title: string; on: string[]; label: string; tone: string; day: string | null; note?: string; children: React.ReactNode }) => (
    <li className="min-w-0">
      <button type="button" popoverTarget={id} title={title} className={`${card} ${tone}`}>
        <span className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">{title}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[10px] opacity-80">{on.map(badge)}<span className="truncate">{label}</span></span>
      </button>
      <div id={id} popover="auto" className={pop}>
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{on.map(badge)}{label}</p>
        <h2 className="mt-2 [overflow-wrap:anywhere]">{title}</h2>
        {day && <p className="muted mt-1">{longDay(day)}</p>}
        {note && <p className="mt-3">{note}</p>}
        <div className="mt-5 flex flex-wrap gap-2">{children}{close(id)}</div>
      </div>
    </li>
  );

  // A Short is cross-posted as a Reel, so it is on both; a long video is YouTube only. `at` keeps the pop-up id unique when a late video is also shown on its day.
  const Item = ({ v, at }: { v: Video; at: string }) => (
    <Card id={`${at}-${v.id}`} title={v.title} on={v.kind === "long" ? ["YT"] : ["YT", "IG"]} label={`${v.kind === "long" ? "Long video" : "Short"} · ${p.stageOf.get(v.stage_id)!.name}`}
      tone={p.live(v) ? "bg-emerald-100 text-emerald-900" : v.kind === "long" ? "bg-indigo-100 text-indigo-900" : "bg-sky-100 text-sky-900"} day={v.planned_publish}
      note={p.live(v) ? "Published. The video page has the people, links and full history." : "Planned publish date. The video page has the people, links and full history."}>
      <Link href={`/videos/${v.id}`} className="btn">Open video page</Link>
    </Card>
  );

  // Green: live, and made outside the tool. A super admin can take a YouTube upload in with one tap.
  const LiveCard = ({ u }: { u: Live }) => (
    <Card id={`live-${u.id}`} title={u.title} on={u.also ? ["YT", "IG"] : [u.on]} label={`${u.kind} · Live`} tone="bg-emerald-100 text-emerald-900" day={u.day} note="Already live. Not made through TSB Studio, so there is no record of who worked on it.">
      <a href={u.url} target="_blank" rel="noreferrer" className="btn">Open on {u.on === "YT" ? "YouTube" : "Instagram"}</a>
      {u.also && <a href={u.also.url} target="_blank" rel="noreferrer" className="btn-plain">Open on Instagram</a>}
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

  return (
    <Shell me={me}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Calendar</h1>
        <Link href="/ideas" className={small}>Idea bank: plan from ideas</Link>
      </div>
      <p className="muted mt-1">One month at a time, YouTube and Instagram together. Green is already live (the newest posts only, checked every hour); the rest is our plan by publish date. Tap a card to open it{canPlan ? ", or + on a day to plan a video" : ""}.</p>
      <Alert error={sp.error} />
      {!ig && <p className="mt-2 text-sm font-semibold text-amber-700">Instagram is not answering: its key has expired. Ask the project manager to renew it.</p>}
      {admin(me) && credit && credit.used >= 0.8 * credit.max && (
        <p className="mt-2 text-sm font-semibold text-amber-700">
          Instagram cards: ${credit.used.toFixed(2)} of the ${credit.max} Apify credit is used this month. The cards stop updating when it runs out; it starts again after {part(credit.resets, { day: "numeric", month: "long" })}.
        </p>
      )}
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
      <div className="mt-3 hidden grid-cols-7 text-center text-xs font-semibold text-slate-500 sm:grid">
        {days.slice(0, 7).map((d) => <span key={d}>{part(d, { weekday: "short" })}</span>)}
      </div>
      {/* A phone gets a list of this month's days; a wider screen gets the month grid with the neighbouring days greyed. */}
      <ol className="mt-1 grid gap-2 sm:grid-cols-7 sm:gap-px sm:overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-slate-200">
        {days.map((d) => {
          const here = p.videos.filter((v) => v.planned_publish === d);
          const cards = [...here.filter(wantVideo).map((v) => <Item key={v.id} v={v} at="day" />), ...live.filter((u) => u.day === d && wantLive(u)).map((u) => <LiveCard key={u.id} u={u} />)];
          const out = !d.startsWith(month);
          // Only the coming week is flagged; a month of warnings is noise.
          const noLong = d >= start && d < weekAhead && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`flex min-w-0 gap-3 p-2 max-sm:rounded-2xl max-sm:border max-sm:border-slate-200 sm:min-h-28 sm:flex-col sm:gap-1 ${out ? "bg-slate-50 max-sm:hidden" : "bg-white"}`}>
              <div className="flex w-24 shrink-0 items-start justify-between gap-1 sm:w-auto sm:items-center">
                <p className="text-xs font-semibold text-slate-500">
                  <span className="sm:hidden">{part(d, { weekday: "short" })} </span>
                  <span className={`text-sm ${d === start ? "rounded-full bg-indigo-600 px-2 py-0.5 text-white" : out ? "" : "text-slate-900"}`}>{out || d.endsWith("-01") ? part(d, { day: "numeric", month: "short" }) : Number(d.slice(8))}</span>
                </p>
                {canPlan && d >= start && (
                  <>
                    <button type="button" popoverTarget={`new-${d}`} aria-label={`Plan a video on ${longDay(d)}`} className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-base leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-900">+</button>
                    <div id={`new-${d}`} popover="auto" className={pop}>
                      <h2>Plan a video</h2>
                      <p className="muted mt-1">{longDay(d)}. People and links can be added later on the video page.</p>
                      <form action={planOnDay} className="mt-4 grid gap-3">
                        <input type="hidden" name="planned" value={d} />
                        {channelField(`nc-${d}`)}
                        <div><label htmlFor={`nt-${d}`}>Working title</label><input id={`nt-${d}`} name="title" required /></div>
                        <div><label htmlFor={`nk-${d}`}>Type</label><select id={`nk-${d}`} name="kind"><option value="long">Long video</option><option value="short">Short</option></select></div>
                        {admin(me) && <Tell who="the team" phone={false} />}
                        <div className="mt-2 flex flex-wrap gap-2"><Go className="btn">Add to plan</Go>{close(`new-${d}`)}</div>
                      </form>
                    </div>
                  </>
                )}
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
    </Shell>
  );
}
