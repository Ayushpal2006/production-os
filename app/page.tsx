import { Go } from "./go";
import Link from "next/link";
import { holderName, holds, pipeline, session, today } from "@/lib/supabase";
import { markRead } from "./actions";
import { Tour } from "./tour";
import { Alert, Shell, VideoCard } from "./ui";

export default async function MyWork({ searchParams }: PageProps<"/">) {
  const { error, tour } = await searchParams;
  const { sb, me } = await session();
  const [p, nt] = await Promise.all([
    pipeline(sb),
    sb.from("notifications").select("id, body, video_id").is("read_at", null).order("id", { ascending: false }).limit(20),
  ]);
  const mine = p.videos.filter((v) => !p.live(v) && holds(me, v, p.stageOf.get(v.stage_id)!));
  const others = p.videos.filter((v) => !p.live(v) && !mine.includes(v));
  const facts = [
    ["Late", p.videos.filter(p.late).length, "Past the due date of their step"],
    ["Sent back, not fixed", p.open.length, "Waiting for a correction"],
    ["Fix overdue", p.open.filter((r) => r.deadline < today()).length, "Correction past its deadline"],
    ["Date changed", p.videos.filter((v) => v.date_moves > 0).length, "Publish date was moved"],
  ] as const;

  return (
    <Shell me={me}>
      <Tour role={me.role} force={tour === "1"} />
      <h1>Hello, {me.name.split(" ")[0]}</h1>
      <p className="muted mt-1">
        {mine.length ? `${mine.length} video${mine.length > 1 ? "s are" : " is"} waiting for you.` : "Nothing is waiting for you right now."}
      </p>
      <Alert error={typeof error === "string" ? error : undefined} />
      <nav aria-label="More" className="mt-4 flex flex-wrap gap-2">
        <Link href="/guide" data-tour="guide" className="btn-plain min-h-10 px-4 py-2 text-sm">Learn your role</Link>
        <Link href="/me" className="btn-plain min-h-10 px-4 py-2 text-sm">My role and numbers</Link>
        <Link href="/ideas" className="btn-plain min-h-10 px-4 py-2 text-sm">Idea bank</Link>
        {(me.role === "pm" || me.role === "lead") && <Link href="/score" className="btn-plain min-h-10 px-4 py-2 text-sm">Scorecard</Link>}
      </nav>

      {!!nt.data?.length && (
        <section className="card mt-6 border-amber-300 bg-amber-50">
          <div className="flex items-center justify-between gap-3">
            <h2>New for you</h2>
            <form action={markRead}><Go className="text-sm font-semibold text-amber-900 underline">Mark all read</Go></form>
          </div>
          <ul className="mt-2 space-y-1.5 text-sm">
            {nt.data.map((n) => (
              <li key={n.id}>{n.video_id ? <Link className="underline" href={`/videos/${n.video_id}`}>{n.body}</Link> : n.body}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6" data-tour="work">
        <h2>Do these now</h2>
        {mine.length ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((v) => {
              const s = p.stageOf.get(v.stage_id)!;
              return <VideoCard key={v.id} v={v} stage={s} holder="with you" late={p.late(v)} due={p.live(v) ? null : p.due(v)} sentBack={p.sentBack.has(v.id)} />;
            })}
          </div>
        ) : (
          <p className="card mt-3 text-sm text-slate-600">
            All clear. See everything in progress on the <Link href="/board" className="font-semibold text-indigo-700 underline">board</Link>.
          </p>
        )}
      </section>

      {(me.role === "pm" || me.role === "lead") && !!others.length && (
        <section className="mt-8">
          <h2>With the team</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((v) => {
              const s = p.stageOf.get(v.stage_id)!;
              return <VideoCard key={v.id} v={v} stage={s} holder={holderName(v, s, p.members)} late={p.late(v)} due={p.live(v) ? null : p.due(v)} sentBack={p.sentBack.has(v.id)} />;
            })}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2>Team health</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {facts.map(([label, n, hint]) => (
            <div key={label} className={`card ${n ? "border-red-300 bg-red-50" : ""}`}>
              <dt className="text-sm font-semibold">{label}</dt>
              <dd className={`num text-5xl ${n ? "text-red-700" : "text-emerald-700"}`}>{n}</dd>
              <dd className="muted text-xs">{hint}</dd>
            </div>
          ))}
        </dl>
      </section>

      {me.role === "pm" && p.members.length === 1 && (
        <p className="card mt-8 text-sm">
          You are the only person here. <Link href="/team" className="font-semibold text-indigo-700 underline">Add your team</Link> so videos can be assigned.
        </p>
      )}
    </Shell>
  );
}
