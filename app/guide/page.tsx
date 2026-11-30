import Link from "next/link";
import { session } from "@/lib/supabase";
import { guideFor, guides, type GuideRole } from "@/lib/guide";
import { Shell } from "../ui";
import { Game } from "./game";

export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const { role } = await searchParams;
  const { me } = await session();
  const pick = guideFor(typeof role === "string" ? role : me.role);
  return (
    <Shell me={me}>
      <h1>Learn your role</h1>
      <p className="muted mt-1">Five short levels, about three minutes. One role at a time.</p>
      <nav aria-label="Roles" className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(guides) as GuideRole[]).map((r) => (
          <Link key={r} href={`/guide?role=${r}`} aria-current={r === pick ? "page" : undefined}
            className={`min-h-10 rounded-full border px-4 py-2 text-sm font-bold ${r === pick ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white"}`}>{guides[r].title}</Link>
        ))}
      </nav>
      {pick
        ? <Game key={pick} role={pick} g={guides[pick]} own={pick === guideFor(me.role)} />
        : <p className="card mt-6 text-sm">Pick a role above to see what that person does and how we want it done.</p>}
    </Shell>
  );
}
