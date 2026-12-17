import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dueDate } from "./score";

export type Role = "pm" | "writer" | "presenter" | "editor" | "senior_editor" | "designer" | "lead" | "hr";
export type Member = { id: string; org_id: string; name: string; email: string; role: Role; guide_done_at?: string | null; leave_from?: string | null; leave_to?: string | null };
export type Stage = {
  id: string; kind: "long" | "short"; pos: number; name: string; owner_role: Role;
  is_check: boolean; checklist: string[]; requires: string | null; days_before: number; sop_url: string | null;
};
export type Video = {
  id: string; channel_id: string; kind: "long" | "short"; code: string; title: string; stage_id: string;
  stage_entered_at: string; writer_id: string | null; presenter_id: string | null; editor_id: string | null;
  designer_id: string | null; heavy: boolean; planned_publish: string | null; date_moves: number;
  script_url: string | null; footage_url: string | null; review_url: string | null; live_url: string | null; thumbnail_url: string | null; source_url: string | null; edit_minutes: number | null; urgent?: boolean;
};
export type Task = { id: string; member_id: string; created_by: string | null; title: string; due: string | null; urgent: boolean };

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

/** Super admins: the project manager and the co-founders have the same powers (decision D-23). Mirrors is_admin() in the database. */
export const admin = (m: Pick<Member, "role"> | null | undefined) => m?.role === "pm" || m?.role === "lead";
/** Who runs hiring and follows new people through their guide: the super admins and HR (D-41). Mirrors hire_admin() in the database. */
export const hirer = (m: Pick<Member, "role"> | null | undefined) => admin(m) || m?.role === "hr";

export const personField: Partial<Record<Role, "writer_id" | "presenter_id" | "editor_id" | "designer_id">> = {
  writer: "writer_id", presenter: "presenter_id", editor: "editor_id", designer: "designer_id",
};

/** Does this member own the video's current stage? Mirrors stage_people() in the database. */
export function holds(me: Member, v: Video, s: Stage) {
  const f = personField[s.owner_role];
  return f ? v[f] === me.id : me.role === s.owner_role;
}

export function holderName(v: Video, s: Stage, members: Member[]) {
  const f = personField[s.owner_role];
  const nm = (m: Member) => m.name + (onLeave(m) ? " (on leave)" : "");
  if (!f) return members.filter((m) => m.role === s.owner_role).map(nm).join(", ") || s.owner_role;
  const m = members.find((x) => x.id === v[f]);
  return m ? nm(m) : `no ${s.owner_role} assigned`;
}

/** The date this step must be finished. Null when no publish date is planned. */
export const stepDue = (v: Video, s: Stage) => dueDate(v.planned_publish, s.days_before);

export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** Is this person on leave today? Leave ends by itself after its last day. */
export const onLeave = (m: Member) => !!m.leave_from && !!m.leave_to && m.leave_from <= today() && today() <= m.leave_to;
export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

/** Everything the home, board and calendar screens need, in one round of queries. */
export async function pipeline(sb: Awaited<ReturnType<typeof db>>) {
  const [st, vi, mb, rj] = await Promise.all([
    sb.from("stages").select("*").order("pos"),
    sb.from("videos").select("*").order("urgent", { ascending: false }).order("planned_publish", { nullsFirst: false }),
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
