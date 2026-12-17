import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { all, COLUMNS, nextStage, since, type HireStage, type Interview, type Job, type Person } from "@/lib/hiring";
import { admin, session, when } from "@/lib/supabase";
import { addInterview, addPerson, deleteInterview, deleteJob, deletePerson, movePerson, pastePeople, updatePerson } from "../../actions";
import { Go } from "../../go";
import { Alert, Shell } from "../../ui";
import { caps, JobChips, JobForm, kinds } from "../parts";

const MAX = 40; // cards a stage shows before "Show more": every card carries its own sheet, so hundreds at once are slow on a phone

function PersonFields({ p }: { p?: Person }) {
  const at = p?.id ?? "new";
  const field = (name: "name" | "email" | "phone" | "cv_url" | "work_url" | "source", label: string, rest: React.ComponentProps<"input"> = {}) => (
    <div><label htmlFor={`${name}-${at}`}>{label}</label><input id={`${name}-${at}`} name={name} defaultValue={p?.[name] ?? ""} {...rest} /></div>
  );
  return (
    <>
      {field("name", "Name", { required: true })}
      {field("email", "Email", { type: "email" })}
      {field("phone", "Phone", { type: "tel" })}
      {field("source", "Where they found us", { placeholder: "Instagram, a friend" })}
      {field("cv_url", "CV link", { type: "url", placeholder: "https://" })}
      {field("work_url", "Work link", { type: "url", placeholder: "https://" })}
      <div className="sm:col-span-2"><label htmlFor={`note-${at}`}>Note</label><textarea id={`note-${at}`} name="note" rows={3} defaultValue={p?.note ?? ""} /></div>
    </>
  );
}

const Stars = ({ n }: { n: number | null }) => (n ? <span role="img" aria-label={`Rated ${n} of 5`} className="text-amber-500">{"★".repeat(n)}<span className="text-slate-300">{"★".repeat(5 - n)}</span></span> : null);

/** Managers only: one role, its candidates by stage, and a sheet for each candidate. */
export default async function Role({ params, searchParams }: PageProps<"/hiring/[id]">) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const { sb, me } = await session();
  if (!admin(me)) redirect("/");
  const { data } = await sb.from("hire_jobs").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const j = data as Job;
  const [people, interviews, mb] = await Promise.all([
    all<Person>((a, b) => sb.from("hire_people").select("*").eq("job_id", id).order("rating", { ascending: false, nullsFirst: false }).order("stage_at").order("id").range(a, b)),
    all<Interview>((a, b) => sb.from("hire_interviews").select("*").order("at").order("id").range(a, b)),
    sb.from("members").select("id, name").order("name"),
  ]);
  const members = mb.data ?? [];
  const max = Math.max(MAX, Number(q.n) || 0);
  const small = "btn-plain min-h-10 px-4 py-2 text-sm";
  const ids = (p?: Person) => <><input type="hidden" name="job" value={id} />{p && <input type="hidden" name="id" value={p.id} />}</>;
  const links = (p: Person, look: string) => ([["CV", p.cv_url], ["Work", p.work_url]] as const).map(([name, url]) => url && <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={`${name} of ${p.name}`} className={look}>{name} ↗</a>);

  const Sheet = ({ p }: { p: Person }) => {
    const talks = interviews.filter((i) => i.person_id === p.id);
    const facts = [
      ["Email", p.email && <a className="underline" href={`mailto:${p.email}`}>{p.email}</a>],
      ["Phone", p.phone && <a className="underline" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a>],
      ["Found us through", p.source], ["Added", when(p.created_at)],
    ] as const;
    return (
      <div id={`p-${p.id}`} popover="auto" className="m-auto w-[min(94vw,34rem)] overflow-hidden rounded-3xl border border-slate-200 bg-white text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40">
        {/* The inner box scrolls, so the scrollbar does not cut the round corners. */}
        <div className="max-h-[88dvh] overflow-y-auto overscroll-contain p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={caps}>{p.stage} · {since(p.stage_at)}</p>
              <h2 className="mt-1 text-2xl [overflow-wrap:anywhere]">{p.name}</h2>
              <Stars n={p.rating} />
            </div>
            <button type="button" popoverTarget={`p-${p.id}`} popoverTargetAction="hide" aria-label="Close" className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-100 text-lg hover:bg-slate-200">×</button>
          </div>
          <dl className="mt-4 grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
            {facts.map(([k, v]) => v && <div key={k} className="min-w-0"><dt className={caps}>{k}</dt><dd className="mt-0.5 [overflow-wrap:anywhere]">{v}</dd></div>)}
            {p.note && <div className="sm:col-span-2"><dt className={caps}>Note</dt><dd className="mt-0.5 [overflow-wrap:anywhere] whitespace-pre-line">{p.note}</dd></div>}
          </dl>
          {(p.cv_url || p.work_url) && <p className="mt-3 flex gap-2">{links(p, small)}</p>}

          <form action={movePerson} className="mt-5">
            {ids(p)}
            <p className={caps}>Move to</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLUMNS.filter((s) => s !== p.stage).map((s) => <Go key={s} name="stage" value={s} className={`${s === nextStage(p.stage) ? "btn" : "btn-plain"} min-h-10 px-4 py-2 text-sm capitalize ${s === "rejected" ? "text-red-700" : ""}`}>{s}</Go>)}
            </div>
          </form>

          <div className="mt-5">
            <p className={caps}>Interviews</p>
            <ul className="mt-2 space-y-2">
              {talks.map((i) => (
                <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3.5 py-2">
                  <span className="min-w-0 flex-1"><b>{when(i.at)}</b>{i.with_id ? ` with ${members.find((m) => m.id === i.with_id)?.name ?? "someone"}` : ""}</span>
                  {i.link && <a href={i.link} target="_blank" rel="noreferrer" className="font-bold underline">Join</a>}
                  <form action={deleteInterview}><input type="hidden" name="job" value={id} /><input type="hidden" name="id" value={i.id} /><Go aria-label={`Remove the interview on ${when(i.at)}`} className="grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-200">×</Go></form>
                </li>
              ))}
            </ul>
            <details className="mt-2">
              <summary className="cursor-pointer font-bold">Add an interview</summary>
              <form action={addInterview} className="mt-3 grid gap-3 sm:grid-cols-2">
                {ids(p)}
                <div><label htmlFor={`at-${p.id}`}>Date and time (India)</label><input id={`at-${p.id}`} name="at" type="datetime-local" required /></div>
                <div><label htmlFor={`with-${p.id}`}>With</label><select id={`with-${p.id}`} name="with"><option value="">Not decided</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
                <div className="sm:col-span-2"><label htmlFor={`link-${p.id}`}>Meeting link</label><input id={`link-${p.id}`} name="link" type="url" placeholder="https://" /></div>
                <Go className="btn-plain sm:col-span-2">Add interview</Go>
              </form>
            </details>
          </div>

          <details className="mt-4 border-t border-slate-100 pt-4">
            <summary className="cursor-pointer font-bold">Edit and rate</summary>
            {/* A new key after each save: a <select> would otherwise fall back to its old value and the next save would write it back. */}
            <form key={JSON.stringify(p)} action={updatePerson} className="mt-3 grid gap-3 sm:grid-cols-2">
              {ids(p)}
              <div className="sm:col-span-2"><label htmlFor={`rating-${p.id}`}>Rating</label><select id={`rating-${p.id}`} name="rating" defaultValue={p.rating ?? ""}><option value="">Not rated</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} of 5</option>)}</select></div>
              <PersonFields p={p} />
              <Go className="btn sm:col-span-2">Save</Go>
            </form>
            <form action={deletePerson} className="mt-4 border-t border-slate-100 pt-3">
              {ids(p)}
              <label className="flex items-start gap-2 font-normal"><input type="checkbox" required className="mt-0.5" /> Delete this candidate with their interviews and history. This cannot be undone.</label>
              <Go className="mt-2 w-full py-2 text-sm font-semibold text-red-700">Delete candidate</Go>
            </form>
          </details>
        </div>
      </div>
    );
  };

  const Column = ({ stage }: { stage: HireStage }) => {
    const here = people.filter((p) => p.stage === stage);
    const next = nextStage(stage);
    return (
      <section aria-label={stage} className={`w-64 shrink-0 snap-start rounded-3xl border border-slate-200 p-2 lg:w-auto lg:min-w-0 ${stage === "hired" ? "bg-indigo-50" : "bg-white/70"}`}>
        <h3 className={`flex justify-between px-2 pt-1.5 pb-3 ${caps}`}>{stage}<span>{here.length}</span></h3>
        <ul className="space-y-2">
          {here.slice(0, max).map((p) => (
            <li key={p.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
              <button type="button" popoverTarget={`p-${p.id}`} className="block w-full cursor-pointer text-left">
                <span className="line-clamp-2 leading-snug font-bold [overflow-wrap:anywhere] hover:underline">{p.name}</span>
                <span className="block text-xs"><Stars n={p.rating} /></span>
                <span className="block text-xs text-slate-500">{since(p.stage_at) === "today" ? "Since today" : `${since(p.stage_at)} here`}</span>
              </button>
              {(p.cv_url || p.work_url) && <p className="mt-2 flex flex-wrap gap-1.5">{links(p, "chip bg-slate-100 text-slate-700 hover:bg-slate-200")}</p>}
              {next && (
                <form action={movePerson} className="mt-2.5">
                  {ids(p)}<input type="hidden" name="stage" value={next} />
                  <Go aria-label={`Move ${p.name} to ${next}`} className="min-h-9 w-full rounded-full bg-indigo-50 px-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"><span className="capitalize">{next}</span> →</Go>
                </form>
              )}
              <Sheet p={p} />
            </li>
          ))}
        </ul>
        {!here.length && <p className="rounded-2xl border border-dashed border-slate-300 px-2 py-6 text-center text-xs text-slate-500">Nobody here</p>}
        {here.length > max && <Link href={`/hiring/${id}?n=${max + MAX}`} scroll={false} className="mt-2 block py-2 text-center text-xs font-bold underline">Show more ({here.length - max} left)</Link>}
      </section>
    );
  };

  return (
    <Shell me={me}>
      <Link href="/hiring" className="text-sm font-semibold text-indigo-700">← Hiring</Link>
      <Alert error={typeof q.error === "string" ? q.error : undefined} />
      <section className="card mt-3">
        <h1 className="text-3xl [overflow-wrap:anywhere] sm:text-4xl">{j.title}</h1>
        <p className="muted mt-1">{kinds[j.kind]} · {people.length} {people.length === 1 ? "person" : "people"}</p>
        <JobChips j={j} />
        {j.note && <p className="mt-3 text-sm [overflow-wrap:anywhere] whitespace-pre-line">{j.note}</p>}
        <details className="mt-4 border-t border-slate-100 pt-4">
          <summary className="cursor-pointer text-sm font-bold">Edit role</summary>
          <JobForm j={j} />
          <form action={deleteJob} className="mt-4 border-t border-slate-100 pt-3">
            <input type="hidden" name="id" value={id} />
            <label className="flex items-start gap-2 font-normal"><input type="checkbox" required className="mt-0.5" /> Delete this role and everyone on it. This cannot be undone. To keep them, set the status to Closed.</label>
            <Go className="mt-2 w-full py-2 text-sm font-semibold text-red-700">Delete role</Go>
          </form>
        </details>
      </section>

      <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
        <details className="card min-w-0" open={!people.length}>
          <summary className="cursor-pointer font-bold">Add a candidate</summary>
          <form action={addPerson} className="mt-4 grid gap-3 sm:grid-cols-2">{ids()}<PersonFields /><Go className="btn sm:col-span-2">Add candidate</Go></form>
        </details>
        <details className="card min-w-0">
          <summary className="cursor-pointer font-bold">Paste from Google Sheet</summary>
          <form action={pastePeople} className="mt-4 space-y-3">
            {ids()}
            <div>
              <label htmlFor="rows">Rows with the heading row</label>
              <textarea id="rows" name="rows" rows={7} required aria-describedby="rows-does" className="whitespace-pre" placeholder={"Name\tEmail\tPhone\tCV link"} />
              <p id="rows-does" className="mt-1 text-xs text-slate-500">In the sheet, select the rows and the heading row, copy, and paste here. Headings we understand: Name (needed), Email, Phone, CV or Resume, Portfolio or Work link, Source. Every other column goes into the note. Someone whose email is already on this role is skipped. At most 500 people at a time.</p>
            </div>
            <Go className="btn w-full">Add these people</Go>
          </form>
        </details>
      </div>

      <h2 className="mt-8">Candidates</h2>
      <p className="muted">Best rated first, then the longest waiting. Tap a name to open everything about them.</p>
      {/* On a phone the stages slide sideways inside this strip; the page itself stays still. */}
      <div className="relative mt-3 flex snap-x items-start gap-2 overflow-x-auto pb-3 max-lg:-mx-4 max-lg:scroll-px-4 max-lg:px-4 lg:grid lg:grid-cols-6">
        {COLUMNS.map((s) => <Column key={s} stage={s} />)}
      </div>
    </Shell>
  );
}
