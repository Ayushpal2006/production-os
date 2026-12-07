import Link from "next/link";
import { pipeline, session, today, type Video } from "@/lib/supabase";
import { posts, sameTitle } from "@/lib/instagram";
import { monthGrid, shiftMonth } from "@/lib/month";
import { uploads } from "@/lib/youtube";
import { Shell } from "../ui";

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { sb, me } = await session();
  const p = await pipeline(sb);
  // Already live on YouTube. One we track with its live link is shown once, as our own card.
  const [yt, ig] = await Promise.all([uploads(), posts()]);
  // A live Instagram post with the title of a video we track is the same piece: our own card already says "YT + IG".
  const live = [...yt.filter((u) => !p.videos.some((v) => v.live_url?.includes(u.id))), ...(ig ?? []).filter((u) => !p.videos.some((v) => sameTitle(v.title, u.title)))];
  const start = today();
  // One month at a time, as in Google Calendar: ?m=2026-12, this month when absent or unreadable.
  const { m } = await searchParams;
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : start.slice(0, 7);
  const days = monthGrid(month);
  const soon = new Date(`${start}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 7);
  const weekAhead = soon.toISOString().slice(0, 10);
  // Noon UTC keeps the date stable when it is formatted for India.
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
  const lateOnes = p.videos.filter(p.late);
  const card = "block w-full cursor-pointer rounded-lg px-2 py-1 text-left text-xs leading-snug";
  const badge = (on: string) => <span key={on} className={`shrink-0 rounded px-1 text-[10px] font-bold text-white ${on === "YT" ? "bg-red-600" : "bg-pink-600"}`}>{on}</span>;

  // One card and its pop-up. The pop-up is the browser's own popover: it opens in the middle and closes on Esc or a tap outside, with no script.
  const Card = ({ id, title, on, label, tone, day, note, children }: { id: string; title: string; on: string[]; label: string; tone: string; day: string | null; note?: string; children: React.ReactNode }) => (
    <li className="min-w-0">
      <button type="button" popoverTarget={id} title={title} className={`${card} ${tone}`}>
        <span className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">{title}</span>
        <span className="mt-0.5 flex items-center gap-1 text-[10px] opacity-80">{on.map(badge)}<span className="truncate">{label}</span></span>
      </button>
      <div id={id} popover="auto" className="m-auto w-[min(92vw,28rem)] rounded-3xl border border-slate-200 bg-white p-6 text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{on.map(badge)}{label}</p>
        <h2 className="mt-2 [overflow-wrap:anywhere]">{title}</h2>
        {day && <p className="muted mt-1">{part(day, { weekday: "long", day: "numeric", month: "long" })}</p>}
        {note && <p className="mt-3">{note}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          {children}
          <button type="button" popoverTarget={id} popoverTargetAction="hide" className="btn-plain">Close</button>
        </div>
      </div>
    </li>
  );

  // A Short is cross-posted as a Reel, so it is on both; a long video is YouTube only. `at` keeps the pop-up id unique when a late video is also shown on its day.
  const Item = ({ v, at }: { v: Video; at: string }) => (
    <Card id={`${at}-${v.id}`} title={v.title} on={v.kind === "long" ? ["YT"] : ["YT", "IG"]} label={`${v.kind === "long" ? "Long video" : "Short"} · ${p.stageOf.get(v.stage_id)!.name}`}
      tone={v.kind === "long" ? "bg-indigo-100 text-indigo-900" : "bg-sky-100 text-sky-900"} day={v.planned_publish} note="Planned publish date. The video page has the people, links and full history.">
      <Link href={`/videos/${v.id}`} className="btn">Open video page</Link>
    </Card>
  );

  return (
    <Shell me={me}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Calendar</h1>
        <Link href="/ideas" className="btn-plain min-h-10 px-4 py-2 text-sm">Idea bank: plan from ideas</Link>
      </div>
      <p className="muted mt-1">One month at a time, YouTube and Instagram together. Green is already live on YouTube or Instagram (the newest posts only, checked every hour); the rest is our plan by publish date. Tap a card to open it.</p>
      {!ig && <p className="mt-2 text-sm font-semibold text-amber-700">Instagram is not answering: its key has expired. Ask the project manager to renew it.</p>}
      {!!lateOnes.length && (
        <section className="card mt-4 border-red-300 bg-red-50">
          <h2 className="text-red-800">Late ({lateOnes.length})</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{lateOnes.map((v) => <Item key={v.id} v={v} at="late" />)}</ul>
        </section>
      )}
      <nav className="mt-4 flex flex-wrap items-center gap-2" aria-label="Month">
        <Link href={`/calendar?m=${shiftMonth(month, -1)}`} className="btn-plain min-h-10 px-4 py-2 text-sm" aria-label="Previous month">‹</Link>
        <Link href={`/calendar?m=${shiftMonth(month, 1)}`} className="btn-plain min-h-10 px-4 py-2 text-sm" aria-label="Next month">›</Link>
        <h2 className="mx-2">{part(`${month}-01`, { month: "long", year: "numeric" })}</h2>
        {month !== start.slice(0, 7) && <Link href="/calendar" className="btn-plain min-h-10 px-4 py-2 text-sm">Today</Link>}
      </nav>
      <div className="mt-3 hidden grid-cols-7 text-center text-xs font-semibold text-slate-500 sm:grid">
        {days.slice(0, 7).map((d) => <span key={d}>{part(d, { weekday: "short" })}</span>)}
      </div>
      {/* A phone gets a list of this month's days; a wider screen gets the month grid with the neighbouring days greyed. */}
      <ol className="mt-1 grid gap-2 sm:grid-cols-7 sm:gap-px sm:overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-slate-200">
        {days.map((d) => {
          const here = p.videos.filter((v) => v.planned_publish === d);
          const up = live.filter((u) => u.day === d);
          const out = !d.startsWith(month);
          // Only the coming week is flagged; a month of warnings is noise.
          const noLong = d >= start && d < weekAhead && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`flex min-w-0 gap-3 p-2 max-sm:rounded-2xl max-sm:border max-sm:border-slate-200 sm:min-h-28 sm:flex-col sm:gap-1 ${out ? "bg-slate-50 max-sm:hidden" : "bg-white"}`}>
              <p className="w-20 shrink-0 text-xs font-semibold text-slate-500 sm:w-auto">
                <span className="sm:hidden">{part(d, { weekday: "short" })} </span>
                <span className={`text-sm ${d === start ? "rounded-full bg-indigo-600 px-2 py-0.5 text-white" : out ? "" : "text-slate-900"}`}>{out || d.endsWith("-01") ? part(d, { day: "numeric", month: "short" }) : Number(d.slice(8))}</span>
              </p>
              <div className="min-w-0 flex-1">
                {!!here.length && <ul className="space-y-1">{here.map((v) => <Item key={v.id} v={v} at="day" />)}</ul>}
                {!!up.length && (
                  <ul className="mt-1 space-y-1">
                    {up.map((u) => (
                      <Card key={u.id} id={`live-${u.id}`} title={u.title} on={[u.on]} label={`${u.kind} · Live`} tone="bg-emerald-100 text-emerald-900" day={u.day} note="Already live. Not made through TSB Studio, so there is no record of who worked on it.">
                        <a href={u.url} target="_blank" rel="noreferrer" className="btn">Open on {u.on === "YT" ? "YouTube" : "Instagram"}</a>
                      </Card>
                    ))}
                  </ul>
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
