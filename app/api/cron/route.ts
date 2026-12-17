import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { push, sendMail, type Sub } from "@/lib/notify";
import { saveViews } from "@/lib/collect";
import { subscribe } from "@/lib/hub";
import { dueDate, forToday, istDate, type Ev } from "@/lib/score";
import { holderName, holds, onLeave, stepDue, today, type Member, type Stage, type Task, type Video } from "@/lib/supabase";

type Data = {
  channels: { id: string; org_id: string }[]; stages: (Stage & { channel_id: string })[]; members: Member[];
  videos: Video[]; subs: Sub[]; tasks?: (Task & { org_id: string })[]; events: Ev[]; rejections: { video_id: string; created_at: string }[];
};

/**
 * Morning run, 9:00 in India (see vercel.json). Each person gets one message with all of today's work: what is overdue, urgent, undated
 * or due today, and a count of what can wait. Designers hear about tomorrow's thumbnails, and project managers get the team's
 * overdue list, plus a weekly summary on Mondays. It also drafts the day's repeating tasks (cron_plan) and tells project managers, first
 * in their message, that the plan waits for approval or that nothing is planned. The team gets no task before a manager approves.
 * Evening run, 7:00 pm (/api/cron/evening): project managers get one line on what was finished today and what is stuck.
 */
export async function GET(request: NextRequest) {
  const key = process.env.CRON_SECRET;
  if (!key || request.headers.get("authorization") !== `Bearer ${key}`) return new Response("Not allowed", { status: 401 });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("cron_data", { p_key: key });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const d = data as Data;
  const origin = request.nextUrl.origin;
  const now = today();
  const tomorrow = dueDate(now, -1)!;
  const weekAgo = dueDate(now, 7)!;
  const evening = request.nextUrl.pathname.endsWith("/evening");
  const weekday = new Date(`${now}T12:00:00Z`).getUTCDay();
  const monday = weekday === 1;
  const sent = { people: 0, mails: 0, pushes: 0 };
  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

  // The morning plan. A failure here is logged and never blocks the messages below.
  const plan = evening ? null : await sb.rpc("cron_plan", { p_key: key, p_day: now });
  if (plan?.error) console.error("morning plan failed:", plan.error.message);
  const plans = (plan?.data ?? {}) as Record<string, { draft: number; sent: number }>;

  for (const org of new Set(d.channels.map((c) => c.org_id))) {
    const channelIds = new Set(d.channels.filter((c) => c.org_id === org).map((c) => c.id));
    const members = d.members.filter((m) => m.org_id === org);
    const videos = d.videos.filter((v) => channelIds.has(v.channel_id));
    const stageOf = new Map(d.stages.map((s) => [s.id, s]));
    const lastPos = (v: Video) => Math.max(...d.stages.filter((s) => s.channel_id === v.channel_id && s.kind === v.kind).map((s) => s.pos));
    const open = videos.filter((v) => stageOf.get(v.stage_id)!.pos < lastPos(v));

    const mine = new Map<string, string[]>();
    const add = (id: string, line: string) => mine.set(id, [...(mine.get(id) ?? []), line]);
    // Work that is with a person but not for today: only counted, so the message stays short.
    const later = new Map<string, number>();
    const wait = (id: string) => later.set(id, (later.get(id) ?? 0) + 1);
    const team: string[] = [];
    for (const v of open) {
      const s = stageOf.get(v.stage_id)!;
      const due = stepDue(v, s);
      if (due && due < now) {
        // Project managers get the team line below, which already names the holder.
        for (const m of members.filter((m) => m.role !== "pm" && holds(m, v, s))) add(m.id, `Overdue: ${s.name} for "${v.title}". It was due ${day(due)}.`);
        team.push(`Overdue: ${s.name} for "${v.title}", with ${holderName(v, s, members)}. It was due ${day(due)}.`);
      } else {
        for (const m of members.filter((m) => holds(m, v, s))) {
          if (forToday(due, v.urgent, now)) add(m.id, `${v.urgent ? "Urgent" : "Today"}: ${s.name} for "${v.title}".${due === now ? " Due today." : ""}`);
          else wait(m.id);
        }
      }
      if (v.planned_publish === tomorrow && !v.thumbnail_url) {
        if (v.designer_id) add(v.designer_id, `Thumbnail needed: "${v.title}" publishes tomorrow.`);
        else team.push(`Thumbnail: nobody is assigned for "${v.title}", which publishes tomorrow.`);
      }
    }
    // A task is in the morning message when it is urgent, has no date, or is due today or earlier.
    for (const t of (d.tasks ?? []).filter((t) => t.org_id === org)) {
      if (!forToday(t.due, t.urgent, now)) { wait(t.member_id); continue; }
      add(t.member_id, `${t.urgent ? "Urgent task" : "Task"}: ${t.title}.${t.due ? ` ${t.due < now ? "It was due" : "Due"} ${t.due === now ? "today" : day(t.due)}.` : ""}`);
    }
    const pms = members.filter((m) => m.role === "pm");
    for (const m of pms) for (const line of team) if (!mine.get(m.id)?.includes(line)) add(m.id, line);

    const dayPlan = plans[org];
    const planLine = !dayPlan ? null
      : dayPlan.draft ? `Morning plan: ${dayPlan.draft} ${dayPlan.draft === 1 ? "task waits" : "tasks wait"} for your approval. Open Today's plan.`
      : !dayPlan.sent && weekday !== 0 ? "Morning plan: no tasks are planned for today. Open Today's plan to add them." : null;
    if (planLine) for (const m of pms) add(m.id, planLine);

    if (evening) {
      const done = d.events.filter((e) => e.kind === "advance" && e.actor_id && istDate(e.at) === now && videos.some((v) => v.id === e.video_id));
      const late = team.filter((l) => l.startsWith("Overdue"));
      if (!done.length && !late.length) continue; // a quiet day needs no message
      const by = new Map<string, number>();
      for (const e of done) by.set(e.actor_id!, (by.get(e.actor_id!) ?? 0) + 1);
      const report = [
        done.length ? `Done today: ${done.length} step${done.length === 1 ? "" : "s"}. ${[...by].map(([id, n]) => `${members.find((m) => m.id === id)?.name ?? "Someone"} ${n}`).join(", ")}.` : "Done today: no step was finished.",
        `Stuck: ${late.length} overdue.`, ...late.slice(0, 5),
      ];
      for (const m of pms.filter((m) => !onLeave(m))) {
        sent.people++;
        if (await sendMail(m.email, "End of day", report, `${origin}/board`, "Open the board")) sent.mails++;
        const subs = d.subs.filter((s) => s.member_id === m.id);
        await push(subs, { title: "TSB Studio: end of day", body: `${report[0]} ${report[1]}`, url: `${origin}/board` });
        sent.pushes += subs.length;
      }
      continue;
    }

    if (monday) {
      const published = new Set(d.events.filter((e) =>
        e.kind === "advance" && istDate(e.at) >= weekAgo && e.to_stage && videos.some((v) => v.id === e.video_id && stageOf.get(e.to_stage!)!.pos === lastPos(v)),
      ).map((e) => e.video_id)).size;
      const planned = videos.filter((v) => v.planned_publish && v.planned_publish >= weekAgo && v.planned_publish < now).length;
      const back = d.rejections.filter((r) => videos.some((v) => v.id === r.video_id) && istDate(r.created_at) >= weekAgo).length;
      const stuck = [...open].sort((a, b) => a.stage_entered_at.localeCompare(b.stage_entered_at)).slice(0, 3)
        .map((v) => `Waiting longest: "${v.title}", in ${stageOf.get(v.stage_id)!.name} since ${day(istDate(v.stage_entered_at))}.`);
      const report = [
        `Published: ${published} in the last 7 days. ${planned} were planned.`, `Sent back: ${back} time${back === 1 ? "" : "s"} for a fix.`,
        `Late now: ${team.filter((l) => l.startsWith("Overdue")).length} of ${open.length} videos in progress.`, ...stuck,
      ];
      for (const m of pms) if (await sendMail(m.email, "Weekly summary", report, `${origin}/board`, "Open the board")) sent.mails++;
    }

    for (const m of members) {
      const lines = mine.get(m.id);
      if (!lines || onLeave(m)) continue; // no morning message during leave
      sent.people++;
      // The plan first, then urgent, then overdue, then the rest of today.
      const rank = (l: string) => (l === planLine ? -1 : /^urgent/i.test(l) ? 0 : l.startsWith("Overdue") ? 1 : 2);
      lines.sort((a, b) => rank(a) - rank(b));
      const title = lines.length === 1 ? lines[0] : `${lines.length} things need you today`;
      const url = planLine && lines[0] === planLine ? `${origin}/plan` : origin;
      const n = later.get(m.id);
      const all = n ? [...lines, `Later: ${n} more ${n === 1 ? "is" : "are"} with you, not due today.`] : lines;
      if (await sendMail(m.email, lines.length === 1 ? "1 thing needs you today" : title, all, url)) sent.mails++;
      const subs = d.subs.filter((s) => s.member_id === m.id);
      // shortcut: dead addresses are left in place here; the next hand-over that reaches them removes them.
      await push(subs, { title: "TSB Studio", body: lines.length === 1 ? lines[0] : `${title}: ${lines[0]}`, url });
      sent.pushes += subs.length;
    }
  }
  // The morning run also takes the day's view reading for the Views page. A failure here never blocks the messages above.
  const views = evening ? null : await saveViews(sb, key);
  // Asked again each day: YouTube then tells us of every new video the moment it is out (/api/hook/youtube).
  const hub = evening ? undefined : await subscribe(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : origin, key);
  return Response.json({ ...sent, views, hub });
}
