import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type Role = "pm" | "writer" | "presenter" | "editor" | "senior_editor" | "designer" | "lead";
export type Member = { id: string; org_id: string; name: string; email: string; role: Role };
export type Stage = {
  id: string; kind: "long" | "short"; pos: number; name: string; owner_role: Role;
  is_check: boolean; checklist: string[]; requires: string | null; days_before: number;
};
export type Video = {
  id: string; channel_id: string; kind: "long" | "short"; code: string; title: string; stage_id: string;
  stage_entered_at: string; writer_id: string | null; presenter_id: string | null; editor_id: string | null;
  designer_id: string | null; heavy: boolean; planned_publish: string | null; date_moves: number;
  script_url: string | null; footage_url: string | null; review_url: string | null; live_url: string | null; edit_minutes: number | null;
};

export async function db() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // Server Components cannot set cookies; proxy.ts refreshes the session instead.
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {}
      },
    },
  });
}

/** Signed-in member, or a redirect to login / setup. */
export async function session() {
  const sb = await db();
  // The database verifies the token itself. /setup sends signed-out visitors on to /login.
  const { data } = await sb.rpc("me");
  const me = data as Member | null;
  if (!me?.id) redirect("/setup");
  return { sb, me };
}

const personField: Partial<Record<Role, keyof Video>> = {
  writer: "writer_id", presenter: "presenter_id", editor: "editor_id", designer: "designer_id",
};

/** Does this member own the video's current stage? Mirrors stage_people() in the database. */
export function holds(me: Member, v: Video, s: Stage) {
  const f = personField[s.owner_role];
  return f ? v[f] === me.id : me.role === s.owner_role;
}

export function holderName(v: Video, s: Stage, members: Member[]) {
  const f = personField[s.owner_role];
  if (!f) return members.filter((m) => m.role === s.owner_role).map((m) => m.name).join(", ") || s.owner_role;
  return members.find((m) => m.id === v[f])?.name ?? `no ${s.owner_role} assigned`;
}

/** The date this step must be finished: the planned publish date minus the step's days_before. Null when no date is planned. */
export function stepDue(v: Video, s: Stage) {
  if (!v.planned_publish) return null;
  const d = new Date(`${v.planned_publish}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - s.days_before);
  return d.toISOString().slice(0, 10);
}

export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

/** Everything the home, board and calendar screens need, in one round of queries. */
export async function pipeline(sb: Awaited<ReturnType<typeof db>>) {
  const [st, vi, mb, rj] = await Promise.all([
    sb.from("stages").select("*").order("pos"),
    sb.from("videos").select("*").order("planned_publish", { nullsFirst: false }),
    sb.from("members").select("*").order("name"),
    sb.from("rejections").select("id, video_id, deadline").is("fixed_at", null),
  ]);
  const stages = (st.data ?? []) as Stage[];
  const videos = (vi.data ?? []) as Video[];
  const members = (mb.data ?? []) as Member[];
  const open = rj.data ?? [];
  const stageOf = new Map(stages.map((s) => [s.id, s]));
  const lastPos = (kind: string) => Math.max(...stages.filter((s) => s.kind === kind).map((s) => s.pos));
  const live = (v: Video) => stageOf.get(v.stage_id)!.pos === lastPos(v.kind);
  const due = (v: Video) => stepDue(v, stageOf.get(v.stage_id)!);
  const late = (v: Video) => !live(v) && !!due(v) && due(v)! < today();
  const sentBack = new Set(open.map((r) => r.video_id as string));
  return { stages, videos, members, open, stageOf, lastPos, live, late, due, sentBack };
}
