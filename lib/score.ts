// Pure functions only: this file is also run by `node --test lib/score.test.mjs`.

/** The date a step must be finished: the planned publish date minus the step's day count. */
export function dueDate(planned: string | null, daysBefore: number) {
  if (!planned) return null;
  const d = new Date(`${planned}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - daysBefore);
  return d.toISOString().slice(0, 10);
}

/** Is this work for today? Urgent, no date, or due today or earlier. Work due later waits under "Later". */
export const forToday = (due: string | null | undefined, urgent: boolean | undefined, now: string) => !!urgent || !due || due <= now;

export const istDate = (iso: string | number | Date) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export type Ev = { video_id: string; actor_id: string | null; kind: string; from_stage: string | null; to_stage: string | null; at: string };
export type Score = { done: number; dated: number; onTime: number; days: number; sentBack: number };

/**
 * One row per person, from the hand-over history alone. A step counts for the person it was given to on that video;
 * when nobody was given it (or it is the project manager's own step), for whoever pressed Done.
 * "On time" is judged only for steps of videos that have a publish date.
 */
export function scores(
  events: Ev[], videos: { id: string; planned_publish: string | null }[], stages: { id: string; days_before: number }[],
  sentBackTo: (string | null)[], holder?: (videoId: string, stageId: string) => string | null | undefined,
) {
  const out = new Map<string, Score>();
  const row = (id: string) => out.get(id) ?? out.set(id, { done: 0, dated: 0, onTime: 0, days: 0, sentBack: 0 }).get(id)!;
  const planned = new Map(videos.map((v) => [v.id, v.planned_publish]));
  const days = new Map(stages.map((s) => [s.id, s.days_before]));
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const entered = new Map<string, string>(); // video -> when it reached its current step
  for (const e of sorted) {
    if (e.kind === "advance" && e.actor_id && e.from_stage) {
      const r = row(holder?.(e.video_id, e.from_stage) ?? e.actor_id);
      r.done++;
      const since = entered.get(e.video_id);
      if (since) r.days += (Date.parse(e.at) - Date.parse(since)) / 864e5;
      const due = dueDate(planned.get(e.video_id) ?? null, days.get(e.from_stage) ?? 0);
      if (due) { r.dated++; if (istDate(e.at) <= due) r.onTime++; }
    }
    if (e.to_stage) entered.set(e.video_id, e.at);
  }
  for (const id of sentBackTo) if (id) row(id).sentBack++;
  return out;
}

export const pct = (s?: Score) => (s?.dated ? `${Math.round((100 * s.onTime) / s.dated)}%` : "no dated steps yet");
export const avgDays = (s?: Score) => (s?.done ? (s.days / s.done).toFixed(1) : "0");
