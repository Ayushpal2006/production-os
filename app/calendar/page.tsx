import Link from "next/link";
import { pipeline, session, today, type Video } from "@/lib/supabase";
import { Shell } from "../ui";

const DAYS = 28;

export default async function Calendar() {
  const { sb, me } = await session();
  const p = await pipeline(sb);
  const start = today();
  // Noon UTC keeps the date stable when it is formatted for India.
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });
  const lateOnes = p.videos.filter(p.late);

  const Item = ({ v }: { v: Video }) => (
    <li>
      <Link href={`/videos/${v.id}`}
        className={`block rounded-md px-2 py-1 text-xs font-semibold leading-snug ${v.kind === "long" ? "bg-indigo-100 text-indigo-900" : "bg-sky-100 text-sky-900"}`}>
        {v.title}
        <span className="block font-normal opacity-80">{v.kind === "long" ? "Long" : "Short"} · {p.stageOf.get(v.stage_id)!.name}</span>
      </Link>
    </li>
  );

  return (
    <Shell me={me}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Calendar</h1>
        <Link href="/ideas" className="btn-plain min-h-10 px-4 py-2 text-sm">Idea bank: plan from ideas</Link>
      </div>
      <p className="muted mt-1">The next four weeks by planned publish date. In the coming week, a day with no long video is marked.</p>
      {!!lateOnes.length && (
        <section className="card mt-4 border-red-300 bg-red-50">
          <h2 className="text-red-800">Late ({lateOnes.length})</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">{lateOnes.map((v) => <Item key={v.id} v={v} />)}</ul>
        </section>
      )}
      <ol className="mt-4 grid gap-2 sm:grid-cols-7">
        {days.map((d, i) => {
          const here = p.videos.filter((v) => v.planned_publish === d);
          // Only the coming week is flagged; four weeks of warnings is noise.
          const noLong = i < 7 && !here.some((v) => v.kind === "long");
          return (
            <li key={d} className={`card flex gap-3 p-2 sm:min-h-28 sm:flex-col sm:gap-1 ${d === start ? "border-indigo-500" : ""}`}>
              <p className="w-24 shrink-0 text-xs font-semibold text-slate-500 sm:w-auto">
                {part(d, { weekday: "short" })} <span className="text-sm text-slate-900">{part(d, { day: "numeric", month: "short" })}</span>
              </p>
              <div className="min-w-0 flex-1">
                {!!here.length && <ul className="space-y-1">{here.map((v) => <Item key={v.id} v={v} />)}</ul>}
                {noLong && <p className="text-xs text-amber-700">No long video</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}
