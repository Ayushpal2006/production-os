import webpush from "web-push";
import { googleHeaders, syncCalendar } from "./calendar";
import { VAPID_PUBLIC_KEY } from "./push-key";
import { holds, onLeave, type Member, type Stage, type Video, type db } from "./supabase";

export type Sub = { endpoint: string; member_id: string; p256dh: string; auth: string };
export type Msg = { title: string; body: string; url: string };

/** Phone notifications are off until the private key is set on the server. */
export const pushReady = () => !!process.env.VAPID_PRIVATE_KEY;

/** Sends one notification to each phone or browser. Returns the addresses that no longer exist, and why any other send failed. */
export async function push(subs: Sub[], msg: Msg) {
  const dead: string[] = [], failed: string[] = [];
  if (!subs.length) return { dead, failed };
  if (!pushReady()) return { dead, failed: ["the server key is not set"] };
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), {
        TTL: 86400,
        vapidDetails: { subject: "https://production-os-blush.vercel.app", publicKey: VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY! },
      });
    } catch (e) {
      const { statusCode: code, body, message } = e as { statusCode?: number; body?: string; message?: string };
      if (code === 404 || code === 410) return void dead.push(s.endpoint);
      failed.push(`${code ?? ""} ${message ?? "no answer"}`.trim());
      // The host only, never the whole address: whoever has it can reach the phone.
      console.error("push refused:", new URL(s.endpoint).host, code, (body || message || "").slice(0, 300));
    }
  }));
  return { dead, failed };
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The email as a web page: brand header, one card per line with its label in bold, one button. Inline styles only, as mail apps require. */
export function mailHtml(title: string, lines: string[], url: string, button: string) {
  const rows = lines.filter(Boolean).map((l) => {
    const cut = l.indexOf(": ");
    const body = cut > 0 && cut <= 24 ? `<b style="color:#012816">${esc(l.slice(0, cut))}</b><br>${esc(l.charAt(cut + 2).toUpperCase() + l.slice(cut + 3))}` : esc(l);
    return `<tr><td style="padding:12px 16px;border:1px solid #e7e0cf;border-radius:12px;background:#ffffff;font-size:15px;line-height:22px;color:#33302a">${body}</td></tr><tr><td style="height:8px"></td></tr>`;
  }).join("");
  return `<!doctype html><html><body style="margin:0;padding:0;background:#faf6ec">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf6ec"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Arial,Helvetica,sans-serif">
<tr><td style="padding:14px 20px;background:#012816;border-radius:16px 16px 0 0;color:#00d579;font-size:16px;font-weight:bold">TSB Studio</td></tr>
<tr><td style="padding:20px;background:#fffdf7;border:1px solid #e7e0cf;border-top:0;border-radius:0 0 16px 16px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:26px;color:#012816">${esc(title)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
<a href="${esc(url)}" style="display:inline-block;margin-top:8px;padding:12px 24px;background:#012816;color:#ffffff;text-decoration:none;border-radius:999px;font-size:15px;font-weight:bold">${esc(button)}</a>
</td></tr>
<tr><td style="padding:12px 20px;font-size:12px;color:#8a8474">Sent by TSB Studio, the video tracker of The Skilled Brains.</td></tr>
</table></td></tr></table></body></html>`;
}

/** Emails one person from the studio's Google account. Does nothing until that account is connected with permission to send. */
export async function sendMail(to: string, title: string, lines: string[], url: string, button = "Open TSB Studio") {
  // The address goes into a mail header, so anything that is not a plain address is refused.
  if (!/^[^\s<>,;]+@[^\s<>,;]+$/.test(to)) return false;
  try {
    const h = await googleHeaders();
    if (!h) return false;
    const part = (type: string, body: string) => [`--tsb`, `Content-Type: ${type}; charset=UTF-8`, "Content-Transfer-Encoding: base64", "", b64(body)].join("\r\n");
    const mime = [
      `To: ${to}`, `Subject: =?UTF-8?B?${Buffer.from(`TSB Studio: ${title}`, "utf8").toString("base64")}?=`, "MIME-Version: 1.0",
      'Content-Type: multipart/alternative; boundary="tsb"', "",
      part("text/plain", `${lines.filter(Boolean).join("\n")}\n\n${button}: ${url}\n\nSent by TSB Studio.`),
      part("text/html", mailHtml(title, lines, url, button)), "--tsb--",
    ].join("\r\n");
    const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST", headers: h, body: JSON.stringify({ raw: Buffer.from(mime).toString("base64url") }),
    });
    if (!r.ok) console.error("mail refused:", r.status, (await r.json()).error?.message);
    return r.ok;
  } catch (e) { console.error("mail failed:", e); return false; }
}

/** What the sender ticked on the form: phone notification, email. Absent when the form has no ticks. */
export type How = { phone: boolean; mail: boolean };

/** Notification on the phone (unless `phone` is off), and an email when `mail` is set, for people on the signed-in person's team. */
export async function tell(sb: Awaited<ReturnType<typeof db>>, people: Member[], msg: Msg, mail: boolean, button = "Open the video", phone = true) {
  if (!people.length || (!phone && !mail)) return;
  const { data } = phone ? await sb.from("push_subs").select("*").in("member_id", people.map((m) => m.id)) : { data: [] };
  const { dead } = await push((data ?? []) as Sub[], msg);
  await Promise.all([
    ...dead.map((endpoint) => sb.rpc("drop_push", { p_endpoint: endpoint })),
    ...(mail ? people.map((m) => sendMail(m.email, msg.title, [msg.body], msg.url, button)) : []),
  ]);
}

/**
 * After a video is created, moved on, sent back or re-planned: calendar invite, phone notification and (when sent back) an email
 * for whoever now holds it. Never throws: an alert that fails must not undo the hand-over.
 */
export async function afterMove(sb: Awaited<ReturnType<typeof db>>, videoId: string, origin: string, note?: string, day?: string | null, how?: How) {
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
    const all = last ? [] : ((mb ?? []) as Member[]).filter((m) => holds(m, v, s));
    // A person on leave gets no invite, notification or email. The notice inside the tool waits for them.
    const holders = all.filter((m) => !onLeave(m));
    await syncCalendar(sb, v, s, holders, origin, note, day);
    // Nobody needs an alert about their own click.
    const mine = (m: Member) => m.id === (me as Member | null)?.id;
    const urgent = v.urgent ? "URGENT. " : "";
    await tell(sb, holders.filter((m) => !mine(m)), {
      title: urgent + (note ? `Sent back: ${v.title}` : `Your turn: ${s.name}`), body: note ? `What to fix: ${note.replace(/^Sent back: /, "")}` : v.title, url: `${origin}/videos/${v.id}`,
      // A sent-back or urgent video is always emailed; the sender's tick adds an email to an ordinary one.
    }, !!note || !!v.urgent || !!how?.mail, undefined, how?.phone ?? true);
    // Nobody at work holds it: the project managers hear, so the video does not wait for the leave to end.
    if (all.length && !holders.length) {
      await tell(sb, ((mb ?? []) as Member[]).filter((m) => m.role === "pm" && !mine(m) && !onLeave(m)), {
        title: `${urgent}On leave: ${all.map((m) => m.name).join(", ")}`, body: `"${v.title}" is at ${s.name}. Give it to someone else.`, url: `${origin}/videos/${v.id}`,
      }, !!v.urgent);
    }
  } catch (e) { console.error("alerts failed:", e); /* the notice inside the tool is still there */ }
}
