import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { all, since, type Job, type Person, type Work } from "@/lib/hiring";
import { hirer, session, today } from "@/lib/supabase";
import { recordWork, reviewWork } from "../../actions";
import { Go } from "../../go";
import { Alert, Linked, shortDate } from "../../ui";
import { caps } from "../parts";
import { Copy } from "./copy";

const MAX = 40; // cards shown at once: the next ones move up as these are cleared
const small = "btn-plain min-h-10 px-4 py-2 text-sm";
const outcomes = [["interview", "To interview", "btn"], ["offer", "Offer now", "btn-plain"], ["again", "Ask for a fix", "btn-plain"], ["rejected", "Reject", "btn-plain text-red-700"]] as const;

/** WhatsApp wants the country code. A number of ten digits is an Indian one written without it. */
const waNumber = (phone: string) => phone.replace(/\D/g, "").replace(/^0+/, "").replace(/^(\d{10})$/, "91$1");

/** Managers and HR: every assignment that came back, oldest first, with its review on the same card. */
export default async function Review({ searchParams }: PageProps<"/hiring/review">) {
  const { error, job } = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [open, people, jobs, rv, head] = await Promise.all([
    all<Work>((a, b) => sb.from("hire_tests").select("*").in("status", ["sent", "handed"]).order("handed_at").order("id").range(a, b)),
    all<Person>((a, b) => sb.from("hire_people").select("id, job_id, name, email, phone, cv_url, work_url").order("id").range(a, b)),
    all<Pick<Job, "id" | "title">>((a, b) => sb.from("hire_jobs").select("id, title").order("title").order("id").range(a, b)),
    // With a role picked, more are read, so its latest 30 are not hidden behind other roles.
    sb.from("hire_tests").select("*").in("status", ["passed", "failed"]).order("reviewed_at", { ascending: false }).limit(job ? 1000 : 30),
    headers(),
  ]);
  if (rv.error) throw new Error(rv.error.message);
  const only = jobs.find((j) => j.id === job);
  const back = only ? `/hiring/review?job=${only.id}` : "/hiring/review";
  const personOf = new Map(people.map((p) => [p.id, p]));
  const titleOf = new Map(jobs.map((j) => [j.id, j.title]));
  const withPerson = (list: Work[]) => list.flatMap((t) => { const p = personOf.get(t.person_id); return p && (!only || p.job_id === only.id) ? [{ t, p }] : []; });
  const rows = withPerson(open);
  const queue = rows.filter(({ t }) => t.status === "handed");
  // Earliest due date first, so the late ones are on top; without a date they come last.
  const out = rows.filter(({ t }) => t.status === "sent").sort((a, b) => (a.t.due ?? "9").localeCompare(b.t.due ?? "9") || a.t.sent_at.localeCompare(b.t.sent_at));
  const done = withPerson((rv.data ?? []) as Work[]).slice(0, 30);
  const origin = `${head.get("x-forwarded-proto") ?? "https"}://${head.get("host")}`;
  const role = (p: Person) => <Link href={`/hiring?role=${p.job_id}`} className="underline">{titleOf.get(p.job_id)}</Link>;

  const Card = ({ t, p }: { t: Work; p: Person }) => {
    const waits = since(t.handed_at ?? t.sent_at);
    return (
      <li className="card grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-8">
        <div className="min-w-0">
          <p className={caps}>{waits === "today" ? "Came in today" : `Waiting ${waits}`}</p>
          <h3 className="mt-1 font-display text-2xl leading-tight font-semibold [overflow-wrap:anywhere]">{p.name}</h3>
          <p className="muted [overflow-wrap:anywhere]">For {role(p)}</p>
          {t.work_url && <a href={t.work_url} target="_blank" rel="noreferrer" className="btn mt-4 w-full sm:w-auto">Open the work ↗<span className="sr-only"> of {p.name}, in a new tab</span></a>}
          {t.work_note && <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm"><p className={caps}>Their note</p><p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={t.work_note} /></p></div>}
          {t.feedback && <div className="mt-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900"><p className="font-bold">You asked for this fix before</p><p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={t.feedback} /></p></div>}
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer py-2.5 font-bold [overflow-wrap:anywhere]">Assignment: {t.title}</summary>
            <p className="[overflow-wrap:anywhere] whitespace-pre-line text-slate-700"><Linked text={t.body ?? "No brief was written."} /></p>
            {t.url && <a href={t.url} target="_blank" rel="noreferrer" className="mt-1 inline-block py-2 font-bold underline">File for the assignment ↗</a>}
          </details>
          {(p.cv_url || p.work_url) && (
            <p className="mt-2 flex flex-wrap gap-2">
              {p.cv_url && <a href={p.cv_url} target="_blank" rel="noreferrer" aria-label={`CV of ${p.name}`} className={small}>CV ↗</a>}
              {p.work_url && <a href={p.work_url} target="_blank" rel="noreferrer" aria-label={`Earlier work of ${p.name}`} className={small}>Earlier work ↗</a>}
            </p>
          )}
        </div>

        <form action={reviewWork} className="min-w-0 space-y-4 border-t border-slate-100 pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="back" value={back} />
          <fieldset>
            <legend className="mb-1 text-sm font-bold text-slate-700">Score, 5 is best</legend>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="relative mb-0 grid h-12 min-w-0 flex-1 cursor-pointer place-items-center rounded-xl border border-slate-300 bg-white text-base hover:bg-slate-50 has-checked:border-indigo-600 has-checked:bg-indigo-600 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 has-focus-visible:ring-offset-2">
                  <input type="radio" name="score" value={n} className="sr-only" />{n}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={`fb-${t.id}`}>Feedback</label>
            <textarea id={`fb-${t.id}`} name="feedback" rows={3} aria-describedby={`fbw-${t.id}`} />
            <p id={`fbw-${t.id}`} className="mt-1 text-xs text-slate-500">Needed when you ask for a fix, and the candidate then reads it. Otherwise only your team sees it.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {outcomes.map(([next, name, look]) => <Go key={next} name="next" value={next} aria-label={`${name}: ${p.name}`} className={`${look} px-3 text-sm`}>{name}</Go>)}
          </div>
          {p.email ? <label className="mb-0 flex min-h-10 items-center gap-2 font-medium"><input type="checkbox" name="mail" defaultChecked /> Email them when I ask for a fix</label>
            : <p className="text-xs text-slate-500">There is no email for this person. If you ask for a fix, send them the link yourself.</p>}
        </form>
      </li>
    );
  };

  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Review work</h1>
      <p className="muted mt-1">{only ? <>Only {only.title}. <Link href="/hiring/review" className="inline-block py-2 font-bold underline">Show every role</Link></> : "Open the work, give a score, and pick what happens next. The longest waiting is on top."}</p>
      <Alert error={typeof error === "string" ? error : undefined} />

      <div className="mt-5 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <section className="min-w-0">
          <h2>Waiting for your review ({queue.length})</h2>
          {queue.length ? <ul className="mt-3 space-y-4">{queue.slice(0, MAX).map(({ t, p }) => <Card key={t.id} t={t} p={p} />)}</ul>
            : <p className="card mt-3 text-sm text-slate-600">Nothing is waiting. Work shows up here as soon as a candidate sends it.</p>}
          {queue.length > MAX && <p className="muted mt-3 text-center">{queue.length - MAX} more will show as you clear these.</p>}
        </section>

        <div className="min-w-0 space-y-6">
          <section>
            <h2>Sent, not back yet ({out.length})</h2>
            {out.length ? (
              <ul className="mt-3 space-y-3">
                {out.map(({ t, p }) => {
                  const link = `${origin}/assignment/${t.token}`;
                  const text = `Hello ${p.name.split(" ")[0]}. ${t.feedback ? "Your assignment needs one more round. What to fix is on this page" : `Here is your assignment for ${titleOf.get(p.job_id)}`}: ${link}`;
                  const late = !!t.due && t.due < today();
                  return (
                    <li key={t.id} className="card p-4 text-sm">
                      <p className="font-bold [overflow-wrap:anywhere]">{p.name}</p>
                      <p className="muted [overflow-wrap:anywhere]">{t.title} · {role(p)}</p>
                      <p className="mt-2 flex flex-wrap gap-1.5 empty:hidden">
                        {t.due && <span className={`chip ${late ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}`}>{late ? "Late, was due" : "Due"} {shortDate(t.due)}</span>}
                        {t.feedback && <span className="chip bg-amber-100 text-amber-900">Fix asked</span>}
                      </p>
                      <p className="mt-3 flex flex-wrap gap-2">
                        <Copy text={link} label={`assignment of ${p.name}`} className={`${small} cursor-pointer`} />
                        {p.phone && <a href={`https://wa.me/${waNumber(p.phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label={`Send the link to ${p.name} on WhatsApp`} className={small}>WhatsApp</a>}
                      </p>
                      <details className="mt-1">
                        <summary className="cursor-pointer py-2.5 font-bold">Work came another way?</summary>
                        <form action={recordWork} className="space-y-2">
                          <input type="hidden" name="id" value={t.id} />
                          <input type="hidden" name="back" value={back} />
                          <label htmlFor={`url-${t.id}`}>Link to the work they sent</label>
                          <input id={`url-${t.id}`} name="url" type="url" pattern="https?://.+" title="A link that starts with https://" placeholder="https://" required />
                          <Go className={`${small} w-full`}>Add for review</Go>
                        </form>
                      </details>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="card mt-3 text-sm text-slate-600">No assignment is out. Give one from a role&apos;s page.</p>}
          </section>

          <details className="card p-4">
            <summary className="cursor-pointer py-1 font-bold">Reviewed ({done.length === 30 ? "latest 30" : done.length})</summary>
            {done.length ? (
              <ul className="mt-3 space-y-2 text-sm">
                {done.map(({ t, p }) => (
                  <li key={t.id} className="rounded-2xl bg-slate-50 px-3.5 py-3">
                    <p className="flex items-start justify-between gap-2"><b className="min-w-0 [overflow-wrap:anywhere]">{p.name}</b><span className={`chip shrink-0 ${t.status === "passed" ? "bg-emerald-100 text-emerald-900" : "bg-slate-200 text-slate-800"}`}>{t.status === "passed" ? "Passed" : "Rejected"}</span></p>
                    <p className="muted [overflow-wrap:anywhere]">{t.title} · {role(p)}{t.score ? ` · ${t.score} of 5` : ""}</p>
                    {t.feedback && <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={t.feedback} /></p>}
                    {t.work_url && <a href={t.work_url} target="_blank" rel="noreferrer" aria-label={`Open the work of ${p.name}`} className="inline-block py-2 font-bold underline">Open the work ↗</a>}
                  </li>
                ))}
              </ul>
            ) : <p className="muted mt-2">Nothing has been reviewed yet.</p>}
          </details>
        </div>
      </div>
    </>
  );
}
