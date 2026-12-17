import { redirect } from "next/navigation";
import { all, COLUMNS, type Job } from "@/lib/hiring";
import { hirer, session } from "@/lib/supabase";
import { Alert } from "../ui";
import { Column, Roles, strip } from "./parts";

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
      <h1 className="sr-only">Hiring</h1>
      <Alert error={typeof error === "string" ? error : undefined} />
      <Roles jobs={jobs}><button type="button" popoverTarget="new-role" className="btn min-h-10 px-4 py-2 text-sm">Add a role</button></Roles>
      <div className={strip}>{COLUMNS.map((s) => <Column key={s} stage={s} count={0} />)}</div>
    </>
  );
}
