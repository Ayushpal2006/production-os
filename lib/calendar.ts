import { holds, stepDue, today, type Member, type Stage, type Video, type db } from "./supabase";

const env = () => ({
  id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, refresh: process.env.GOOGLE_CALENDAR_REFRESH_TOKEN,
});
/** Calendar invites are off until all three values are set on the server. */
export const calendarReady = () => Object.values(env()).every(Boolean);
export const calendarCanConnect = () => !!(env().id && env().secret);

const api = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

async function headers() {
  const e = env();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: e.id!, client_secret: e.secret!, refresh_token: e.refresh!, grant_type: "refresh_token" }),
  });
  const t = (await r.json()).access_token;
  return t ? { Authorization: `Bearer ${t}`, "Content-Type": "application/json" } : null;
}

export async function removeEvent(eventId: string | null) {
  if (!eventId || !calendarReady()) return;
  try {
    const h = await headers();
    if (h) await fetch(`${api}/${eventId}?sendUpdates=all`, { method: "DELETE", headers: h });
  } catch { /* an orphan event is harmless */ }
}

/**
 * Puts the video's current step in the calendar of whoever holds it, on the step's due date, and removes the previous step's event.
 * Google emails the invite, so this is also the "your turn" alert. A calendar failure never blocks the hand-over.
 */
export async function syncCalendar(sb: Awaited<ReturnType<typeof db>>, videoId: string, origin: string, note?: string, day?: string | null) {
  if (!calendarReady()) return;
  try {
    const { data } = await sb.from("videos").select("*").eq("id", videoId).single();
    const v = data as (Video & { calendar_event_id: string | null }) | null;
    if (!v) return;
    const [{ data: stages }, { data: members }] = await Promise.all([
      sb.from("stages").select("*").eq("channel_id", v.channel_id).eq("kind", v.kind).order("pos"),
      sb.from("members").select("*"),
    ]);
    const all = (stages ?? []) as Stage[];
    const s = all.find((x) => x.id === v.stage_id)!;
    const h = await headers();
    if (!h) return;
    if (v.calendar_event_id) await fetch(`${api}/${v.calendar_event_id}?sendUpdates=none`, { method: "DELETE", headers: h });

    let eventId: string | null = null;
    const to = ((members ?? []) as (Member & { calendar_sync: boolean })[]).filter((m) => m.calendar_sync && holds(m, v, s));
    if (to.length && s.pos < all[all.length - 1].pos) {
      // A step with no date, or one already overdue, lands on today so the invite still arrives as a nudge.
      const due = day ?? stepDue(v, s);
      const d = due && due > today() ? due : today();
      const r = await fetch(`${api}?sendUpdates=all`, {
        method: "POST", headers: h,
        body: JSON.stringify({
          summary: `${s.name}: ${v.title}`,
          description: `${note ? `${note}\n\n` : ""}Open it: ${origin}/videos/${v.id}\n\nSent by TSB Studio. Switch these off in Settings.`,
          start: { dateTime: `${d}T10:00:00+05:30` }, end: { dateTime: `${d}T10:30:00+05:30` },
          attendees: to.map((m) => ({ email: m.email })),
        }),
      });
      eventId = (await r.json()).id ?? null;
    }
    await sb.rpc("set_calendar_event", { p_video: v.id, p_event: eventId });
  } catch { /* the notice inside the tool is still there */ }
}
