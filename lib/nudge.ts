import { holds, type Member, type Stage, type Video, type db } from "./supabase";

/**
 * Emails whoever now holds the video, so nobody has to keep the tool open to know work has arrived.
 * Does nothing until RESEND_API_KEY and MAIL_FROM are set on the server. A failed email never blocks the hand-over.
 */
export async function nudge(sb: Awaited<ReturnType<typeof db>>, videoId: string, origin: string, sentBack?: string) {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) return;
  try {
    const [{ data: v }, { data: me }, { data: members }] = await Promise.all([
      sb.from("videos").select("*").eq("id", videoId).single(), sb.rpc("me"), sb.from("members").select("*"),
    ]);
    if (!v) return;
    const { data: s } = await sb.from("stages").select("*").eq("id", v.stage_id).single();
    const to = ((members ?? []) as Member[]).filter((m) => m.id !== (me as Member).id && holds(m, v as Video, s as Stage)).map((m) => m.email);
    if (!to.length) return;
    const link = `${origin}/videos/${videoId}`;
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to,
        subject: sentBack ? `Sent back to you: ${v.title}` : `Your turn: ${v.title} (${(s as Stage).name})`,
        text: `${sentBack ? `${(me as Member).name} sent this back: ${sentBack}` : `${(me as Member).name} passed this video to you.`}\n\nStep: ${(s as Stage).name}\nOpen it: ${link}\n\nProduction OS`,
      }),
    });
  } catch { /* the notice inside the tool is still there */ }
}
