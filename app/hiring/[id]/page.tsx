import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { all, COLUMNS, fits, nextStage, since, whatsapp, type Bank, type HireStage, type Interview, type Job, type Person, type Work } from "@/lib/hiring";
import { admin, hirer, session, today, when, type Role as MemberRole } from "@/lib/supabase";
import { addInterview, addPerson, deleteInterview, deleteJob, deletePerson, keepPerson, movePerson, onboardPerson, pastePeople, recordWork, sendTest, setJobPublic, updatePerson } from "../../actions";
import { Go } from "../../go";
import { Art } from "../../guide/art";
import { Alert, Face, roleName, shortDate } from "../../ui";
import { CopyLink } from "../board-copy";
import { caps, JobChips, JobForm, kinds, Roles, stageArt, Stars, tint } from "../parts";

const MAX = 40; // cards a stage shows before "Show more": every card carries its own sheet, so hundreds at once are slow on a phone

const fold = "cursor-pointer py-2 font-bold";
const small = "btn-plain min-h-10 px-4 py-2 text-sm";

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

/** Where new people start. Someone already working on an assignment also gets that assignment, so their work can be reviewed. */
function StartAt({ at, tests }: { at: string; tests: Bank[] }) {
  return (
    <div className="group/at grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <div>
        <label htmlFor={`stage-${at}`}>They are already at</label>
        <select id={`stage-${at}`} name="stage" defaultValue="applied" aria-describedby={`stage-does-${at}`} className="capitalize">{COLUMNS.slice(0, 5).map((s) => <option key={s} value={s}>{s}</option>)}</select>
      </div>
      <div className="hidden group-has-[option[value=assignment]:checked]/at:block">
        <label htmlFor={`bank-${at}`}>Assignment they were given</label>
        <select id={`bank-${at}`} name="bank"><option value="">Not in the bank</option>{tests.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select>
      </div>
      <p id={`stage-does-${at}`} className="text-xs text-slate-600 sm:col-span-2">People who already got an assignment go straight to Assignment, and those with a work link wait under Review work.</p>
    </div>
  );
}

/** Managers and HR: one role, its candidates by stage, and a sheet for each candidate. */
export default async function Role({ params, searchParams }: PageProps<"/hiring/[id]">) {
  const [{ id }, q, h] = await Promise.all([params, searchParams, headers()]);
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const { data } = await sb.from("hire_jobs").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const j = data as Job;
  const [jobs, people, interviews, works, bank, mb] = await Promise.all([
    all<Job>((a, b) => sb.from("hire_jobs").select("*").order("created_at", { ascending: false }).order("id").range(a, b)),
    all<Person>((a, b) => sb.from("hire_people").select("*").eq("job_id", id).order("rating", { ascending: false, nullsFirst: false }).order("stage_at").order("id").range(a, b)),
    all<Interview>((a, b) => sb.from("hire_interviews").select("*").order("at").order("id").range(a, b)),
    all<Omit<Work, "bank_id" | "body" | "reviewed_at">>((a, b) => sb.from("hire_tests").select("id, person_id, title, url, due, token, status, work_url, work_note, sent_at, handed_at, score, feedback").order("sent_at", { ascending: false }).order("id").range(a, b)),
    all<Bank>((a, b) => sb.from("hire_bank").select("*").order("title").order("id").range(a, b)),
    sb.from("members").select("id, name").order("name"),
  ]);
  const members = mb.data ?? [];
  // Assignments made for this role come first.
  const tests = bank.filter((b) => b.kind === "assignment").sort((a, b) => Number(fits(b.role, j.title)) - Number(fits(a.role, j.title)));
  const questions = bank.filter((b) => b.kind === "question" && fits(b.role, j.title));
  const roles = (Object.keys(roleName) as MemberRole[]).filter((r) => admin(me) || !["pm", "lead", "hr"].includes(r));
  const max = Math.max(MAX, Math.floor(Number(q.n)) || 0);
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const ids = (p?: Person) => <><input type="hidden" name="job" value={id} />{p && <input type="hidden" name="id" value={p.id} />}{max > MAX && <input type="hidden" name="back" value={`/hiring/${id}?n=${max}`} />}</>;
  const isOpen = (w?: { status: string }) => w?.status === "sent" || w?.status === "handed";
  const linkOf = (w: { token: string }) => `${origin}/assignment/${w.token}`;
  const chat = (p: Person, w: (typeof works)[number]) => whatsapp(p.phone,
    `Hello ${p.name.split(" ")[0]}. Here is your assignment for ${j.title}: ${w.title}. Open the link, do the work, and put the link to it on the same page.${w.due ? ` Send it by ${shortDate(w.due)}.` : ""} ${linkOf(w)}`);

  /** The assignment in one chip. */
  const State = ({ w }: { w: (typeof works)[number] }) => {
    const late = w.status === "sent" && !!w.due && w.due < today();
    const [text, look] = w.status === "handed" ? ["Waits for review", "bg-amber-100 text-amber-900"]
      : w.status === "sent" ? [late ? `Late, due ${shortDate(w.due!)}` : w.due ? `Sent, due ${shortDate(w.due)}` : "Sent, no due date", late ? "bg-red-100 text-red-800" : "bg-sky-100 text-sky-900"]
      : [w.score ? `Work ${w.score} of 5` : w.status === "passed" ? "Work passed" : "Work not passed", w.status === "passed" ? "bg-indigo-50 text-indigo-800" : "bg-slate-200 text-slate-800"];
    return <span className={`chip ${look}`}>{text}</span>;
  };

  const Join = ({ p }: { p: Person }) => (
    <section className="mt-5 rounded-2xl bg-indigo-50 p-4">
      <p className={caps}>Add to the team</p>
      {p.email ? (
        <form action={onboardPerson} className="mt-2 grid gap-3">
          {ids(p)}
          <div><label htmlFor={`role-${p.id}`}>Their role in TSB Studio</label><select id={`role-${p.id}`} name="role" required defaultValue=""><option value="" disabled>Pick a role</option>{roles.map((r) => <option key={r} value={r}>{roleName[r]}</option>)}</select></div>
          <label className="mb-0 flex min-h-10 items-center gap-2 font-medium"><input type="checkbox" name="mail" defaultChecked /> Email them how to sign in</label>
          <Go className="btn">Add to the team</Go>
          <p className="text-xs text-slate-600">They move to Hired, sign in with {p.email} and start with the guide for their role.</p>
        </form>
      ) : <p className="mt-1">Add their email first, under Edit and rate. They sign in with it.</p>}
    </section>
  );

  const Assignments = ({ p }: { p: Person }) => {
    const mine = works.filter((w) => w.person_id === p.id);
    return (
      <section className="mt-5">
        <p className={caps}>Assignments</p>
        {!mine.length && <p className="mt-1 text-slate-600">None yet. To give one, tick this person on the board.</p>}
        <ul className="mt-2 space-y-2">
          {mine.map((w) => {
            const wa = w.status === "sent" && chat(p, w);
            return (
              <li key={w.id} className="rounded-2xl bg-slate-50 p-3.5">
                <p className="font-bold [overflow-wrap:anywhere]">{w.title}</p>
                <p className="muted">Given {when(w.sent_at)}{w.handed_at ? ` · handed in ${when(w.handed_at)}` : ""}</p>
                <p className="mt-2"><State w={w} /></p>
                {w.feedback && <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line"><b>{w.status === "sent" ? "Asked to fix: " : "Feedback: "}</b>{w.feedback}</p>}
                {w.work_note && <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line"><b>Their note: </b>{w.work_note}</p>}
                {(w.work_url || w.status === "handed") && (
                  <p className="mt-2 flex flex-wrap gap-2">
                    {w.status === "handed" && <Link href="/hiring/review" className="btn min-h-10 px-4 py-2 text-sm">Review work</Link>}
                    {w.work_url && <a href={w.work_url} target="_blank" rel="noreferrer" className={small}>Open the work ↗</a>}
                  </p>
                )}
                {isOpen(w) && (
                  <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
                    <div>
                      <p className="mb-1 font-bold text-slate-700">Their private link</p>
                      <CopyLink url={linkOf(w)} what={`assignment of ${p.name}`} />
                    </div>
                    {wa && <a href={wa} target="_blank" rel="noreferrer" className={`${small} w-full`}>Send it by WhatsApp</a>}
                    <form action={recordWork}>
                      <input type="hidden" name="job" value={id} /><input type="hidden" name="id" value={w.id} />
                      <label htmlFor={`url-${w.id}`}>Put in the work link</label>
                      <div className="flex gap-2"><input id={`url-${w.id}`} name="url" type="url" required placeholder="https://" aria-describedby={`url-does-${w.id}`} className="min-w-0" /><Go className="btn-plain shrink-0 px-5">Save</Go></div>
                      <p id={`url-does-${w.id}`} className="mt-1 text-xs text-slate-600">For work that came by WhatsApp or email. It then waits under Review work.</p>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  /** Can this person be added to the team now? */
  const joins = (p: Person) => !p.member_id && (p.stage === "offer" || p.stage === "interview" || p.stage === "hired");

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
          {(p.cv_url || p.work_url) && <p className="mt-3 flex gap-2">{([["CV", p.cv_url], ["Work", p.work_url]] as const).map(([name, url]) => url && <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={`${name} of ${p.name}`} className={small}>{name} ↗</a>)}</p>}

          <form action={movePerson} className="mt-5">
            {ids(p)}
            <p className={caps}>Move to</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLUMNS.filter((s) => s !== p.stage).map((s) => <Go key={s} name="stage" value={s} className={`${s === nextStage(p.stage) ? "btn" : "btn-plain"} min-h-10 px-4 py-2 text-sm capitalize ${s === "rejected" ? "text-red-700" : ""}`}>{s}</Go>)}
            </div>
          </form>

          <form action={keepPerson} className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            {ids(p)}
            <Go name="on" value={p.keep ? "0" : "1"} className={small}>{p.keep ? "Stop keeping" : "Keep for later"}</Go>
            <span className="min-w-0 flex-1 basis-40 text-xs text-slate-600">{p.keep ? "Kept. They are in Kept for later, under Numbers." : "Good, but not for now? Find them again under Numbers."}</span>
          </form>

          {p.member_id ? <p className="mt-5 rounded-2xl bg-indigo-50 p-4 font-bold text-indigo-800">On the team</p> : joins(p) && <Join p={p} />}

          <Assignments p={p} />

          <section className="mt-5">
            <p className={caps}>Interviews</p>
            <ul className="mt-2 space-y-2">
              {talks.map((i) => (
                <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3.5 py-2">
                  <span className="min-w-0 flex-1"><b>{when(i.at)}</b>{i.with_id ? ` with ${members.find((m) => m.id === i.with_id)?.name ?? "someone"}` : ""}</span>
                  {i.link && <a href={i.link} target="_blank" rel="noreferrer" className="font-bold underline">Join</a>}
                  <form action={deleteInterview}><input type="hidden" name="job" value={id} /><input type="hidden" name="id" value={i.id} /><Go aria-label={`Remove the interview on ${when(i.at)}`} className="grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-200">×</Go></form>
                </li>
              ))}
            </ul>
            <details className="mt-1">
              <summary className={fold}>Add an interview</summary>
              <form action={addInterview} className="mt-3 grid gap-3 sm:grid-cols-2">
                {ids(p)}
                <div><label htmlFor={`at-${p.id}`}>Date and time (India)</label><input id={`at-${p.id}`} name="at" type="datetime-local" required /></div>
                <div><label htmlFor={`with-${p.id}`}>With</label><select id={`with-${p.id}`} name="with"><option value="">Not decided</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
                <div className="sm:col-span-2"><label htmlFor={`link-${p.id}`}>Meeting link</label><input id={`link-${p.id}`} name="link" type="url" placeholder="https://" /></div>
                <Go className="btn-plain sm:col-span-2">Add interview</Go>
              </form>
            </details>
            {!!questions.length && (
              <details>
                <summary className={fold}>Questions to ask ({questions.length})</summary>
                <ol className="mt-1 list-decimal space-y-2 pl-5">
                  {questions.map((b) => <li key={b.id} className="[overflow-wrap:anywhere]">{b.title}{b.body && <span className="muted block whitespace-pre-line">{b.body}</span>}{b.url && <a href={b.url} target="_blank" rel="noreferrer" className="block font-bold underline">Open the link</a>}</li>)}
                </ol>
              </details>
            )}
          </section>

          <details className="mt-4 border-t border-slate-100 pt-4">
            <summary className={fold}>Edit and rate</summary>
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

  const Card = ({ p }: { p: Person }) => {
    const next = nextStage(p.stage);
    const w = works.find((x) => x.person_id === p.id); // the newest one
    const wa = next && w?.status === "sent" && !p.email && chat(p, w);
    const step = "flex min-h-10 w-full cursor-pointer items-center justify-center rounded-full px-2 text-center text-xs font-bold";
    return (
      <li className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-sm has-[[name=person]:checked]:border-indigo-500 has-[[name=person]:checked]:ring-2 has-[[name=person]:checked]:ring-indigo-100">
        <div className="flex items-start gap-1">
          <button type="button" popoverTarget={`p-${p.id}`} className="flex min-h-10 min-w-0 flex-1 cursor-pointer flex-col text-left">
            <Face name={p.name} className="mb-2 h-11 w-11 text-sm" />
            <span className="line-clamp-2 leading-snug font-bold [overflow-wrap:anywhere] hover:underline">{p.name}</span>
            <span className="block text-xs"><Stars n={p.rating} /></span>
            <span className="block text-xs text-slate-600">{since(p.stage_at) === "today" ? "Since today" : `${since(p.stage_at)} here`}{p.keep ? " · kept" : ""}</span>
          </button>
          {/* Belongs to the form under the board. Someone with an open assignment, or at the end of the path, cannot get one. */}
          {!isOpen(w) && next && <label className="-mt-2 -mr-2 mb-0 grid h-10 w-10 shrink-0 cursor-pointer place-items-center"><input type="checkbox" form="give" name="person" value={p.id} aria-label={`Give ${p.name} an assignment`} className="checked:[counter-increment:picked]" /></label>}
        </div>
        {w ? <p className="mt-2"><State w={w} /></p> : p.stage === "assignment" && <p className="mt-2"><span className="chip bg-slate-100 text-slate-700">Nothing given yet</span></p>}
        {p.member_id && <p className="mt-2"><span className="chip bg-indigo-50 text-indigo-800">On the team</span></p>}
        <div className="mt-2.5 space-y-1.5">
          {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`Send ${p.name} the assignment link by WhatsApp`} className={`${step} bg-sky-50 text-sky-900 hover:bg-sky-100`}>Send by WhatsApp</a>}
          {w?.status === "handed" ? <Link href="/hiring/review" aria-label={`Review the work of ${p.name}`} className={`${step} bg-amber-100 text-amber-900 hover:bg-amber-200`}>Review work</Link>
            : p.stage === "hired" && !p.member_id ? <button type="button" popoverTarget={`p-${p.id}`} aria-label={`Add ${p.name} to the team`} className={`${step} bg-indigo-50 text-indigo-800 hover:bg-indigo-100`}>Add to the team</button>
            : next && (
              <form action={movePerson}>
                {ids(p)}<input type="hidden" name="stage" value={next} />
                <Go aria-label={`Move ${p.name} to ${next}`} className={`${step} bg-indigo-50 text-indigo-800 hover:bg-indigo-100`}><span className="capitalize">{next}</span>&nbsp;→</Go>
              </form>
            )}
        </div>
        <Sheet p={p} />
      </li>
    );
  };

  const Column = ({ stage }: { stage: HireStage }) => {
    const here = people.filter((p) => p.stage === stage);
    return (
      <section aria-label={stage} className={`w-64 shrink-0 snap-start rounded-3xl p-2 xl:w-auto xl:min-w-0 ${tint[stage]}`}>
        <Art name={stageArt[stage]} className="h-24 rounded-2xl" />
        <h3 className={`flex justify-between px-2 pt-2.5 pb-2.5 ${caps} text-slate-700!`}>{stage}<span>{here.length}</span></h3>
        <ul className="space-y-2">{here.slice(0, max).map((p) => <Card key={p.id} p={p} />)}</ul>
        {!here.length && <p className="rounded-2xl border border-dashed border-slate-500/40 px-2 py-6 text-center text-xs text-slate-600">Nobody here</p>}
        {here.length > max && <Link href={`/hiring/${id}?n=${max + MAX}`} scroll={false} className="mt-2 block py-3 text-center text-xs font-bold underline">Show more ({here.length - max} left)</Link>}
      </section>
    );
  };

  return (
    <>
      <Roles jobs={jobs} on={id} />
      <Alert error={typeof q.error === "string" ? q.error : undefined} />
      <h1 className="mt-5 text-3xl [overflow-wrap:anywhere] sm:text-4xl">{j.title}</h1>
      <p className="muted mt-1">{kinds[j.kind]} · {people.length} {people.length === 1 ? "person" : "people"}</p>

      <div className="mt-3 grid items-start gap-2 sm:gap-3 lg:grid-cols-3">
        <details className="card min-w-0 py-3">
          <summary className={fold}>Add a candidate</summary>
          <form action={addPerson} className="mt-3 grid gap-3 pb-2 sm:grid-cols-2">{ids()}<StartAt at="new" tests={tests} /><PersonFields /><Go className="btn sm:col-span-2">Add candidate</Go></form>
        </details>
        <details className="card min-w-0 py-3">
          <summary className={fold}>Paste from Google Sheet</summary>
          <form action={pastePeople} className="mt-3 space-y-3 pb-2">
            {ids()}
            <StartAt at="paste" tests={tests} />
            <div>
              <label htmlFor="rows">Rows with the heading row</label>
              <textarea id="rows" name="rows" rows={7} required aria-describedby="rows-does" className="whitespace-pre" placeholder={"Name\tEmail\tPhone\tWork link"} />
              <div id="rows-does" className="mt-1 space-y-1 text-xs text-slate-600">
                <p>In the sheet, select the heading row and the people, copy, and paste here. At most 500 people at a time. Someone whose email is already on this role is skipped.</p>
                <p><b>Headings we read:</b> Name (needed), Email, Phone or WhatsApp, CV or Resume, Source.</p>
                <p><b>For their work:</b> Assignment, Submission, Work link, Work sample, Portfolio, Showreel, Reel or Drive. The cell must hold only the link, starting with https://.</p>
                <p>Every other column goes into the note.</p>
              </div>
            </div>
            <Go className="btn w-full">Add these people</Go>
          </form>
        </details>
        <details className="card min-w-0 py-3">
          <summary className={fold}>Edit role</summary>
          <JobForm j={j} />
          <form action={deleteJob} className="mt-4 border-t border-slate-100 pt-3">
            <input type="hidden" name="id" value={id} />
            <label className="flex items-start gap-2 font-normal"><input type="checkbox" required className="mt-0.5" /> Delete this role and everyone on it. This cannot be undone. To keep them, set the status to Closed.</label>
            <Go className="mt-2 min-h-10 w-full py-2 text-sm font-semibold text-red-700">Delete role</Go>
          </form>
        </details>
      </div>

      <section className="group/board mt-6 [counter-reset:picked]">
        <h2>Candidates</h2>
        <p className="muted">Best rated first, then the longest waiting. Tap a name to open everything about them. Tick people to give them all the same assignment.</p>
        {/* Below a wide screen the stages slide sideways inside this strip; the page itself stays still. */}
        <div className="relative mt-3 flex snap-x items-start gap-2 overflow-x-auto pb-3 max-xl:-mx-4 max-xl:scroll-px-4 max-xl:px-4 max-xl:lg:-mx-8 max-xl:lg:scroll-px-8 max-xl:lg:px-8 xl:grid xl:grid-cols-7">
          {COLUMNS.map((s) => <Column key={s} stage={s} />)}
        </div>
        {/* Shows once somebody is ticked. */}
        <form id="give" action={sendTest} className="card sticky bottom-3 z-10 mt-3 hidden border-indigo-400 shadow-2xl group-has-[[name=person]:checked]/board:block">
          {ids()}
          {tests.length ? (
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 xl:grid-cols-[auto_minmax(0,1fr)_11rem_auto_auto]">
              <p className="py-3 font-bold after:content-[counter(picked)_'_ticked']"><span className="sr-only">People </span></p>
              <div className="min-w-0 max-xl:order-1 max-xl:col-span-2"><label htmlFor="give-bank">Assignment</label><select id="give-bank" name="bank" required defaultValue=""><option value="" disabled>Pick one from the bank</option>{tests.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></div>
              <div className="min-w-0 max-xl:order-1"><label htmlFor="give-due">Due (optional)</label><input id="give-due" name="due" type="date" min={today()} /></div>
              <label className="mb-0 flex min-h-12 items-center gap-2 font-medium"><input type="checkbox" name="mail" defaultChecked /> Email the link</label>
              <Go className="btn px-4 max-xl:order-1">Give assignment</Go>
            </div>
          ) : <p>The bank has no assignment yet. <Link href="/hiring/bank" className="font-bold underline">Add one in the bank</Link></p>}
          <p className="mt-2 text-xs text-slate-600">People without an email need their link by WhatsApp. After you give it, their card has a button for that.</p>
        </form>
      </section>

      <section className="card mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="min-w-0">
          <h2>About this role</h2>
          <JobChips j={j} />
          {j.note && <p className="mt-3 max-w-prose text-sm [overflow-wrap:anywhere] whitespace-pre-line">{j.note}</p>}
        </div>
        <div className={`min-w-0 rounded-2xl p-4 ${j.public ? "bg-indigo-50" : "bg-slate-50"}`}>
          <form action={setJobPublic} className="flex items-center justify-between gap-3">
            {ids()}
            <p className="text-sm"><b id="public-name" className="block">Public apply page</b><span id="public-does" className="text-slate-600">{!j.public ? "Off. Only you can add people." : j.status === "open" ? "On. Anyone with the link can apply." : "On, but nobody can apply until the status is Open."}</span></p>
            <Go name="on" value={j.public ? "0" : "1"} role="switch" aria-checked={j.public} aria-labelledby="public-name" aria-describedby="public-does" className="grid h-10 w-16 shrink-0 cursor-pointer place-items-center">
              <span className={`flex h-8 w-14 rounded-full p-1 ${j.public ? "justify-end bg-indigo-500" : "bg-slate-500"}`}><span className="h-6 w-6 rounded-full bg-white shadow" /></span>
            </Go>
          </form>
          {j.public && <div className="mt-3"><CopyLink url={`${origin}/apply/${id}`} what="apply page" /></div>}
        </div>
      </section>
    </>
  );
}
