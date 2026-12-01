import { stepDue, today, type Member, type Stage, type Video, type db } from "./supabase";

const env = () => ({
  id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, refresh: process.env.GOOGLE_CALENDAR_REFRESH_TOKEN,
});
/** Calendar invites and email are off until all three values are set on the server. */
export const calendarReady = () => Object.values(env()).every(Boolean);
export const calendarCanConnect = () => !!(env().id && env().secret);

const api = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

/** Request headers for the studio's Google account, or null when it is not connected. */
export async function googleHeaders() {
  if (!calendarReady()) return null;
  const e = env();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: e.id!, client_secret: e.secret!, refresh_token: e.refresh!, grant_type: "refresh_token" }),
  });
  const j = await r.json();
  // Google's error names (never the keys) go to the host's log: a silent failure here cost an evening.
  if (!j.access_token) console.error("google token refused:", r.status, j.error, j.error_description);
  return j.access_token ? { Authorization: `Bearer ${j.access_token}`, "Content-Type": "application/json" } : null;
}

export async function removeEvent(eventId: string | null) {
  if (!eventId) return;
  try {
    const h = await googleHeaders();
    if (h) await fetch(`${api}/${eventId}?sendUpdates=all`, { method: "DELETE", headers: h });
  } catch { /* an orphan event is harmless */ }
}

/**
 * Puts the video's current step in the calendar of whoever holds it, on the publish date, and removes the previous step's event.
 * Google emails the invite, so this is also the "your turn" email. A calendar failure never blocks the hand-over.
 */
export async function syncCalendar(
  sb: Awaited<ReturnType<typeof db>>, v: Video & { calendar_event_id?: string | null }, s: Stage,
  holders: (Member & { calendar_sync?: boolean })[], origin: string, note?: string, day?: string | null,
) {
  try {
    const h = await googleHeaders();
    if (!h) return console.log("calendar: no Google access, skipped");
    if (v.calendar_event_id) await fetch(`${api}/${v.calendar_event_id}?sendUpdates=none`, { method: "DELETE", headers: h });

    let eventId: string | null = null;
    const to = holders.filter((m) => m.calendar_sync !== false);
    if (to.length) {
      // A step with no date, or one due today or earlier, lands in the next half hour: Google sends no invite for a time already past.
      const due = day ?? stepDue(v, s);
      const start = due && due > today() ? new Date(`${due}T10:00:00+05:30`) : new Date(Math.ceil((Date.now() + 15 * 60e3) / 1800e3) * 1800e3);
      const end = new Date(start.getTime() + 1800e3);
      const r = await fetch(`${api}?sendUpdates=all`, {
        method: "POST", headers: h,
        body: JSON.stringify({
          summary: `${s.name}: ${v.title}`,
          description: `${note ? `${note}\n\n` : ""}Open it: ${origin}/videos/${v.id}\n\nSent by TSB Studio. Switch these off in Settings.`,
          start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() },
          attendees: to.map((m) => ({ email: m.email })),
        }),
      });
      const j = await r.json();
      if (!j.id) console.error("calendar event refused:", r.status, j.error?.status, j.error?.message);
      eventId = j.id ?? null;
    }
    const { error } = await sb.rpc("set_calendar_event", { p_video: v.id, p_event: eventId });
    console.log(`calendar: ${s.name}, holders ${holders.length}, invited ${to.length}, event ${eventId ? "created" : "none"}${error ? `, not saved: ${error.message}` : ""}`);
  } catch (e) { console.error("calendar sync failed:", e); /* the notice inside the tool is still there */ }
}
