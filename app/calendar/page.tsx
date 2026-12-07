import Link from "next/link";
import { pipeline, session, today, type Video } from "@/lib/supabase";
import { posts, sameTitle } from "@/lib/instagram";
import { uploads } from "@/lib/youtube";
import { Shell } from "../ui";

const BACK = 14, DAYS = BACK + 28;

export default async function Calendar() {
  const { sb, me } = await session();
  const p = await pipeline(sb);
  // Already live on YouTube. One we track with its live link is shown once, as our own card.
  const [yt, ig] = await Promise.all([uploads(), posts()]);
  // A live Instagram post with the title of a video we track is the same piece: our own card already says "YT + IG".
  const live = [...yt.filter((u) => !p.videos.some((v) => v.live_url?.includes(u.id))), ...(ig ?? []).filter((u) => !p.videos.some((v) => sameTitle(v.title, u.title)))];
  const start = today();
  // Noon UTC keeps the date stable when it is formatted for India.
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i - BACK);
    return d.toISOString().slice(0, 10);
  });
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
      <p className="muted mt-1">The last two weeks and the next four, YouTube and Instagram together. Green is already live on YouTube or Instagram (checked every hour); the rest is our plan by publish date. Tap a card to open it.</p>
      {!ig && <p className="mt-2 text-sm font-semibold text-amber-700">Instagram is not answering: its key has expired. Ask the project manager to renew it.</p>}
      {!!lateOnes.length && (
        <section className="card mt-4 border-red-300 bg-red-50">
          <h2 className="text-red-800">Late ({lateOnes.length})</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{lateOnes.map((v) => <Item key={v.id} v={v} at="late" />)}</ul>
        </section>
      )}
      <ol className="mt-4 grid gap-2 sm:grid-cols-7">
        {days.map((d, i) => {
          const here = p.videos.filter((v) => v.planned_publish === d);
          const up = live.filter((u) => u.day === d);
          // Only the coming week is flagged; four weeks of warnings is noise.
          const noLong = i >= BACK && i < BACK + 7 && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`card flex min-w-0 gap-3 rounded-2xl! p-2! sm:min-h-28 sm:flex-col sm:gap-1 ${d === start ? "border-indigo-500" : d < start ? "bg-slate-50" : ""}`}>
              <p className="w-24 shrink-0 text-xs font-semibold text-slate-500 sm:w-auto">
                {part(d, { weekday: "short" })} <span className="text-sm text-slate-900">{part(d, { day: "numeric", month: "short" })}</span>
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
