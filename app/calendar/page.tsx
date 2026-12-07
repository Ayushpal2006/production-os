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
  const card = "block rounded px-1.5 py-0.5 text-[11px] leading-tight";
  const tag = "block truncate text-[10px] opacity-75";

  // A Short is cross-posted as a Reel, so it is on both; a long video is YouTube only. The card opens the video page: people, links, full history.
  const Item = ({ v }: { v: Video }) => (
    <li>
      <Link href={`/videos/${v.id}`} title={v.title} className={`${card} ${v.kind === "long" ? "bg-indigo-100 text-indigo-900" : "bg-sky-100 text-sky-900"}`}>
        <span className="block truncate font-semibold">{v.title}</span>
        <span className={tag}>{v.kind === "long" ? "Long video · YT" : "Short · YT + IG"} · {p.stageOf.get(v.stage_id)!.name}</span>
      </Link>
    </li>
  );

  return (
    <Shell me={me}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Calendar</h1>
        <Link href="/ideas" className="btn-plain min-h-10 px-4 py-2 text-sm">Idea bank: plan from ideas</Link>
      </div>
      <p className="muted mt-1">The last two weeks and the next four, YouTube and Instagram together. Green is already live on YouTube or Instagram (checked every hour); the rest is our plan by publish date. Tap a card to see who worked on it.</p>
      {!ig && <p className="mt-2 text-sm font-semibold text-amber-700">Instagram is not answering: its key has expired. Ask the project manager to renew it.</p>}
      {!!lateOnes.length && (
        <section className="card mt-4 border-red-300 bg-red-50">
          <h2 className="text-red-800">Late ({lateOnes.length})</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{lateOnes.map((v) => <Item key={v.id} v={v} />)}</ul>
        </section>
      )}
      <ol className="mt-4 grid gap-2 sm:grid-cols-7">
        {days.map((d, i) => {
          const here = p.videos.filter((v) => v.planned_publish === d);
          const up = live.filter((u) => u.day === d);
          // Only the coming week is flagged; four weeks of warnings is noise.
          const noLong = i >= BACK && i < BACK + 7 && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`card flex min-w-0 gap-3 p-2 sm:min-h-28 sm:flex-col sm:gap-1 ${d === start ? "border-indigo-500" : d < start ? "bg-slate-50" : ""}`}>
              <p className="w-24 shrink-0 text-xs font-semibold text-slate-500 sm:w-auto">
                {part(d, { weekday: "short" })} <span className="text-sm text-slate-900">{part(d, { day: "numeric", month: "short" })}</span>
              </p>
              <div className="min-w-0 flex-1">
                {!!here.length && <ul className="space-y-1">{here.map((v) => <Item key={v.id} v={v} />)}</ul>}
                {!!up.length && (
                  <ul className="mt-1 space-y-1">
                    {up.map((u) => (
                      <li key={u.id}>
                        <details className={`${card} bg-emerald-100 text-emerald-900`}>
                          <summary className="cursor-pointer list-none" title={u.title}>
                            <span className="block truncate font-semibold">{u.title}</span>
                            <span className={tag}>{u.kind} · {u.on} · Live</span>
                          </summary>
                          <p className="mt-1">{u.title}</p>
                          <p className="mt-1">Not made through TSB Studio, so there is no record of who worked on it.</p>
                          <a href={u.url} target="_blank" rel="noreferrer" className="mt-1 block font-semibold underline">Open on {u.on === "YT" ? "YouTube" : "Instagram"}</a>
                        </details>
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
