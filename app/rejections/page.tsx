import Link from "next/link";
import { daysAgo, session, today, type Member, type Stage, admin } from "@/lib/supabase";
import { Art } from "../guide/art";
import { Linked, Head, Shell, shortDate, why } from "../ui";

export default async function Rejections() {
  const { sb, me } = await session();
  const [rj, mb, st, vi] = await Promise.all([
    sb.from("rejections").select("*").order("id", { ascending: false }).limit(300),
    sb.from("members").select("*"),
    sb.from("stages").select("*"),
    sb.from("videos").select("id, code, title"),
  ]);
  const rows = rj.data ?? [];
  const members = (mb.data ?? []) as Member[];
  const stage = new Map(((st.data ?? []) as Stage[]).map((s) => [s.id, s]));
  const video = new Map((vi.data ?? []).map((v) => [v.id, v]));
  const name = (id: string | null) => members.find((m) => m.id === id)?.name ?? "Process fault";
  const month = daysAgo(30);
  // Same person, same kind of error, last 30 days: 3 or more means a root-cause talk.
  const tally = new Map<string, number>();
  for (const r of rows) if (r.person_id && r.created_at >= month) tally.set(`${r.person_id}|${r.class}`, (tally.get(`${r.person_id}|${r.class}`) ?? 0) + 1);
  const repeats = [...tally].filter(([, n]) => n >= 3);
  // Found two or more stages after it was made: a gate in between missed it.
  const escaped = (r: (typeof rows)[number]) => stage.get(r.found_stage)!.pos - stage.get(r.origin_stage)!.pos > 1;

  return (
    <Shell me={me}>
      <Head title="Sent back" art="sent-back">
        {admin(me) ? "Every piece of work that was sent back for a fix, newest first." : "Work of yours that was sent back, and work you sent back."}
      </Head>
      {repeats.map(([key, n]) => {
        const [pid, cls] = key.split("|");
        return (
          <p key={key} className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
            <strong>{name(pid)}</strong>: {n} × “{why(cls)}” in 30 days. Time for a root-cause talk.
          </p>
        );
      })}
      {!rows.length && <div className="card mt-4 grid grid-cols-[8rem_1fr] items-center gap-4 p-3 sm:grid-cols-[14rem_1fr]"><Art name="rest" className="rounded-2xl" /><p className="text-slate-600">Nothing has been sent back yet.</p></div>}
      <ul className="mt-4 space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="card text-sm">
            <Link href={`/videos/${r.video_id}`} className="font-semibold underline">
              {video.get(r.video_id)?.code} {video.get(r.video_id)?.title}
            </Link>
            <p className="mt-1"><Linked text={r.issue} /> {r.ref && <span className="text-slate-600">(<Linked text={r.ref} />)</span>}</p>
            <p className="mt-1 text-slate-600">
              {why(r.class)} · made at {stage.get(r.origin_stage)?.name} by {name(r.person_id)} · found at {stage.get(r.found_stage)?.name}
              {escaped(r) && <strong className="text-red-700"> · escaped a gate</strong>} ·{" "}
              {r.fixed_at ? <span className="chip bg-emerald-100 text-emerald-800">Fixed</span> : r.deadline < today() ? <strong className="text-red-700">past deadline {shortDate(r.deadline)}</strong> : `fix by ${shortDate(r.deadline)}`}
            </p>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
