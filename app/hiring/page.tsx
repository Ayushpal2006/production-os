import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { all, COLUMNS, fits, fromOptions, jdOf, nextStage, pick, since, sourceOf, SOURCES, stageName, whatsapp, type Bank, type Interview, type Job, type Person, type Work } from "@/lib/hiring";
import { admin, hirer, session, today, when, type Role as MemberRole } from "@/lib/supabase";
import { addInterview, addPerson, deleteInterview, deletePerson, keepPerson, movePerson, onboardPerson, pastePeople, recordWork, sendTest, updatePerson } from "../actions";
import { Go } from "../go";
import { Alert, Face, Linked, roleName, shortDate } from "../ui";
import { CopyLink } from "./board-copy";
import { Board } from "./drag";
import { Filters } from "./filters";
import { caps, Jd, Pop, Stars } from "./parts";

const MAX = 25; // cards a stage shows on one page: every card carries its own details, so hundreds at once are slow on a phone

const fold = "cursor-pointer py-2 font-bold";
const small = "btn-plain min-h-10 px-4 py-2 text-sm";

/** The place they came from. One that is not in our list stays as it was typed. */
function SourceField({ at, now }: { at: string; now?: string | null }) {
  const known = now ? sourceOf(now) : "";
  return (
    <div>
      <label htmlFor={`source-${at}`}>Came from</label>
      <select id={`source-${at}`} name="source" defaultValue={known}><option value="">Not known</option>{[...new Set([...SOURCES, known])].filter(Boolean).map((s) => <option key={s}>{s}</option>)}</select>
    </div>
  );
}

const RoleField = ({ at, jobs, role }: { at: string; jobs: Job[]; role: string }) => (
  <div className="sm:col-span-2"><label htmlFor={`job-${at}`}>Role</label><select id={`job-${at}`} name="job" required defaultValue={role}><option value="" disabled>Pick a role</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</select></div>
);

function PersonFields({ p }: { p?: Person }) {
  const at = p?.id ?? "new";
  const field = (name: "name" | "email" | "phone" | "cv_url" | "work_url" | "referred_by" | "contacted_by", label: string, rest: React.ComponentProps<"input"> = {}) => (
    <div><label htmlFor={`${name}-${at}`}>{label}</label><input id={`${name}-${at}`} name={name} defaultValue={p?.[name] ?? ""} {...rest} /></div>
  );
  return (
    <>
      {field("name", "Name", { required: true })}
      {field("email", "Email", { type: "email" })}
      {field("phone", "Phone", { type: "tel" })}
      <SourceField at={at} now={p?.source} />
      {field("referred_by", "Came through", { placeholder: "A friend, a colleague" })}
      {field("contacted_by", "First contacted by", { placeholder: "Who on our team", list: "team" })}
      {field("cv_url", "CV link", { type: "url", placeholder: "https://" })}
      {field("work_url", "Portfolio link", { type: "url", placeholder: "https://" })}
      <div className="sm:col-span-2"><label htmlFor={`note-${at}`}>Note</label><textarea id={`note-${at}`} name="note" rows={3} defaultValue={p?.note ?? ""} /></div>
    </>
  );
}

/** Where new people start. Someone already working on an assignment also gets that assignment, so their work can be reviewed. */
function StartAt({ at, tests }: { at: string; tests: Bank[] }) {
  return (
    <div className="group/at grid gap-3 sm:col-span-2 sm:grid-cols-2">
      <div>
        <label htmlFor={`stage-${at}`}>Stage now</label>
        <select id={`stage-${at}`} name="stage" defaultValue="applied" aria-describedby={`stage-does-${at}`}>{COLUMNS.slice(0, 5).map((s) => <option key={s} value={s}>{stageName[s]}</option>)}</select>
      </div>
      <div className="hidden group-has-[option[value=assignment]:checked]/at:block">
        <label htmlFor={`bank-${at}`}>Assignment they were given</label>
        <select id={`bank-${at}`} name="bank"><option value="">Not in the bank</option>{tests.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select>
      </div>
      <p id={`stage-does-${at}`} className="text-xs text-slate-600 sm:col-span-2">People who already got an assignment go straight to Assignment, and those with a work link wait under Review work.</p>
    </div>
  );
}

/** Managers and HR: every candidate of every role on one board. A card opens everything about that person. */
export default async function Candidates({ searchParams }: PageProps<"/hiring">) {
  const [q, h] = await Promise.all([searchParams, headers()]);
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [jobs, everyone, interviews, works, bank, mb] = await Promise.all([
    all<Job>((a, b) => sb.from("hire_jobs").select("*").order("created_at", { ascending: false }).order("id").range(a, b)),
    all<Person>((a, b) => sb.from("hire_people").select("*").order("rating", { ascending: false, nullsFirst: false }).order("stage_at").order("id").range(a, b)),
    all<Interview>((a, b) => sb.from("hire_interviews").select("*").order("at").order("id").range(a, b)),
    all<Omit<Work, "bank_id" | "body" | "reviewed_at">>((a, b) => sb.from("hire_tests").select("id, person_id, title, url, due, token, status, work_url, work_note, sent_at, handed_at, score, feedback").order("sent_at", { ascending: false }).order("id").range(a, b)),
    all<Bank>((a, b) => sb.from("hire_bank").select("*").order("title").order("id").range(a, b)),
    sb.from("members").select("id, name").order("name"),
  ]);
  const members = mb.data ?? [];
  const text = (k: string) => (typeof q[k] === "string" ? q[k] : "");
  const [find, role, from] = [text("find"), text("role"), text("from")];
  const people = pick(everyone, { find, role, from });
  const stages = COLUMNS.map((s) => ({ s, here: people.filter((p) => p.stage === s) }));
  const pages = Math.max(1, ...stages.map(({ here }) => Math.ceil(here.length / MAX)));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(q.page)) || 1));
  const here = (n: number) => {
    const u = new URLSearchParams(Object.entries({ find, role, from, page: n > 1 ? String(n) : "" }).filter(([, v]) => v));
    return `/hiring${u.size ? `?${u}` : ""}`;
  };
  const titleOf = new Map(jobs.map((j) => [j.id, j.title]));
  const title = (p: Person) => titleOf.get(p.job_id) ?? "";
  const open = jobs.filter((j) => j.status === "open" || j.id === role);
  // Assignments made for this role come first.
  const tests = (t: string) => bank.filter((b) => b.kind === "assignment").sort((a, b) => Number(fits(b.role, t)) - Number(fits(a.role, t)));
  const roles = (Object.keys(roleName) as MemberRole[]).filter((r) => admin(me) || !["pm", "lead", "hr"].includes(r));
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const ids = (p?: Person) => <><input type="hidden" name="back" value={here(page)} />{p && <input type="hidden" name="id" value={p.id} />}</>;
  const isOpen = (w?: { status: string }) => w?.status === "sent" || w?.status === "handed";
  const linkOf = (w: { token: string }) => `${origin}/assignment/${w.token}`;
  const chat = (p: Person, w: (typeof works)[number]) => whatsapp(p.phone,
    `Hello ${p.name.split(" ")[0]}. Here is your assignment for ${title(p)}: ${w.title}. Open the link, do the work, and put the link to it on the same page.${w.due ? ` Send it by ${shortDate(w.due)}.` : ""} ${linkOf(w)}`);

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
      ) : <p className="mt-1">Add their email first, under Edit, rate or delete. They sign in with it.</p>}
    </section>
  );

  const Assignments = ({ p }: { p: Person }) => {
    const mine = works.filter((w) => w.person_id === p.id);
    return (
      <section className="mt-5">
        <h3 className="text-base font-bold">Assignment</h3>
        <ul className="mt-2 space-y-2">
          {mine.map((w) => {
            const wa = w.status === "sent" && chat(p, w);
            return (
              <li key={w.id} className="rounded-2xl bg-slate-50 p-3.5">
                <p className="font-bold [overflow-wrap:anywhere]">{w.title}</p>
                <p className="muted">Given {when(w.sent_at)}{w.handed_at ? ` · handed in ${when(w.handed_at)}` : ""}</p>
                <p className="mt-2"><State w={w} /></p>
                {w.feedback && <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line"><b>{w.status === "sent" ? "Asked to fix: " : "Feedback: "}</b><Linked text={w.feedback} /></p>}
                {w.work_note && <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line"><b>Their note: </b><Linked text={w.work_note} /></p>}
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
                      <input type="hidden" name="back" value={here(page)} /><input type="hidden" name="id" value={w.id} />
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
        {!isOpen(mine[0]) && nextStage(p.stage) && (
          <details open={!mine.length} className="mt-1">
            <summary className={fold}>{mine.length ? "Give another" : "Not given yet"}</summary>
            <form action={sendTest} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
              {ids()}<input type="hidden" name="person" value={p.id} />
              <div className="min-w-0"><label htmlFor={`bank-${p.id}`}>Assignment</label><select id={`bank-${p.id}`} name="bank" required defaultValue=""><option value="" disabled>Pick one</option>{tests(title(p)).map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></div>
              <div><label htmlFor={`due-${p.id}`}>Due (optional)</label><input id={`due-${p.id}`} name="due" type="date" min={today()} /></div>
              {p.email ? <label className="mb-0 flex min-h-10 items-center gap-2 font-medium"><input type="checkbox" name="mail" defaultChecked /> Email it to them</label> : <p className="text-xs text-slate-600">No email: after you give it, send the link by WhatsApp from here.</p>}
              <Go className="btn px-4">Give it</Go>
            </form>
          </details>
        )}
      </section>
    );
  };

  /** Can this person be added to the team now? */
  const joins = (p: Person) => !p.member_id && (p.stage === "offer" || p.stage === "interview" || p.stage === "hired");

  const Sheet = ({ p }: { p: Person }) => {
    const talks = interviews.filter((i) => i.person_id === p.id);
    const questions = bank.filter((b) => b.kind === "question" && fits(b.role, title(p)));
    const hello = whatsapp(p.phone, `Hello ${p.name.split(" ")[0]}.`);
    const facts = [["Came from", sourceOf(p.source)], ["Came through", p.referred_by], ["First contacted by", p.contacted_by], ["Added", when(p.created_at)], ["Phone", p.phone], ["Email", p.email]] as const;
    return (
      <div id={`p-${p.id}`} popover="auto" className="m-auto w-[min(94vw,40rem)] overflow-hidden rounded-3xl border border-slate-200 bg-white text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40">
        {/* The inner box scrolls, so the scrollbar does not cut the round corners. */}
        <div className="max-h-[88dvh] overflow-y-auto overscroll-contain p-6">
          <div className="flex items-start gap-3">
            <Face name={p.name} className="h-12 w-12 text-base" />
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl [overflow-wrap:anywhere]">{p.name}</h2>
              <p className="muted">{title(p)} <Jd url={jdOf(bank, title(p))} role={title(p)} /> <Stars n={p.rating} /></p>
            </div>
            <button type="button" popoverTarget={`p-${p.id}`} popoverTargetAction="hide" aria-label="Close" className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-100 text-lg hover:bg-slate-200">×</button>
          </div>
          <p className="mt-4 flex flex-wrap gap-2">
            {hello && <a href={hello} target="_blank" rel="noreferrer" className={small}>WhatsApp</a>}
            {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`} className={small}>Call</a>}
            {p.email && <a href={`mailto:${p.email}`} className={small}>Email</a>}
          </p>

          <form action={movePerson} data-move={p.id} className="mt-5">
            {ids(p)}
            <h3 className="text-base font-bold">Stage</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {COLUMNS.map((s) => <Go key={s} name="stage" value={s} disabled={s === p.stage} aria-current={s === p.stage ? "step" : undefined} className={`min-h-10 rounded-full px-3.5 text-sm font-bold ${s === p.stage ? "cursor-default! bg-indigo-600 text-white opacity-100!" : `cursor-pointer bg-slate-100 hover:bg-slate-200 ${s === "rejected" ? "text-red-700" : ""}`}`}>{stageName[s]}</Go>)}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{p.stage === "hired" || p.stage === "rejected" ? "" : "Tap a stage to move them there. "}In this stage: {since(p.stage_at)}.</p>
          </form>

          <section className="mt-5">
            <h3 className="text-base font-bold">Where they came from</h3>
            <dl className="mt-2 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-3">
              {facts.map(([k, v]) => v && <div key={k} className="min-w-0"><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-0.5 font-bold [overflow-wrap:anywhere]">{v}</dd></div>)}
            </dl>
          </section>

          <section className="mt-5">
            <h3 className="text-base font-bold">What they sent</h3>
            <p className="mt-2 flex flex-wrap gap-2">
              {([["CV", p.cv_url], ["Portfolio", p.work_url]] as const).map(([name, url]) => url ? <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={`${name} of ${p.name}`} className={small}>{name} ↗</a> : <span key={name} className="inline-flex min-h-10 items-center rounded-full bg-slate-50 px-4 text-slate-500">No {name === "CV" ? "CV" : "portfolio"}</span>)}
            </p>
            {p.note && <p className="mt-2 rounded-2xl bg-slate-50 p-4 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={p.note} /></p>}
          </section>

          <Assignments p={p} />

          {p.member_id ? <p className="mt-5 rounded-2xl bg-indigo-50 p-4 font-bold text-indigo-800">On the team</p> : joins(p) && <Join p={p} />}

          <section className="mt-5">
            <h3 className="text-base font-bold">Interview</h3>
            <ul className="mt-2 space-y-2">
              {talks.map((i) => (
                <li key={i.id} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3.5 py-2">
                  <span className="min-w-0 flex-1"><b>{when(i.at)}</b>{i.with_id ? ` with ${members.find((m) => m.id === i.with_id)?.name ?? "someone"}` : ""}</span>
                  {i.link && <a href={i.link} target="_blank" rel="noreferrer" className="font-bold underline">Join</a>}
                  <form action={deleteInterview}><input type="hidden" name="back" value={here(page)} /><input type="hidden" name="id" value={i.id} /><Go aria-label={`Remove the interview on ${when(i.at)}`} className="grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-200">×</Go></form>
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
                  {questions.map((b) => <li key={b.id} className="[overflow-wrap:anywhere]">{b.title}{b.body && <span className="muted block whitespace-pre-line"><Linked text={b.body} /></span>}{b.url && <a href={b.url} target="_blank" rel="noreferrer" className="block font-bold underline">Open the link</a>}</li>)}
                </ol>
              </details>
            )}
          </section>

          <details className="mt-4 border-t border-slate-100 pt-4">
            <summary className={fold}>Edit, rate or delete</summary>
            <form action={keepPerson} className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              {ids(p)}
              <Go name="on" value={p.keep ? "0" : "1"} className={small}>{p.keep ? "Stop keeping" : "Keep for later"}</Go>
              <span className="min-w-0 flex-1 basis-40 text-xs text-slate-600">{p.keep ? "Kept. They are in Kept for later, under More, Numbers." : "Good, but not for now? Find them again under More, Numbers."}</span>
            </form>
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
    const w = works.find((x) => x.person_id === p.id); // the newest one
    return (
      <>
        {/* The sheet sits outside the part you drag, so its text can be selected. */}
        <div draggable data-card={p.id} className="group/card relative cursor-grab rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-xs hover:border-slate-400 active:cursor-grabbing has-[[name=person]:checked]:border-indigo-500">
          <div className="flex items-center gap-2.5">
            <Face name={p.name} className="h-8 w-8 text-xs" />
            <div className="min-w-0 flex-1">
              {/* The button covers the whole card. */}
              <button type="button" popoverTarget={`p-${p.id}`} title={p.name} className="block w-full cursor-[inherit] truncate text-left font-bold after:absolute after:inset-0 after:rounded-xl">{p.name}</button>
              <p className="truncate text-xs text-slate-500">{title(p)}</p>
            </div>
            {/* For giving one assignment to many at once, with a mouse. Someone with an open assignment, or at the end of the path, cannot get one. */}
            {!isOpen(w) && nextStage(p.stage) && <label className="absolute top-2 right-1 z-1 mb-0 hidden h-10 w-9 cursor-pointer place-items-center rounded-lg bg-white opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100 has-checked:opacity-100 pointer-fine:grid"><input type="checkbox" form="give" name="person" value={p.id} aria-label={`Give ${p.name} an assignment`} className="checked:[counter-increment:picked]" /></label>}
          </div>
          <p className="mt-2 truncate text-xs text-slate-600">{p.rating && <span className="mr-1.5 font-bold text-amber-600"><span aria-hidden>★ {p.rating}</span><span className="sr-only">Rated {p.rating} of 5</span></span>}{p.referred_by ? `Through ${p.referred_by}` : sourceOf(p.source)}</p>
          {p.member_id ? <p className="mt-2"><span className="chip bg-indigo-50 text-indigo-800">On the team</span></p>
            : w?.status === "handed" ? <Link href="/hiring/review" draggable={false} aria-label={`Review the work of ${p.name}`} className="chip relative z-1 mt-2 bg-amber-100 text-amber-900 hover:bg-amber-200">Review work →</Link>
            : w && <p className="mt-2"><State w={w} /></p>}
        </div>
        <Sheet p={p} />
      </>
    );
  };

  return (
    <>
      <h1 className="sr-only">Candidates</h1>
      <Alert error={text("error") || undefined} />
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Filters find={find} role={role} from={from} roles={jobs.map((j) => ({ value: j.id, name: j.title }))} origins={fromOptions(everyone)} />
        <p className="text-sm font-bold text-slate-600" role="status">{people.length} {people.length === 1 ? "person" : "people"}</p>
        {open.length ? <button type="button" popoverTarget="add" className="btn min-h-11 px-4 py-2 text-sm max-sm:ml-auto">+ Add candidate</button> : <Link href="/hiring/more" className="btn min-h-11 px-4 py-2 text-sm">Add a role first</Link>}
      </div>
      <datalist id="team">{members.map((m) => <option key={m.id} value={m.name} />)}</datalist>

      <div className="group/board [counter-reset:picked]">
        <Board back={here(page)} short={pages > 1} stages={stages.map(({ s, here }) => ({ s, total: here.length }))}
          cards={stages.flatMap(({ s, here }) => here.slice((page - 1) * MAX, page * MAX).map((p) => ({ id: p.id, stage: s, open: isOpen(works.find((w) => w.person_id === p.id)), card: <Card p={p} /> })))} />
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-3 flex items-center justify-center gap-4 text-sm">
            {page > 1 && <Link href={here(page - 1)} className={small}>← Back</Link>}
            <span>Page {page} of {pages}</span>
            {page < pages && <Link href={here(page + 1)} className={small}>Next page →</Link>}
          </nav>
        )}
        {/* Shows once somebody is ticked. */}
        <form id="give" action={sendTest} className="card fixed inset-x-4 bottom-4 z-10 mx-auto hidden max-w-5xl border-indigo-400 shadow-2xl group-has-[[name=person]:checked]/board:block">
          {ids()}
          {tests("").length ? (
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 xl:grid-cols-[auto_minmax(0,1fr)_11rem_auto_auto]">
              <p className="py-3 font-bold after:content-[counter(picked)_'_ticked']"><span className="sr-only">People </span></p>
              <div className="min-w-0 max-xl:order-1 max-xl:col-span-2"><label htmlFor="give-bank">Assignment</label><select id="give-bank" name="bank" required defaultValue=""><option value="" disabled>Pick one from the bank</option>{tests(titleOf.get(role) ?? "").map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></div>
              <div className="min-w-0 max-xl:order-1"><label htmlFor="give-due">Due (optional)</label><input id="give-due" name="due" type="date" min={today()} /></div>
              <label className="mb-0 flex min-h-12 items-center gap-2 font-medium"><input type="checkbox" name="mail" defaultChecked /> Email the link</label>
              <Go className="btn px-4 max-xl:order-1">Give assignment</Go>
            </div>
          ) : <p>The bank has no assignment yet. <Link href="/hiring/bank" className="font-bold underline">Add one in the bank</Link></p>}
          <p className="mt-2 text-xs text-slate-600">People without an email need their link by WhatsApp. After you give it, open their card to send it.</p>
        </form>
      </div>

      <Pop id="add" title="Add candidate">
        <form action={addPerson} className="mt-4 grid gap-3 pb-2 sm:grid-cols-2">{ids()}<RoleField at="new" jobs={open} role={role || (open.length === 1 ? open[0].id : "")} /><PersonFields /><StartAt at="new" tests={tests("")} /><Go className="btn sm:col-span-2">Add candidate</Go></form>
        <details className="mt-3 border-t border-slate-100 pt-2">
          <summary className={fold}>Or paste many from a Google Sheet</summary>
          <form action={pastePeople} className="mt-3 space-y-3 pb-2">
            {ids()}
            <div className="grid gap-3 sm:grid-cols-2"><RoleField at="paste" jobs={open} role={role || (open.length === 1 ? open[0].id : "")} /><SourceField at="paste" /><StartAt at="paste" tests={tests("")} /></div>
            <div>
              <label htmlFor="rows">Rows with the heading row</label>
              <textarea id="rows" name="rows" rows={7} required aria-describedby="rows-does" className="whitespace-pre" placeholder={"Name\tEmail\tPhone\tWork link"} />
              <div id="rows-does" className="mt-1 space-y-1 text-xs text-slate-600">
                <p>In the sheet, select the heading row and the people, copy, and paste here. At most 500 people at a time. Someone whose email is already on this role is skipped.</p>
                <p><b>Headings we read:</b> Name (needed), Email, Phone or WhatsApp, CV or Resume, Source, Referred by, Contacted by. People without a Source get the one you picked above.</p>
                <p><b>For their work:</b> Assignment, Submission, Work link, Work sample, Portfolio, Showreel, Reel or Drive. The cell must hold only the link, starting with https://.</p>
                <p>Every other column goes into the note.</p>
              </div>
            </div>
            <Go className="btn w-full">Add these people</Go>
          </form>
        </details>
      </Pop>
    </>
  );
}
