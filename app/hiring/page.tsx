import Link from "next/link";
import { redirect } from "next/navigation";
import { all, COLUMNS, daysToHire, funnel, upcoming, type Interview, type Job, type Person } from "@/lib/hiring";
import { hirer, session, when } from "@/lib/supabase";
import { Alert, Shell } from "../ui";
import { caps, JobChips, JobForm, kinds } from "./parts";

/** Managers only: every open role, who is where, and the interviews ahead. */
export default async function Hiring({ searchParams }: PageProps<"/hiring">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [jobs, people, moves, interviews, mb] = await Promise.all([
    all<Job>((a, b) => sb.from("hire_jobs").select("*").order("created_at", { ascending: false }).order("id").range(a, b)),
    all<Person>((a, b) => sb.from("hire_people").select("id, job_id, name, stage, stage_at, created_at").order("id").range(a, b)),
    all<{ person_id: string; from_stage: string; to_stage: string }>((a, b) => sb.from("hire_moves").select("person_id, from_stage, to_stage").order("id").range(a, b)),
    all<Interview>((a, b) => sb.from("hire_interviews").select("*").order("id").range(a, b)),
    sb.from("members").select("id, name"),
  ]);
  const open = jobs.filter((j) => j.status === "open");
  const rest = jobs.filter((j) => j.status !== "open");
  const openIds = new Set(open.map((j) => j.id));
  const next = upcoming(interviews, people);
  const avg = daysToHire(people);
  const steps = funnel(people, moves);
  const facts = [
    ["Open roles", open.length, "Hiring now"],
    ["In progress", people.filter((p) => openIds.has(p.job_id) && p.stage !== "hired" && p.stage !== "rejected").length, "People in open roles"],
    ["Interviews", next.length, "Coming up"],
    ["Days to hire", avg ?? "–", avg === null ? "Nobody hired yet" : "Average, from added to hired"],
  ] as const;

  const JobCard = ({ j }: { j: Job }) => {
    const here = people.filter((p) => p.job_id === j.id);
    return (
      <Link href={`/hiring/${j.id}`} className="card block min-w-0 hover:border-indigo-400">
        <h3 className="font-display text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{j.title}</h3>
        <p className="muted">{kinds[j.kind]} · {here.length} {here.length === 1 ? "person" : "people"}</p>
        <JobChips j={j} />
        <dl className="mt-4 grid grid-cols-6 gap-1 rounded-2xl bg-slate-50 px-1 py-2.5 text-center">
          {COLUMNS.map((s) => {
            const n = here.filter((p) => p.stage === s).length;
            return <div key={s} className="flex min-w-0 flex-col-reverse"><dt className="text-[10px] font-semibold text-slate-500 capitalize">{s}</dt><dd className={`num text-xl ${n ? "" : "text-slate-300"}`}>{n}</dd></div>;
          })}
        </dl>
      </Link>
    );
  };

  return (
    <Shell me={me}>
      <h1>Hiring</h1>
      <p className="muted mt-1">Only the project manager and co-founders see this page.</p>
      <Alert error={typeof error === "string" ? error : undefined} />

      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {facts.map(([name, n, what]) => (
          <div key={name} className="card">
            <dt className={caps}>{name}</dt>
            <dd className="num mt-3 text-4xl sm:text-5xl">{n}</dd>
            <dd className="mt-2 text-xs text-slate-500">{what}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8">
        <h2>Open roles</h2>
        {open.length ? <div className="mt-3 grid gap-3 md:grid-cols-2">{open.map((j) => <JobCard key={j.id} j={j} />)}</div>
          : <p className="card mt-3 text-sm text-slate-600">No open role. Add the first one below.</p>}
        <details className="card mt-3" open={!jobs.length}>
          <summary className="cursor-pointer font-bold">Add a role</summary>
          <JobForm />
        </details>
        {!!rest.length && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-bold text-slate-600">Paused and closed roles ({rest.length})</summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">{rest.map((j) => <JobCard key={j.id} j={j} />)}</div>
          </details>
        )}
      </section>

      <div className="mt-8 grid items-start gap-3 md:grid-cols-2">
        <section className="card min-w-0">
          <h2>Upcoming interviews</h2>
          {next.length ? (
            <ul className="mt-3 space-y-2">
              {next.map((i) => {
                const p = people.find((x) => x.id === i.person_id)!;
                const who = mb.data?.find((m) => m.id === i.with_id)?.name;
                return (
                  <li key={i.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3.5 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className={caps}>{when(i.at)}</p>
                      <Link href={`/hiring/${p.job_id}`} className="mt-0.5 block truncate font-bold hover:underline">{p.name}</Link>
                      <p className="muted truncate">{jobs.find((j) => j.id === p.job_id)?.title}{who ? ` · with ${who}` : ""}</p>
                    </div>
                    {i.link && <a href={i.link} target="_blank" rel="noreferrer" className="btn-plain min-h-10 shrink-0 px-4 py-2 text-sm">Join</a>}
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted mt-2">None planned. Open a candidate to add one.</p>}
        </section>

        <section className="card min-w-0">
          <h2>How far people get</h2>
          <p className="muted">All roles together. The % is the share of the stage before.</p>
          {people.length ? (
            <ol className="mt-4 space-y-3">
              {steps.map((s) => (
                <li key={s.stage} className="grid grid-cols-[4.5rem_1fr_2.5rem_3rem] items-center gap-2 text-sm">
                  <span className="font-semibold capitalize">{s.stage}</span>
                  <span aria-hidden className="h-3 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-400" style={{ width: `${(100 * s.count) / people.length}%` }} /></span>
                  <span className="num text-right text-lg">{s.count}</span>
                  <span className="text-right text-xs font-semibold text-slate-500">{s.share === null ? "" : `${s.share}%`}</span>
                </li>
              ))}
            </ol>
          ) : <p className="muted mt-2">Nobody has been added yet.</p>}
        </section>
      </div>
    </Shell>
  );
}
