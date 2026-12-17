import { saveJob } from "../actions";
import { Go } from "../go";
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
  const pick = (name: "kind" | "priority" | "status", label: string, all: Record<string, string>, first: string) => (
    <div><label htmlFor={name}>{label}</label><select id={name} name={name} defaultValue={j?.[name] ?? first}>{Object.entries(all).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
  );
  return (
    // A new key after each save: a <select> would otherwise fall back to its old value and the next save would write it back.
    <form key={JSON.stringify(j)} action={saveJob} className="mt-4 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={j?.id ?? ""} />
      <div><label htmlFor="title">Role</label><input id="title" name="title" placeholder="Video editor" defaultValue={j?.title} required /></div>
      <div><label htmlFor="team">Team</label><input id="team" name="team" placeholder="Post-production" defaultValue={j?.team ?? ""} /></div>
      {pick("kind", "Type", kinds, "full_time")}
      {pick("priority", "Priority", priorities, "medium")}
      {pick("status", "Status", statuses, "open")}
      <div><label htmlFor="target">Hire by</label><input id="target" name="target" type="date" defaultValue={j?.target ?? ""} /></div>
      <div className="sm:col-span-2"><label htmlFor="note">What this person will do</label><textarea id="note" name="note" rows={3} defaultValue={j?.note ?? ""} /></div>
      <Go className="btn sm:col-span-2">{j ? "Save role" : "Add role"}</Go>
    </form>
  );
}
