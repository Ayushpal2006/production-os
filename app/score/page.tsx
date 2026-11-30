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
      <div className="card mt-6 overflow-x-auto p-0">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="border-b border-slate-200 text-xs text-slate-500">
            <tr><th className="p-4">Person</th><th className="p-4">Steps finished</th><th className="p-4">On time</th><th className="p-4">Avg days per step</th><th className="p-4">Sent back</th></tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const s = by.get(m.id);
              return (
                <tr key={m.id} className="border-b border-slate-100 last:border-0">
                  <td className="p-4 font-bold">{m.name} <span className="ml-1"><RoleChip role={m.role} /></span></td>
                  <td className="p-4">{s?.done ?? 0}</td><td className="p-4">{pct(s)}</td><td className="p-4">{avgDays(s)}</td><td className="p-4">{s?.sentBack ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted mt-3">On time = the step was finished on or before its due date. Steps of videos with no publish date are not judged.</p>
    </Shell>
  );
}
