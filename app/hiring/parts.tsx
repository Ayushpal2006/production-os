import Link from "next/link";
import { saveJob } from "../actions";
import { Go } from "../go";
import { Art } from "../guide/art";
import { shortDate } from "../ui";
import { today } from "@/lib/supabase";
import type { HireStage, Job } from "@/lib/hiring";

export const caps = "text-[11px] font-bold tracking-wider text-slate-500 uppercase";
export const kinds: Record<string, string> = { full_time: "Full time", part_time: "Part time", freelance: "Freelance", intern: "Intern" };
const priorities: Record<string, string> = { high: "High priority", medium: "Medium priority", low: "Low priority" };
const statuses: Record<string, string> = { open: "Open", paused: "Paused", closed: "Closed" };

/** One soft colour per stage, the same on the role cards and on the board. */
export const tint: Record<HireStage, string> = {
  applied: "bg-slate-100", screen: "bg-sky-100", assignment: "bg-amber-100", interview: "bg-violet-100", offer: "bg-pink-100", hired: "bg-indigo-100", rejected: "bg-slate-200",
};

export const Stars = ({ n }: { n: number | null }) => (n ? <span role="img" aria-label={`Rated ${n} of 5`} className="text-amber-500">{"★".repeat(n)}<span className="text-slate-300">{"★".repeat(5 - n)}</span></span> : null);

export function JobChips({ j }: { j: Job }) {
  const late = j.status === "open" && !!j.target && j.target < today();
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5">
      {j.status !== "open" && <span className="chip bg-slate-200 text-slate-800">{statuses[j.status]}</span>}
      {j.team && <span className="chip bg-slate-100 text-slate-700">{j.team}</span>}
      <span className={`chip ${j.priority === "high" ? "bg-red-100 text-red-800" : j.priority === "medium" ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700"}`}>{priorities[j.priority]}</span>
      {j.target && <span className={`chip ${late ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}`}>{late ? "Late, was due" : "Hire by"} {shortDate(j.target)}</span>}
    </p>
  );
}

/** Adds a role, or changes `j`. */
export function JobForm({ j }: { j?: Job }) {
  const at = j?.id ?? "role"; // the form for a new role and the one for this role are on the same page
  const pick = (name: "kind" | "priority" | "status", label: string, all: Record<string, string>, first: string) => (
    <div><label htmlFor={`${name}-${at}`}>{label}</label><select id={`${name}-${at}`} name={name} defaultValue={j?.[name] ?? first}>{Object.entries(all).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
  );
  return (
    // A new key after each save: a <select> would otherwise fall back to its old value and the next save would write it back.
    <form key={JSON.stringify(j)} action={saveJob} className="mt-4 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={j?.id ?? ""} />
      <div><label htmlFor={`title-${at}`}>Role</label><input id={`title-${at}`} name="title" placeholder="Video editor" defaultValue={j?.title} required /></div>
      <div><label htmlFor={`team-${at}`}>Team</label><input id={`team-${at}`} name="team" placeholder="Post-production" defaultValue={j?.team ?? ""} /></div>
      {pick("kind", "Type", kinds, "full_time")}
      {pick("priority", "Priority", priorities, "medium")}
      {pick("status", "Status", statuses, "open")}
      <div><label htmlFor={`target-${at}`}>Hire by</label><input id={`target-${at}`} name="target" type="date" defaultValue={j?.target ?? ""} /></div>
      <div className="sm:col-span-2"><label htmlFor={`note-${at}`}>What this person will do</label><textarea id={`note-${at}`} name="note" rows={3} defaultValue={j?.note ?? ""} /></div>
      <Go className="btn sm:col-span-2">{j ? "Save role" : "Add role"}</Go>
    </form>
  );
}

/** The drawing of an empty stage. */
const stageArt: Record<HireStage, string> = { applied: "apply", screen: "facts", assignment: "read-then-record", interview: "interview", offer: "hand-over", hired: "first-work", rejected: "sent-back" };

const dot: Record<HireStage, string> = { applied: "bg-slate-400", screen: "bg-sky-500", assignment: "bg-amber-500", interview: "bg-violet-500", offer: "bg-pink-500", hired: "bg-indigo-500", rejected: "bg-red-400" };

/** The strip of columns. Below a wide screen it slides sideways; on a wide one it fills the window and each column scrolls by itself. */
export const strip = "flex snap-x items-start gap-3 overflow-x-auto pb-3 max-xl:-mx-4 max-xl:scroll-px-4 max-xl:px-4 max-xl:lg:-mx-8 max-xl:lg:scroll-px-8 max-xl:lg:px-8 xl:grid xl:h-[calc(100dvh-11rem)] xl:min-h-96 xl:grid-cols-7 xl:items-stretch xl:pb-0";

/** One column of the board. An empty one shows its drawing. */
export function Column({ stage, count, children }: { stage: HireStage; count: number; children?: React.ReactNode }) {
  return (
    <section aria-label={stage} data-stage={stage} className="flex w-64 shrink-0 snap-start flex-col rounded-2xl bg-slate-100 outline-2 -outline-offset-2 outline-transparent transition-colors data-over:bg-indigo-50 data-over:outline-indigo-400 xl:w-auto xl:min-w-0">
      <h2 className="flex items-center gap-2 px-3.5 py-3 font-sans text-sm! font-bold capitalize"><span aria-hidden className={`h-2 w-2 rounded-full ${dot[stage]}`} />{stage}<span className="ml-auto font-medium text-slate-500">{count}</span></h2>
      <div className="min-h-0 flex-1 px-2 pb-2 xl:overflow-y-auto">
        {count ? children : <><Art name={stageArt[stage]} className="aspect-3/2 rounded-xl opacity-60" /><span className="sr-only">Nobody here</span></>}
      </div>
    </section>
  );
}

/** A window that opens over the page. Open it with a button that has popoverTarget={id}. */
export function Pop({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div id={id} popover="auto" className="m-auto w-[min(94vw,36rem)] overflow-hidden rounded-3xl border border-slate-200 bg-white text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40">
      <div className="max-h-[88dvh] overflow-y-auto overscroll-contain p-6">
        <div className="flex items-center justify-between gap-3"><h2 className="text-2xl">{title}</h2><button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close" className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-100 text-lg hover:bg-slate-200">×</button></div>
        {children}
      </div>
    </div>
  );
}

/** The roles as tabs, and what can be done with the open one (`children`) at the right. */
export function Roles({ jobs, on, children }: { jobs: Job[]; on?: string; children?: React.ReactNode }) {
  const open = jobs.filter((j) => j.status === "open" || j.id === on), rest = jobs.filter((j) => !open.includes(j));
  const tab = (j: Job) => <Link key={j.id} href={`/hiring/${j.id}`} aria-current={j.id === on ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-bold ${j.id === on ? "bg-slate-200 text-slate-900" : "text-slate-600 hover:bg-slate-100"}`}>{j.title}</Link>;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1">
      <nav aria-label="Roles" className="contents">{open.map(tab)}</nav>
      <button type="button" popoverTarget="new-role" aria-label="Add a role" title="Add a role" className="grid h-10 w-10 cursor-pointer place-items-center rounded-full text-xl text-slate-600 hover:bg-slate-100">+</button>
      {children && <div className="ml-auto flex gap-2">{children}</div>}
      <Pop id="new-role" title="Add a role">
        <JobForm />
        {!!rest.length && <div className="mt-5 border-t border-slate-100 pt-4"><p className={caps}>Paused and closed roles</p><div className="mt-1 flex flex-wrap gap-1">{rest.map(tab)}</div></div>}
      </Pop>
    </div>
  );
}
