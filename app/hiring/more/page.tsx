import Link from "next/link";
import { redirect } from "next/navigation";
import { all, jdOf, type Bank, type Job } from "@/lib/hiring";
import { hirer, session } from "@/lib/supabase";
import { Art } from "../../guide/art";
import { Alert } from "../../ui";
import { Jd, JobForm, Pop, statuses } from "../parts";

const row = "flex min-h-12 items-center justify-between gap-3 rounded-xl px-3 font-bold hover:bg-slate-50";

/** Managers and HR: everything about hiring that is not needed every day, so the board stays clean. */
export default async function More({ searchParams }: PageProps<"/hiring/more">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [jobs, bank] = await Promise.all([
    all<Pick<Job, "id" | "title" | "status">>((a, b) => sb.from("hire_jobs").select("id, title, status").order("created_at", { ascending: false }).order("id").range(a, b)),
    all<Pick<Bank, "id" | "kind" | "role" | "title" | "url">>((a, b) => sb.from("hire_bank").select("id, kind, role, title, url").order("title").order("id").range(a, b)),
  ]);
  // The shared links first, then the file of each assignment.
  const links = [...bank.filter((b) => b.kind === "link"), ...bank.filter((b) => b.kind === "assignment" && b.url)];
  return (
    <>
      <h1 className="text-3xl sm:text-4xl">More</h1>
      <Alert error={typeof error === "string" ? error : undefined} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {([["/hiring/bank", "Assignments and questions", "What you send and what you ask", "read-then-record"], ["/hiring/numbers", "Numbers", "How hiring is going", "facts"]] as const).map(([href, name, what, art]) => (
          <Link key={href} href={href} className="card flex items-center gap-4 hover:border-indigo-400">
            <span className="w-28 shrink-0"><Art name={art} className="rounded-xl" /></span>
            <span className="min-w-0"><b className="block text-lg leading-snug">{name}</b><span className="muted">{what}</span></span>
          </Link>
        ))}
      </div>
      <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
        <section className="card min-w-0">
          <div className="flex items-center justify-between gap-3"><h2>Roles</h2><button type="button" popoverTarget="new-role" className="btn min-h-10 px-4 py-2 text-sm">+ Add a role</button></div>
          <ul className="mt-3">
            {jobs.map((j) => <li key={j.id} className="flex items-center gap-1"><Link href={`/hiring/${j.id}`} className={`${row} min-w-0 flex-1`}><span className="min-w-0 [overflow-wrap:anywhere]">{j.title}</span><span className="muted shrink-0 font-medium">{statuses[j.status]} →</span></Link><Jd url={jdOf(bank, j.title)} role={j.title} /></li>)}
          </ul>
          {!jobs.length && <p className="muted">No role yet. Add the first one.</p>}
        </section>
        <section className="card min-w-0">
          <div className="flex min-h-10 items-center justify-between gap-3"><h2>Links</h2><Link href="/hiring/bank" className="py-2 text-sm font-bold underline">Add or change</Link></div>
          <ul className="mt-3">
            {links.map((b) => <li key={b.id}><a href={b.url!} target="_blank" rel="noreferrer" className={row}><span className="min-w-0 [overflow-wrap:anywhere]">{b.kind === "assignment" ? `Assignment: ${b.title}` : b.title}</span><span aria-hidden>↗</span></a></li>)}
          </ul>
          {!links.length && <p className="muted">No links yet.</p>}
        </section>
      </div>
      <Pop id="new-role" title="Add a role"><JobForm /></Pop>
    </>
  );
}
