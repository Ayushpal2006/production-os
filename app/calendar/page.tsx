import Link from "next/link";
import { pipeline, session, today, type Video } from "@/lib/supabase";
import { uploads } from "@/lib/youtube";
import { Shell } from "../ui";

const BACK = 14, DAYS = BACK + 28;

export default async function Calendar({ searchParams }: PageProps<"/calendar">) {
  const insta = (await searchParams).on === "instagram";
  const { sb, me } = await session();
  const p = await pipeline(sb);
  // A Short is cross-posted as a Reel, so Instagram shows the Shorts. Long videos are YouTube only.
  const ours = p.videos.filter((v) => !insta || v.kind === "short");
  // Already live on YouTube. One we track with its live link is shown once, as our own card.
  const live = insta ? [] : (await uploads()).filter((u) => !p.videos.some((v) => v.live_url?.includes(u.id)));
  const start = today();
  // Noon UTC keeps the date stable when it is formatted for India.
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i - BACK);
    return d.toISOString().slice(0, 10);
  });
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
  const lateOnes = ours.filter(p.late);
  const kindName = (v: Video) => (v.kind === "long" ? "Long" : insta ? "Reel" : "Short");
  const tab = (on: boolean, label: string) => (
    <Link href={on ? "/calendar?on=instagram" : "/calendar"} aria-current={insta === on ? "page" : undefined}
      className={`rounded-lg px-4 py-2 text-sm font-semibold ${insta === on ? "bg-indigo-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"}`}>
      {label}
    </Link>
  );

  const Item = ({ v }: { v: Video }) => (
    <li>
      <Link href={`/videos/${v.id}`}
        className={`block rounded-md px-2 py-1 text-xs font-semibold leading-snug ${v.kind === "long" ? "bg-indigo-100 text-indigo-900" : "bg-sky-100 text-sky-900"}`}>
        {v.title}
        <span className="block font-normal opacity-80">{kindName(v)} · {p.stageOf.get(v.stage_id)!.name}</span>
      </Link>
    </li>
  );

  return (
    <Shell me={me}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="mr-auto">Calendar</h1>
        {tab(false, "YouTube")}
        {tab(true, "Instagram")}
        <Link href="/ideas" className="btn-plain min-h-10 px-4 py-2 text-sm">Idea bank: plan from ideas</Link>
      </div>
      <p className="muted mt-1">
        {insta
          ? "Reels: the last two weeks and the next four, by planned publish date. Every Short is also posted as a Reel. Posts already on Instagram are not read from the account."
          : "The last two weeks and the next four. Green is already live on the channel; the rest is our plan by publish date. In the coming week, a day with no long video is marked."}
      </p>
      {!!lateOnes.length && (
        <section className="card mt-4 border-red-300 bg-red-50">
          <h2 className="text-red-800">Late ({lateOnes.length})</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{lateOnes.map((v) => <Item key={v.id} v={v} />)}</ul>
        </section>
      )}
      <ol className="mt-4 grid gap-2 sm:grid-cols-7">
        {days.map((d, i) => {
          const here = ours.filter((v) => v.planned_publish === d);
          const up = live.filter((u) => u.day === d);
          // Only the coming week is flagged; four weeks of warnings is noise.
          const noLong = !insta && i >= BACK && i < BACK + 7 && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`card flex gap-3 p-2 sm:min-h-28 sm:flex-col sm:gap-1 ${d === start ? "border-indigo-500" : d < start ? "bg-slate-50" : ""}`}>
              <p className="w-24 shrink-0 text-xs font-semibold text-slate-500 sm:w-auto">
                {part(d, { weekday: "short" })} <span className="text-sm text-slate-900">{part(d, { day: "numeric", month: "short" })}</span>
              </p>
              <div className="min-w-0 flex-1">
                {!!here.length && <ul className="space-y-1">{here.map((v) => <Item key={v.id} v={v} />)}</ul>}
                {!!up.length && (
                  <ul className="mt-1 space-y-1">
                    {up.map((u) => (
                      <li key={u.id}>
                        <a href={u.url} target="_blank" rel="noreferrer" className="block rounded-md bg-emerald-100 px-2 py-1 text-xs font-semibold leading-snug text-emerald-900">
                          {u.title}
                          <span className="block font-normal opacity-80">{u.short ? "Short" : "Long"} · Live on YouTube</span>
                        </a>
                      </li>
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
