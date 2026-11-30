import Link from "next/link";
import { holderName, holds, session, today, type Member, type Stage, type Video } from "@/lib/supabase";
import { markRead } from "./actions";
import { Alert, Shell } from "./ui";

export default async function Board({ searchParams }: PageProps<"/">) {
  const { kind: k, error } = await searchParams;
  const kind = k === "short" ? "short" : "long";
  const { sb, me } = await session();
  const [st, vi, mb, rj, nt] = await Promise.all([
    sb.from("stages").select("*").order("pos"),
    sb.from("videos").select("*").order("planned_publish", { nullsFirst: false }),
    sb.from("members").select("*"),
    sb.from("rejections").select("id, deadline").is("fixed_at", null),
    sb.from("notifications").select("id, body, video_id").is("read_at", null).order("id", { ascending: false }).limit(20),
  ]);
  const allStages = (st.data ?? []) as Stage[];
  const allVideos = (vi.data ?? []) as Video[];
  const members = (mb.data ?? []) as Member[];
  const stageOf = new Map(allStages.map((s) => [s.id, s]));
  const lastPos = (kd: string) => Math.max(...allStages.filter((s) => s.kind === kd).map((s) => s.pos));
  const live = (v: Video) => stageOf.get(v.stage_id)!.pos === lastPos(v.kind);
  const overdue = (v: Video) => !live(v) && !!v.planned_publish && v.planned_publish < today();

  const mine = allVideos.filter((v) => !live(v) && holds(me, v, stageOf.get(v.stage_id)!));
  const openRej = rj.data ?? [];
  const facts = [
    ["Overdue", allVideos.filter(overdue).length],
    ["Open rejections", openRej.length],
    ["Past fix deadline", openRej.filter((r) => r.deadline < today()).length],
    ["Dates moved", allVideos.filter((v) => v.date_moves > 0).length],
  ] as const;

  const Row = ({ v }: { v: Video }) => {
    const s = stageOf.get(v.stage_id)!;
    return (
      <li>
        <Link href={`/videos/${v.id}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
          <span className="font-mono text-xs text-stone-500">{v.code}</span>
          <span className="font-semibold">{v.title}</span>
          <span className="ml-auto text-stone-600">
            {holderName(v, s, members)}
            {v.planned_publish && <> · {v.planned_publish}</>}
            {overdue(v) && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-800">Overdue</span>}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <Shell me={me}>
      <Alert error={typeof error === "string" ? error : undefined} />
      {!!nt.data?.length && (
        <section className="card mt-6 border-amber-300 bg-amber-50">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">New for you</h2>
            <form action={markRead}><button className="text-sm underline">Mark all read</button></form>
          </div>
          <ul className="mt-2 space-y-1 text-sm">
            {nt.data.map((n) => (
              <li key={n.id}>{n.video_id ? <Link className="underline" href={`/videos/${n.video_id}`}>{n.body}</Link> : n.body}</li>
            ))}
          </ul>
        </section>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map(([label, n]) => (
          <div key={label} className={`card ${n ? "border-red-300" : ""}`}>
            <dt className="text-xs text-stone-600">{label}</dt>
            <dd className="text-2xl font-bold">{n}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8">
        <h2 className="text-lg font-bold">With me now ({mine.length})</h2>
        {mine.length ? (
          <ul className="card mt-2 divide-y divide-stone-100">{mine.map((v) => <Row key={v.id} v={v} />)}</ul>
        ) : (
          <p className="mt-2 text-sm text-stone-600">Nothing is waiting on you.</p>
        )}
      </section>

      <section className="mt-8">
        <div className="flex items-center gap-4">
          <h2 className="text-lg font-bold">Pipeline</h2>
          <Link href="/" className={kind === "long" ? "font-bold underline" : "text-stone-600"}>Long</Link>
          <Link href="/?kind=short" className={kind === "short" ? "font-bold underline" : "text-stone-600"}>Shorts</Link>
        </div>
        {allStages.filter((s) => s.kind === kind).map((s) => {
          const here = allVideos.filter((v) => v.stage_id === s.id);
          if (s.pos === lastPos(kind)) return <p key={s.id} className="mt-4 text-sm text-stone-600">Live: {here.length}</p>;
          return (
            <div key={s.id} className="mt-4">
              <h3 className="text-sm font-semibold text-stone-700">
                {s.pos}. {s.name} <span className="font-normal text-stone-500">· {s.owner_role} · {here.length}</span>
              </h3>
              {!!here.length && <ul className="card mt-1 divide-y divide-stone-100 py-1">{here.map((v) => <Row key={v.id} v={v} />)}</ul>}
            </div>
          );
        })}
      </section>
    </Shell>
  );
}
