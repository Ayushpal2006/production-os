import { redirect } from "next/navigation";
import { all, COLUMNS, type Job } from "@/lib/hiring";
import { hirer, session } from "@/lib/supabase";
import { Art } from "../guide/art";
import { Alert } from "../ui";
import { caps, Roles, stageArt, tint } from "./parts";

/** Hiring opens on a board: the newest open role, or the empty board until there is one. */
export default async function Hiring({ searchParams }: PageProps<"/hiring">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const jobs = await all<Job>((a, b) => sb.from("hire_jobs").select("*").order("created_at", { ascending: false }).order("id").range(a, b));
  const first = jobs.find((j) => j.status === "open");
  if (first) redirect(`/hiring/${first.id}${typeof error === "string" ? `?error=${encodeURIComponent(error)}` : ""}`);
  return (
    <>
      <h1>Hiring</h1>
      <Alert error={typeof error === "string" ? error : undefined} />
      <p className="muted mt-2 mb-4">Add a role first. Its people then move across this board, from Applied to Hired.</p>
      <Roles jobs={jobs} />
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {COLUMNS.map((s) => (
          <section key={s} aria-label={s} className={`rounded-3xl p-2 ${tint[s]}`}>
            <Art name={stageArt[s]} className="h-28 rounded-2xl" />
            <h2 className={`flex justify-between px-2 pt-3 pb-2 font-sans ${caps} text-slate-700!`}>{s}<span>0</span></h2>
            <p className="rounded-2xl border border-dashed border-slate-500/40 px-2 py-10 text-center text-xs text-slate-600">Nobody here</p>
          </section>
        ))}
      </div>
    </>
  );
}
