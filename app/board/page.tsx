import Link from "next/link";
import { holderName, pipeline, session } from "@/lib/supabase";
import { Shell, StageArt, VideoCard, roleName } from "../ui";

export default async function Board({ searchParams }: PageProps<"/board">) {
  const kind = (await searchParams).kind === "short" ? "short" : "long";
  const { sb, me } = await session();
  const p = await pipeline(sb);
  const tab = (k: string, label: string) => (
    <Link href={k === "long" ? "/board" : "/board?kind=short"} aria-current={kind === k ? "page" : undefined}
      className={`rounded-lg px-4 py-2 text-sm font-semibold ${kind === k ? "bg-indigo-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"}`}>
      {label} ({p.videos.filter((v) => v.kind === k && !p.live(v)).length})
    </Link>
  );
  return (
    <Shell me={me} wide>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto">Board</h1>
        {tab("long", "Long videos")}
        {tab("short", "Shorts")}
      </div>
      <p className="muted mt-1">Every video sits in the step it has reached.</p>
      <div className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4">
        {p.stages.filter((s) => s.kind === kind).map((s) => {
          const here = p.videos.filter((v) => v.stage_id === s.id);
          return (
            <section key={s.id} className={`min-w-44 flex-1 snap-start rounded-2xl p-2 ${s.is_check ? "bg-indigo-50" : "bg-slate-200/60"}`}>
              <StageArt s={s} className="mb-2 h-24 rounded-xl" />
              <h2 className="flex items-baseline justify-between px-1 text-sm">
                <span>{s.pos}. {s.name}</span>
                <span className="font-normal text-slate-500">{here.length}</span>
              </h2>
              <p className="px-1 text-xs text-slate-500">{s.is_check ? "Check by" : "Done by"} {roleName[s.owner_role].toLowerCase()}</p>
              <div className="mt-2 space-y-2">
                {here.map((v) => (
                  <VideoCard key={v.id} v={v} holder={holderName(v, s, p.members)} late={p.late(v)} due={p.live(v) ? null : p.due(v)} sentBack={p.sentBack.has(v.id)} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Shell>
  );
}
