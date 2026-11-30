import webpush from "web-push";
import { googleHeaders, syncCalendar } from "./calendar";
import { VAPID_PUBLIC_KEY } from "./push-key";
import { holds, type Member, type Stage, type Video, type db } from "./supabase";

export type Sub = { endpoint: string; member_id: string; p256dh: string; auth: string };
export type Msg = { title: string; body: string; url: string };

/** Phone notifications are off until the private key is set on the server. */
export const pushReady = () => !!process.env.VAPID_PRIVATE_KEY;

/** Sends one notification to each phone or browser. Returns the addresses that no longer exist. */
export async function push(subs: Sub[], msg: Msg) {
  if (!pushReady() || !subs.length) return [];
  const dead: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), {
        TTL: 86400,
        vapidDetails: { subject: "https://production-os-blush.vercel.app", publicKey: VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY! },
      });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.endpoint);
    }
  }));
  return dead;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

/** Emails one person from the studio's Google account. Does nothing until that account is connected with permission to send. */
export async function sendMail(to: string, subject: string, text: string) {
  // The address goes into a mail header, so anything that is not a plain address is refused.
  if (!/^[^\s<>,;]+@[^\s<>,;]+$/.test(to)) return false;
  try {
    const h = await googleHeaders();
    if (!h) return false;
    const mime = [
      `To: ${to}`, `Subject: =?UTF-8?B?${b64(subject)}?=`, "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(text),
    ].join("\r\n");
    const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST", headers: h, body: JSON.stringify({ raw: Buffer.from(mime).toString("base64url") }),
    });
    if (!r.ok) console.error("mail refused:", r.status, (await r.json()).error?.message);
    return r.ok;
  } catch (e) { console.error("mail failed:", e); return false; }
}

/** Notification on the phone, and an email when `mail` is set, for people on the signed-in person's team. */
export async function tell(sb: Awaited<ReturnType<typeof db>>, people: Member[], msg: Msg, mail: boolean) {
  if (!people.length) return;
  const { data } = await sb.from("push_subs").select("*").in("member_id", people.map((m) => m.id));
  const dead = await push((data ?? []) as Sub[], msg);
  await Promise.all([
    ...dead.map((endpoint) => sb.rpc("drop_push", { p_endpoint: endpoint })),
    ...(mail ? people.map((m) => sendMail(m.email, msg.title, `${msg.body}\n\nOpen it: ${msg.url}\n\nSent by TSB Studio.`)) : []),
  ]);
}

/**
 * After a video is created, moved on, sent back or re-planned: calendar invite, phone notification and (when sent back) an email
 * for whoever now holds it. Never throws: an alert that fails must not undo the hand-over.
 */
export async function afterMove(sb: Awaited<ReturnType<typeof db>>, videoId: string, origin: string, note?: string, day?: string | null) {
  try {
    const { data } = await sb.from("videos").select("*").eq("id", videoId).single();
    const v = data as Video | null;
    if (!v) return;
    const [{ data: st }, { data: mb }, { data: me }] = await Promise.all([
      sb.from("stages").select("*").eq("channel_id", v.channel_id).eq("kind", v.kind).order("pos"),
      sb.from("members").select("*"),
      sb.rpc("me"),
    ]);
    const stages = (st ?? []) as Stage[];
    const s = stages.find((x) => x.id === v.stage_id)!;
    const last = s.pos === stages[stages.length - 1].pos;
    const holders = last ? [] : ((mb ?? []) as Member[]).filter((m) => holds(m, v, s));
    await syncCalendar(sb, v, s, holders, origin, note, day);
    // Nobody needs an alert about their own click.
    const others = holders.filter((m) => m.id !== (me as Member | null)?.id);
    await tell(sb, others, {
      title: note ? `Sent back: ${v.title}` : `Your turn: ${s.name}`, body: note ?? v.title, url: `${origin}/videos/${v.id}`,
    }, !!note);
  } catch (e) { console.error("alerts failed:", e); /* the notice inside the tool is still there */ }
}
