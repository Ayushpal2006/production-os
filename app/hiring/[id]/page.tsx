import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { jdOf, type Job } from "@/lib/hiring";
import { hirer, session } from "@/lib/supabase";
import { deleteJob, setJobPublic } from "../../actions";
import { Go } from "../../go";
import { Alert } from "../../ui";
import { CopyLink } from "../board-copy";
import { Jd, JobForm } from "../parts";

/** Managers and HR: the settings of one role. Its candidates are on the board. */
export default async function Role({ params, searchParams }: PageProps<"/hiring/[id]">) {
  const [{ id }, { error }, h] = await Promise.all([params, searchParams, headers()]);
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [{ data }, bank] = await Promise.all([sb.from("hire_jobs").select("*").eq("id", id).maybeSingle(), sb.from("hire_bank").select("kind, role, title, url").eq("kind", "link").order("title")]);
  if (!data) notFound();
  const j = data as Job;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/hiring/more" className="inline-block py-2 text-sm font-bold underline">← More</Link>
      <h1 className="text-3xl [overflow-wrap:anywhere] sm:text-4xl">{j.title}</h1>
      <Alert error={typeof error === "string" ? error : undefined} />
      <p className="mt-3"><Link href={`/hiring?role=${id}`} className="btn min-h-10 px-4 py-2 text-sm">See the candidates</Link> <Jd url={jdOf(bank.data ?? [], j.title)} role={j.title} /></p>
      <div className={`card mt-4 ${j.public ? "bg-indigo-50" : ""}`}>
        <form action={setJobPublic} className="flex items-center justify-between gap-3">
          <input type="hidden" name="job" value={id} />
          <p className="text-sm"><b id="public-name" className="block">Public apply page</b><span id="public-does" className="text-slate-600">{!j.public ? "Off. Only you can add people." : j.status === "open" ? "On. Anyone with the link can apply." : "On, but nobody can apply until the status is Open."}</span></p>
          <Go name="on" value={j.public ? "0" : "1"} role="switch" aria-checked={j.public} aria-labelledby="public-name" aria-describedby="public-does" className="grid h-10 w-16 shrink-0 cursor-pointer place-items-center">
            <span className={`flex h-8 w-14 rounded-full p-1 ${j.public ? "justify-end bg-indigo-500" : "bg-slate-500"}`}><span className="h-6 w-6 rounded-full bg-white shadow" /></span>
          </Go>
        </form>
        {j.public && <div className="mt-3"><CopyLink url={`${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}/apply/${id}`} what="apply page" /></div>}
      </div>
      <section className="card mt-3">
        <JobForm j={j} />
        <form action={deleteJob} className="mt-4 border-t border-slate-100 pt-3">
          <input type="hidden" name="id" value={id} />
          <label className="flex items-start gap-2 font-normal"><input type="checkbox" required className="mt-0.5" /> Delete this role and everyone on it. This cannot be undone. To keep them, set the status to Closed.</label>
          <Go className="mt-2 min-h-10 w-full py-2 text-sm font-semibold text-red-700">Delete role</Go>
        </form>
      </section>
    </div>
  );
}
