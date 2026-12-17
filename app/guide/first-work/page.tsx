import Link from "next/link";
import { redirect } from "next/navigation";
import { guides } from "@/lib/guide";
import { submitTest } from "../../actions";
import { Go } from "../../go";
import { Linked, Alert, Shell } from "../../ui";
import { Art } from "../art";
import { Icon } from "../line-icon";
import { lastWork, load, progress } from "../load";

export default async function FirstWork({ searchParams }: PageProps<"/guide/first-work">) {
  const q = await searchParams;
  const { sb, me, pick, own, done } = await load(q.role);
  if (!pick) redirect("/guide");
  if (!progress(pick, own, done).all) redirect(`/guide?role=${pick}`);
  const { title, work: w } = guides[pick];
  const { work, error } = own ? await lastWork(sb, me.id, pick) : { work: null, error: undefined };
  const form = own && !error && (!work || work.status === "again");
  const sent = work && <a className="font-semibold break-all text-indigo-700 underline" href={work.url} target="_blank" rel="noreferrer">{work.url}</a>;
  return (
    <Shell me={me}>
      <Alert error={typeof q.error === "string" ? q.error : error} />
      <div className="mx-auto max-w-2xl">
        <Link href={`/guide?role=${pick}`} className="inline-block py-2 text-sm font-semibold text-indigo-700 underline">All modules</Link>
        <Art name="first-work" className="mt-2 aspect-2/1 rounded-3xl" />
        <p className="hand mt-5 text-2xl text-slate-600">now for real</p>
        <h1 className="mt-1">Your first work</h1>
        <p className="mt-3 text-base text-slate-700">{w.task}</p>
        {!own && <p className="muted mt-2">You are reading the {title.toLowerCase()} guide: nothing is saved or sent from here.</p>}

        {work && (
          <section className={`card mt-6 ${{ sent: "border-amber-300 bg-amber-50", passed: "border-emerald-300 bg-emerald-50", again: "border-orange-300 bg-orange-50" }[work.status]}`}>
            <h2>{{ sent: "Waiting for review", passed: "Passed. Well done", again: "Needs a fix" }[work.status]}</h2>
            <p className="mt-2 text-sm">{{ sent: "The project manager has your work. You get a notification when it is reviewed.", passed: "Your first real work is good. The modules stay open whenever you want to look something up.", again: "Fix what the note says, go through the checklist again and send it." }[work.status]}</p>
            {work.feedback && <p className="mt-3 rounded-2xl bg-white px-4 py-3 text-sm whitespace-pre-line"><b>Feedback:</b> <Linked text={work.feedback} /></p>}
            <p className="mt-3 text-sm">{sent}</p>
          </section>
        )}

        {(form || !own) && (
          <form action={submitTest} className="mt-6 space-y-4">
            <input type="hidden" name="guide" value={pick} />
            <fieldset className="card">
              <legend className="float-left font-display text-xl font-semibold">Self-checklist</legend>
              <ul className="clear-both space-y-2 pt-3">
                {w.checklist.map((t) => (
                  <li key={t}>
                    {own ? <label className="mb-0 flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 px-4 py-2.5 font-medium has-checked:border-indigo-500 has-checked:bg-indigo-50"><input type="checkbox" required />{t}</label>
                      : <p className="flex min-h-12 items-center gap-3 rounded-2xl border border-slate-200 px-4 py-2.5 text-sm"><Icon name="check" size={18} />{t}</p>}
                  </li>
                ))}
              </ul>
            </fieldset>
            {form && (
              <div className="card space-y-4">
                <div><label htmlFor="url">{w.link}</label><input id="url" name="url" type="url" required pattern="https?://.+" placeholder="https://" defaultValue={work?.url} /></div>
                <div><label htmlFor="note">Note for the reviewer (optional)</label><textarea id="note" name="note" rows={3} /></div>
                <Go className="btn w-full">Send for review</Go>
                <p className="muted">All lines must be ticked before you can send.</p>
              </div>
            )}
          </form>
        )}
      </div>
    </Shell>
  );
}
