import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { push, sendMail, type Sub } from "@/lib/notify";
import { dueDate, istDate, type Ev } from "@/lib/score";
import { holderName, holds, onLeave, stepDue, today, type Member, type Stage, type Task, type Video } from "@/lib/supabase";

type Data = {
  channels: { id: string; org_id: string }[]; stages: (Stage & { channel_id: string })[]; members: Member[];
  videos: Video[]; subs: Sub[]; tasks?: (Task & { org_id: string })[]; events: Ev[]; rejections: { video_id: string; created_at: string }[];
};

/**
 * Runs once a day (see vercel.json). Each person gets one message listing what is overdue with them, designers hear about
 * tomorrow's thumbnails, and project managers get the whole list, plus a weekly summary on Mondays.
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
  const monday = new Date(`${now}T12:00:00Z`).getUTCDay() === 1;
  const sent = { people: 0, mails: 0, pushes: 0 };
  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

  for (const org of new Set(d.channels.map((c) => c.org_id))) {
    const channelIds = new Set(d.channels.filter((c) => c.org_id === org).map((c) => c.id));
    const members = d.members.filter((m) => m.org_id === org);
    const videos = d.videos.filter((v) => channelIds.has(v.channel_id));
    const stageOf = new Map(d.stages.map((s) => [s.id, s]));
    const lastPos = (v: Video) => Math.max(...d.stages.filter((s) => s.channel_id === v.channel_id && s.kind === v.kind).map((s) => s.pos));
    const open = videos.filter((v) => stageOf.get(v.stage_id)!.pos < lastPos(v));

    const mine = new Map<string, string[]>();
    const add = (id: string, line: string) => mine.set(id, [...(mine.get(id) ?? []), line]);
    const team: string[] = [];
    for (const v of open) {
      const s = stageOf.get(v.stage_id)!;
      const due = stepDue(v, s);
      if (due && due < now) {
        // Project managers get the team line below, which already names the holder.
        for (const m of members.filter((m) => m.role !== "pm" && holds(m, v, s))) add(m.id, `Overdue: ${s.name} for "${v.title}". It was due ${day(due)}.`);
        team.push(`Overdue: ${s.name} for "${v.title}", with ${holderName(v, s, members)}. It was due ${day(due)}.`);
      }
      if (v.planned_publish === tomorrow && !v.thumbnail_url) {
        if (v.designer_id) add(v.designer_id, `Thumbnail needed: "${v.title}" publishes tomorrow.`);
        else team.push(`Thumbnail: nobody is assigned for "${v.title}", which publishes tomorrow.`);
      }
    }
    // A task is in the morning message when it is urgent, or due today or earlier.
    for (const t of (d.tasks ?? []).filter((t) => t.org_id === org && (t.urgent || (t.due && t.due <= now)))) {
      add(t.member_id, `${t.urgent ? "Urgent task" : "Task"}: ${t.title}.${t.due ? ` ${t.due < now ? "It was due" : "Due"} ${t.due === now ? "today" : day(t.due)}.` : ""}`);
    }
    const pms = members.filter((m) => m.role === "pm");
    for (const m of pms) for (const line of team) if (!mine.get(m.id)?.includes(line)) add(m.id, line);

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
      const title = lines.length === 1 ? lines[0] : `${lines.length} things need you today`;
      if (await sendMail(m.email, lines.length === 1 ? "1 thing needs you today" : title, lines, origin)) sent.mails++;
      const subs = d.subs.filter((s) => s.member_id === m.id);
      // shortcut: dead addresses are left in place here; the next hand-over that reaches them removes them.
      await push(subs, { title: "TSB Studio", body: lines.length === 1 ? lines[0] : `${title}: ${lines[0]}`, url: origin });
      sent.pushes += subs.length;
    }
  }
  return Response.json(sent);
}
