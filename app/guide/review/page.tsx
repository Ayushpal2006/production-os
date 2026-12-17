import Link from "next/link";
import { redirect } from "next/navigation";
import { guideFor, guides, type GuideRole } from "@/lib/guide";
import { hirer, session, when, type Member } from "@/lib/supabase";
import { reviewTest } from "../../actions";
import { Go } from "../../go";
import { Linked, Alert, RoleChip, Shell } from "../../ui";
import { Icon } from "../line-icon";

type Step = { member_id: string; guide: GuideRole; module: string; misses: number };
type Work = { id: string; member_id: string; guide: GuideRole; url: string; note: string | null; status: "sent" | "passed" | "again"; feedback: string | null; created_at: string };

/** Managers only: who is how far in their guide, where they guessed wrong, and the first pieces of work to review. */
export default async function Review({ searchParams }: PageProps<"/guide/review">) {
  const q = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/guide");
  const [mb, st, ts] = await Promise.all([
    sb.from("members").select("*").order("name"),
    sb.from("guide_steps").select("member_id, guide, module, misses"),
    sb.from("guide_tests").select("id, member_id, guide, url, note, status, feedback, created_at").order("created_at", { ascending: false }),
  ]);
  const members = (mb.data ?? []) as Member[], steps = (st.data ?? []) as Step[], works = (ts.data ?? []) as Work[];
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? "Someone";
  const waiting = works.filter((w) => w.status === "sent"), reviewed = works.filter((w) => w.status !== "sent");
  const link = (w: Work) => <a className="font-semibold break-all text-indigo-700 underline" href={w.url} target="_blank" rel="noreferrer">{w.url}</a>;
  return (
    <Shell me={me}>
      <Alert error={typeof q.error === "string" ? q.error : (mb.error ?? st.error ?? ts.error)?.message} />
      <Link href="/guide" className="inline-block py-2 text-sm font-semibold text-indigo-700 underline">Back to the guide</Link>
      <h1 className="mt-1">Progress and reviews</h1>
      <p className="muted mt-2">Only the project manager, the founders and HR see this page.</p>

      <h2 className="mt-8">First work to review</h2>
      {!waiting.length && <p className="card mt-3 text-sm">Nothing is waiting.</p>}
      <ul className="mt-3 grid items-start gap-4 lg:grid-cols-2">
        {waiting.map((w) => (
          <li key={w.id} className="card text-sm">
            <p className="text-base font-bold">{name(w.member_id)}</p>
            <p className="muted">{guides[w.guide].title}, sent {when(w.created_at)}</p>
            <p className="mt-3">{link(w)}</p>
            {w.note && <p className="mt-2 whitespace-pre-line"><Linked text={w.note} /></p>}
            <details className="mt-3"><summary className="cursor-pointer font-semibold">What to check</summary><ul className="mt-2 list-disc space-y-1 pl-5">{guides[w.guide].work.checklist.map((t) => <li key={t}>{t}</li>)}</ul></details>
            <form action={reviewTest} className="mt-4">
              <input type="hidden" name="id" value={w.id} />
              <label htmlFor={`f${w.id}`}>Feedback (needed when you ask for a fix)</label>
              <textarea id={`f${w.id}`} name="feedback" rows={3} required />
              <div className="mt-3 flex flex-wrap gap-2">
                {/* Pass skips the required feedback; asking for a fix does not. */}
                <Go name="ok" value="1" formNoValidate className="btn min-h-10 px-5 py-2 text-sm">Pass</Go>
                <Go name="ok" value="" className="btn-plain min-h-10 px-5 py-2 text-sm">Ask for a fix</Go>
              </div>
            </form>
          </li>
        ))}
      </ul>
      {!!reviewed.length && (
        <details className="card mt-4 text-sm">
          <summary className="cursor-pointer font-bold">Already reviewed ({reviewed.length})</summary>
          <ul className="mt-3 space-y-3">
            {reviewed.map((w) => <li key={w.id}><b>{name(w.member_id)}</b> <span className={`chip ${w.status === "passed" ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-orange-900"}`}>{w.status === "passed" ? "Passed" : "Asked for a fix"}</span><br />{link(w)}{w.feedback && <span className="mt-1 block whitespace-pre-line text-slate-600"><Linked text={w.feedback} /></span>}</li>)}
          </ul>
        </details>
      )}

      <h2 className="mt-10">Everyone’s progress</h2>
      <ul className="mt-3 grid items-start gap-4 lg:grid-cols-2">
        {members.map((m) => {
          const role = guideFor(m.role);
          if (!role) return null;
          const mine = new Map(steps.filter((s) => s.member_id === m.id && s.guide === role).map((s) => [s.module, s.misses]));
          const list = guides[role].modules.map((x) => ({ ...x, done: !!m.guide_done_at || mine.has(x.key), misses: mine.get(x.key) ?? 0 }));
          return (
            <li key={m.id} className="card text-sm">
              <p className="flex flex-wrap items-center gap-2"><b className="text-base">{m.name}</b><RoleChip role={m.role} /><span className="ml-auto font-semibold">{list.filter((x) => x.done).length} / {list.length} modules</span></p>
              <ol className="mt-3 space-y-1.5">
                {list.map((x, i) => (
                  <li key={x.key} className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 ${x.done ? "" : "text-slate-500"}`}>
                    <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${x.done ? "bg-indigo-100 text-indigo-800" : "bg-slate-100"}`}>{x.done ? <Icon name="check" size={14} /> : i + 1}</span>
                    {x.title}<span className="sr-only">{x.done ? "finished" : "not finished"}</span>
                    {!!x.misses && <span className="chip bg-amber-100 text-amber-900">{x.misses} wrong, needs help here</span>}
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}
