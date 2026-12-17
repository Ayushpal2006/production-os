import { WINDOW_DAYS, loadScores, numbers } from "@/lib/people";
import { guideFor } from "@/lib/guide";
import { session, type Role } from "@/lib/supabase";
import { Alert, Head, LeaveForm, RoleChip, Shell, leaveNote } from "../ui";

/** What each role answers for: its targets (KPIs). Kept to lines a person can remember. */
const owns: Record<Role, string[]> = {
  pm: ["Every video has an owner, a date and a next step", "Scripts and final edits are checked the same day they arrive", "One long video goes out every day"],
  writer: ["A script for every long video and every Short on the plan", "Scripts that follow Hook, Proof, Process, CTA and pass the check first time", "More views is the goal. The views number comes here when YouTube is connected"],
  presenter: ["Shoots done in time for the edit", "Clean audio and complete takes, so nothing needs a re-shoot", "Footage link handed over the same day"],
  editor: ["1 long video and 2 to 3 Shorts a day", "Edits that pass the final review first time", "More views is the goal. The views number comes here when YouTube is connected"],
  senior_editor: ["1 long video and 2 to 3 Shorts a day", "Edits that pass the final review first time", "Helping other editors reach the same standard", "More views is the goal. The views number comes here when YouTube is connected"],
  designer: ["The thumbnail ready the day before the video publishes", "The thumbnail link pasted on the video page", "Faces that look like the real person"],
  hr: ["Every open role has people in each stage", "Every assignment is reviewed within two days", "A hired person has a role, a login and a finished guide in the first week"],
  lead: ["Clear priorities for the channel", "Fast answers when the team is blocked", "The same rules for everyone, co-founders included"],
};

export default async function MyRole({ searchParams }: PageProps<"/me">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const { by, stages } = await loadScores(sb);
  const mySteps = stages.filter((s) => s.owner_role === me.role || (me.role === "senior_editor" && s.owner_role === "editor"));
  return (
    <Shell me={me}>
      <Head title="My role" art={guideFor(me.role) ? "your-job" : "steps"} role={guideFor(me.role) ?? undefined}><span className="flex flex-wrap items-center gap-2"><RoleChip role={me.role} />{leaveNote(me) && <span className="chip bg-amber-100 text-amber-900">{leaveNote(me)}</span>}</span></Head>
      <Alert error={typeof error === "string" ? error : undefined} />

      <section className="card mt-6">
        <h2>Your targets</h2>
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
                <span className="font-bold">{s.name}</span> <span className="text-slate-500">({s.kind === "long" ? "long video" : "Short"})</span>{" "}
                <a className="font-semibold text-indigo-700 underline" href={s.sop_url ?? `/guide?role=${guideFor(s.owner_role) ?? ""}`} target="_blank" rel="noreferrer">How to do it</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-6">
        <h2>Going on leave?</h2>
        <p className="muted mb-3">Put your dates here so the project manager can give your videos to someone else.</p>
        <LeaveForm m={me} back="/me" />
      </section>
    </Shell>
  );
}
