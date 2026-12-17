import { guideFor, guides, type GuideRole } from "@/lib/guide";
import { session } from "@/lib/supabase";

/** The guide asked for with ?role= (your own without it) and which of its modules are finished. Only your own guide saves and locks. */
export async function load(role: string | string[] | undefined) {
  const { sb, me } = await session();
  const pick = guideFor(typeof role === "string" ? role : me.role);
  const own = !!pick && pick === guideFor(me.role);
  const { data, error } = own ? await sb.from("guide_steps").select("module").eq("member_id", me.id).eq("guide", pick) : { data: null, error: null };
  const done = new Set(data?.map((r) => r.module as string));
  // People who finished the guide before it had modules do not start over.
  if (own && me.guide_done_at) guides[pick].modules.forEach((m) => done.add(m.key));
  return { sb, me, pick, own, done, error: error?.message };
}

/** The modules of a guide in order, with what is finished and what is still locked, and whether the first work is open. */
export function progress(pick: GuideRole, own: boolean, done: Set<string>) {
  const { modules } = guides[pick];
  const list = modules.map((m, i) => ({ ...m, n: String(i + 1).padStart(2, "0"), done: done.has(m.key), open: !own || done.has(m.key) || modules.slice(0, i).every((x) => done.has(x.key)) }));
  return { list, finished: list.filter((m) => m.done).length, all: !own || list.every((m) => m.done) };
}

/** Latest piece of first work sent by this person for this guide. */
export async function lastWork(sb: Awaited<ReturnType<typeof session>>["sb"], member: string, guide: GuideRole) {
  const { data, error } = await sb.from("guide_tests").select("url, note, status, feedback").eq("member_id", member).eq("guide", guide).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return { work: data as { url: string; note: string | null; status: "sent" | "passed" | "again"; feedback: string | null } | null, error: error?.message };
}
