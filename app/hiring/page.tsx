import Link from "next/link";
import { redirect } from "next/navigation";
import { all, COLUMNS, daysToHire, funnel, since, sources, upcoming, type Interview, type Job, type Person } from "@/lib/hiring";
import { hirer, session, when } from "@/lib/supabase";
import { Alert } from "../ui";
import { caps, JobChips, JobForm, kinds, Stars, tint } from "./parts";

const SHOWN = 6; // rows a list shows before the rest is folded
const cols = "mt-3 grid items-start gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]";
const fold = "cursor-pointer py-2 text-sm font-bold text-slate-600";

/** A list that folds everything after the first rows. */
function Rows({ items }: { items: React.ReactNode[] }) {
  return (
    <>
      <ul className="mt-3 space-y-2">{items.slice(0, SHOWN)}</ul>
      {items.length > SHOWN && <details className="mt-2"><summary className={fold}>Show {items.length - SHOWN} more</summary><ul className="mt-2 space-y-2">{items.slice(SHOWN)}</ul></details>}
    </>
  );
}

/** Managers and HR: every open role, who is where, the work to review and the interviews ahead. */
export default async function Hiring({ searchParams }: PageProps<"/hiring">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [jobs, people, moves, interviews, waiting, mb] = await Promise.all([
    all<Job>((a, b) => sb.from("hire_jobs").select("*").order("created_at", { ascending: false }).order("id").range(a, b)),
    all<Person>((a, b) => sb.from("hire_people").select("id, job_id, name, stage, stage_at, created_at, source, rating, keep").order("id").range(a, b)),
    all<{ person_id: string; from_stage: string; to_stage: string }>((a, b) => sb.from("hire_moves").select("person_id, from_stage, to_stage").order("id").range(a, b)),
    all<Interview>((a, b) => sb.from("hire_interviews").select("*").order("id").range(a, b)),
    all<{ person_id: string }>((a, b) => sb.from("hire_tests").select("person_id").eq("status", "handed").order("id").range(a, b)),
    sb.from("members").select("id, name"),
  ]);
  const open = jobs.filter((j) => j.status === "open");
  const rest = jobs.filter((j) => j.status !== "open");
  const openIds = new Set(open.map((j) => j.id));
  const person = new Map(people.map((p) => [p.id, p]));
  const title = new Map(jobs.map((j) => [j.id, j.title]));
  const name = (id: string | null) => mb.data?.find((m) => m.id === id)?.name;
  const next = upcoming(interviews, people);
  const avg = daysToHire(people);
  const from = sources(people);
  const kept = people.filter((p) => p.keep).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name));
  const facts: [string, number | string, string, string, string?][] = [
    ["Open roles", open.length, "Hiring now", "bg-sky-50"],
    ["In progress", people.filter((p) => openIds.has(p.job_id) && p.stage !== "hired" && p.stage !== "rejected").length, "People in open roles", "bg-violet-50"],
    ["Work to review", waiting.length, waiting.length ? "Open the review page" : "Nothing is waiting", "bg-amber-100", "/hiring/review"],
    ["Interviews", next.length, "Coming up", "bg-pink-50"],
    ["Days to hire", avg ?? "–", avg === null ? "Nobody hired yet" : "Average, from added to hired", "bg-indigo-50"],
  ];

  const JobCard = ({ j }: { j: Job }) => {
    const here = people.filter((p) => p.job_id === j.id);
    const review = waiting.filter((t) => person.get(t.person_id)?.job_id === j.id).length;
    const asked = name(j.created_by);
    return (
      <Link href={`/hiring/${j.id}`} className="card block min-w-0 hover:border-indigo-400">
        <h3 className="font-display text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{j.title}</h3>
        <p className="muted">{kinds[j.kind]}{asked ? ` · asked by ${asked}` : ""} · added {since(j.created_at)}{since(j.created_at) === "today" ? "" : " ago"}</p>
        <JobChips j={j} />
        {!!here.length && <div aria-hidden className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-50">
          {COLUMNS.map((s) => { const n = here.filter((p) => p.stage === s).length; return !!n && <span key={s} className={`${tint[s]} brightness-90`} style={{ flexGrow: n }} />; })}
        </div>}
        <p className="mt-3 flex flex-wrap gap-1.5">
          {COLUMNS.map((s) => { const n = here.filter((p) => p.stage === s).length; return !!n && <span key={s} className={`chip text-slate-800 ${tint[s]}`}>{n} {s}</span>; })}
          {!here.length && <span className="muted">Nobody has applied yet.</span>}
          {!!review && <span className="chip bg-red-600 text-white">{review} to review</span>}
        </p>
      </Link>
    );
  };

  return (
    <>
      <h1>Roles</h1>
      <Alert error={typeof error === "string" ? error : undefined} />

      <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {facts.map(([what, n, note, look, href]) => (
          <div key={what} className={`card relative border-transparent max-md:last:col-span-2 ${look} ${href ? "hover:border-indigo-400" : ""}`}>
            <dt className="text-sm font-bold text-slate-700">{what}</dt>
            <dd className="num mt-2 text-4xl">{n}</dd>
            {/* The link covers the whole tile. */}
            <dd className="mt-2 text-xs text-slate-600">{href ? <Link href={href} className="font-bold underline after:absolute after:inset-0 after:rounded-3xl">{note}</Link> : note}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid items-start gap-x-3 gap-y-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section>
          <h2>Open roles</h2>
          <div className={cols}>
            {open.map((j) => <JobCard key={j.id} j={j} />)}
            <details className="card min-w-0 border-dashed border-slate-300 open:col-span-full" open={!jobs.length}>
              <summary className="cursor-pointer py-2 font-bold">Add a role</summary>
              <JobForm />
            </details>
          </div>
          {!!rest.length && (
            <details className="mt-3">
              <summary className={fold}>Paused and closed roles ({rest.length})</summary>
              <div className={cols}>{rest.map((j) => <JobCard key={j.id} j={j} />)}</div>
            </details>
          )}
        </section>

        <section className="card min-w-0">
          <h2>Upcoming interviews</h2>
          {next.length ? (
            <Rows items={next.map((i) => {
              const p = person.get(i.person_id)!;
              const who = name(i.with_id);
              return (
                <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3.5 py-2 text-sm">
                  <Link href={`/hiring/${p.job_id}`} className="group min-w-0 flex-1 py-1">
                    <span className={caps}>{when(i.at)}</span>
                    <span className="block truncate font-bold group-hover:underline">{p.name}</span>
                    <span className="muted block truncate">{title.get(p.job_id)}{who ? ` · with ${who}` : ""}</span>
                  </Link>
                  {i.link && <a href={i.link} target="_blank" rel="noreferrer" aria-label={`Join the interview with ${p.name}`} className="btn-plain min-h-10 shrink-0 px-4 py-2 text-sm">Join</a>}
                </li>
              );
            })} />
          ) : <p className="muted mt-2">None planned. Open a candidate to add one.</p>}
        </section>
      </div>

      <div className="mt-6 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        <section className="card min-w-0">
          <h2>How far people get</h2>
          <p className="muted">All roles together. The % is the share of the stage before.</p>
          {people.length ? (
            <ol className="mt-4 space-y-3">
              {funnel(people, moves).map((s) => (
                <li key={s.stage} className="grid grid-cols-[5.5rem_1fr_2.5rem_3rem] items-center gap-2 text-sm">
                  <span className="font-semibold capitalize">{s.stage}</span>
                  <span aria-hidden className="h-3 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-400" style={{ width: `${(100 * s.count) / people.length}%` }} /></span>
                  <span className="num text-right text-lg">{s.count}</span>
                  <span className="text-right text-xs font-semibold text-slate-600">{s.share === null ? "" : `${s.share}%`}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted mt-2">Nobody has been added yet.</p>}
        </section>

        <section className="card min-w-0">
          <h2>Where people come from</h2>
          <p className="muted">How many applied, and how many of them were hired.</p>
          {from.length ? (
            <Rows items={from.map((s) => (
              <li key={s.name} className="grid grid-cols-[minmax(0,1fr)_6rem_2.5rem_4rem] items-center gap-2 text-sm">
                <span className="truncate font-semibold">{s.name}</span>
                <span aria-hidden className="h-3 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(100 * s.count) / from[0].count}%` }} /></span>
                <span className="num text-right text-lg">{s.count}</span>
                <span className="text-right text-xs font-semibold text-slate-600">{s.hired} hired</span>
              </li>
            ))} />
          ) : <p className="muted mt-2">Nobody has been added yet.</p>}
        </section>

        <section className="card min-w-0 md:max-xl:col-span-2">
          <h2>Kept for later</h2>
          <p className="muted">Good people to ask again when a new role opens.</p>
          {kept.length ? (
            <Rows items={kept.map((p) => (
              <li key={p.id}>
                <Link href={`/hiring/${p.job_id}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5 text-sm hover:bg-slate-100">
                  <span className="min-w-0 flex-1"><b className="block truncate">{p.name}</b><span className="muted block truncate">{title.get(p.job_id)} · {p.stage}</span></span>
                  <Stars n={p.rating} />
                </Link>
              </li>
            ))} />
          ) : <p className="muted mt-2">Nobody yet. Open a candidate and tap Keep for later.</p>}
        </section>
      </div>
    </>
  );
}
