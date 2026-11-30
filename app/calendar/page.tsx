import Link from "next/link";
import { session, today, type Stage, type Video } from "@/lib/supabase";
import { Shell } from "../ui";

const DAYS = 28;

export default async function Calendar() {
  const { sb, me } = await session();
  const [st, vi] = await Promise.all([
    sb.from("stages").select("*"),
    sb.from("videos").select("*").not("planned_publish", "is", null).order("planned_publish"),
  ]);
  const stage = new Map(((st.data ?? []) as Stage[]).map((s) => [s.id, s]));
  const videos = (vi.data ?? []) as Video[];
  const start = today();
  // Noon UTC keeps the date stable when it is formatted for India.
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const late = videos.filter((v) => v.planned_publish! < start && !/^live$/i.test(stage.get(v.stage_id)!.name));
  const label = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  const Item = ({ v }: { v: Video }) => (
    <li>
      <Link href={`/videos/${v.id}`} className="flex flex-wrap gap-x-2 text-sm">
        <span className={`rounded px-1.5 text-xs font-semibold ${v.kind === "long" ? "bg-emerald-100 text-emerald-900" : "bg-sky-100 text-sky-900"}`}>
          {v.kind === "long" ? "Long" : "Short"}
        </span>
        <span className="font-semibold">{v.title}</span>
        <span className="text-stone-600">· {stage.get(v.stage_id)!.name}</span>
      </Link>
    </li>
  );

  return (
    <Shell me={me}>
      <h1 className="mt-6 text-xl font-bold">Publishing calendar</h1>
      <p className="text-sm text-stone-600">Next {DAYS} days by planned publish date. A day with no long video is marked.</p>
      {!!late.length && (
        <section className="card mt-4 border-red-300">
          <h2 className="font-bold text-red-800">Overdue ({late.length})</h2>
          <ul className="mt-2 space-y-1">{late.map((v) => <Item key={v.id} v={v} />)}</ul>
        </section>
      )}
      <ol className="mt-4 divide-y divide-stone-200">
        {days.map((d) => {
          const here = videos.filter((v) => v.planned_publish === d);
          const noLong = !here.some((v) => v.kind === "long");
          return (
            <li key={d} className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr]">
              <span className="text-sm font-semibold">{label(d)}</span>
              <div>
                {!!here.length && <ul className="space-y-1">{here.map((v) => <Item key={v.id} v={v} />)}</ul>}
                {noLong && <p className="text-sm text-amber-700">No long video planned</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}
