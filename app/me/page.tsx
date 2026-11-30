import { WINDOW_DAYS, loadScores, numbers } from "@/lib/people";
import { guideFor } from "@/lib/guide";
import { session, type Role } from "@/lib/supabase";
import { RoleChip, Shell } from "../ui";

/** What each role answers for. Kept to three lines a person can remember. */
const owns: Record<Role, string[]> = {
  pm: ["Every video has an owner, a date and a next step", "Scripts and final edits are checked the same day they arrive", "One long video goes out every day"],
  writer: ["Scripts that are ready on or before their due date", "Scripts that follow Hook, Proof, Process, CTA and pass the check first time", "Every fact and price has a source"],
  presenter: ["Shoots done on or before their due date", "Clean audio and complete takes, so nothing needs a re-shoot", "Footage link handed over the same day"],
  editor: ["Edits ready for review on or before their due date", "Edits that pass the final review first time", "English-only on-screen text, one message per frame"],
  senior_editor: ["Edits ready for review on or before their due date", "Edits that pass the final review first time", "Helping other editors reach the same standard"],
  designer: ["The thumbnail ready the day before the video publishes", "The thumbnail link pasted on the video page", "Faces that look like the real person"],
  lead: ["Clear priorities for the channel", "Fast answers when the team is blocked", "The same rules for everyone, co-founders included"],
};

export default async function MyRole() {
  const { sb, me } = await session();
  const { by, stages } = await loadScores(sb);
  const mySteps = stages.filter((s) => s.owner_role === me.role || (me.role === "senior_editor" && s.owner_role === "editor"));
  return (
    <Shell me={me}>
      <h1>My role</h1>
      <p className="mt-2"><RoleChip role={me.role} /></p>

      <section className="card mt-6">
        <h2>What you answer for</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{owns[me.role].map((x) => <li key={x}>{x}</li>)}</ul>
      </section>

      <section className="mt-6">
        <h2>Your numbers, last {WINDOW_DAYS} days</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {numbers(by.get(me.id)).map(([label, value]) => (
            <div key={label} className="card"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>
          ))}
        </div>
        <p className="muted mt-2">Worked out from your hand-overs. Only you, the project manager and co-founders can see them.</p>
      </section>

      {!!mySteps.length && (
        <section className="card mt-6">
          <h2>Your steps</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {mySteps.map((s) => (
              <li key={s.id}>
                <span className="font-bold">{s.name}</span> <span className="text-slate-500">({s.kind === "long" ? "long video" : "Short"}, due {s.days_before} day{s.days_before === 1 ? "" : "s"} before publishing)</span>{" "}
                <a className="font-semibold text-indigo-700 underline" href={s.sop_url ?? `/guide?role=${guideFor(s.owner_role) ?? ""}`} target="_blank" rel="noreferrer">How to do it</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}
