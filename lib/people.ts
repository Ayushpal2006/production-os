import { avgDays, pct, scores, type Ev } from "./score";
import { daysAgo, type Member, type Stage, type Video, type db } from "./supabase";

export const WINDOW_DAYS = 30;

/** Score rows for the people the signed-in person is allowed to see, over the last 30 days. */
export async function loadScores(sb: Awaited<ReturnType<typeof db>>) {
  const since = daysAgo(WINDOW_DAYS);
  // shortcut: one page of history (1,000 rows), enough for about a month at 10 videos a day; page through it when the team outgrows that.
  const [ev, vi, st, mb, rj] = await Promise.all([
    sb.from("events").select("video_id, actor_id, kind, from_stage, to_stage, at").gte("at", since).order("at").limit(1000),
    sb.from("videos").select("id, planned_publish, writer_id, presenter_id, editor_id, designer_id"),
    sb.from("stages").select("*").order("pos"),
    sb.from("members").select("*").order("name"),
    sb.from("rejections").select("person_id").gte("created_at", since),
  ]);
  const stages = (st.data ?? []) as Stage[];
  const videos = (vi.data ?? []) as Pick<Video, "id" | "planned_publish" | "writer_id" | "presenter_id" | "editor_id" | "designer_id">[];
  const role = new Map(stages.map((s) => [s.id, s.owner_role]));
  const video = new Map(videos.map((v) => [v.id, v]));
  // shortcut: uses who is on the video today, so a step done before a change of person counts for the new person.
  const holder = (vid: string, stage: string) => {
    const r = role.get(stage), v = video.get(vid);
    return r === "writer" ? v?.writer_id : r === "presenter" ? v?.presenter_id : r === "editor" ? v?.editor_id : r === "designer" ? v?.designer_id : null;
  };
  const by = scores((ev.data ?? []) as Ev[], videos, stages, (rj.data ?? []).map((r) => r.person_id as string | null), holder);
  return { by, members: (mb.data ?? []) as Member[], stages };
}

export const numbers = (s: ReturnType<typeof scores> extends Map<string, infer T> ? T | undefined : never) => [
  ["Steps finished", String(s?.done ?? 0)],
  ["On time", pct(s)],
  ["Average days a step stayed with you", avgDays(s)],
  ["Sent back to you", String(s?.sentBack ?? 0)],
] as const;
