import { redirect } from "next/navigation";
import { WINDOW_DAYS, loadScores } from "@/lib/people";
import { avgDays, pct } from "@/lib/score";
import { session } from "@/lib/supabase";
import { RoleChip, Shell } from "../ui";

export default async function Scorecard() {
  const { sb, me } = await session();
  if (me.role !== "pm" && me.role !== "lead") redirect("/me");
  const { by, members } = await loadScores(sb);
  return (
    <Shell me={me}>
      <h1>Scorecard</h1>
      <p className="muted mt-1">
        Last {WINDOW_DAYS} days, worked out from the hand-overs. Nothing is typed in. Only the project manager and co-founders see this page.
        Use it to find where the process is slow, not to rank people: with only a few videos the numbers mean little.
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {members.map((m) => {
          const s = by.get(m.id);
          const cells = [["Steps finished", s?.done ?? 0], ["On time", pct(s)], ["Avg days per step", avgDays(s)], ["Sent back", s?.sentBack ?? 0]] as const;
          return (
            <li key={m.id} className="card">
              <p className="font-bold">{m.name} <span className="ml-1"><RoleChip role={m.role} /></span></p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                {cells.map(([label, value]) => (
                  <div key={label}><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="text-base font-bold">{value}</dd></div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
      <p className="muted mt-3">On time = the step was finished on or before the video’s publish date. Steps of videos with no publish date are not judged.</p>
    </Shell>
  );
}
