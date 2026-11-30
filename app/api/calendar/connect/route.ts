import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";

/** Project manager only: sends them to Google to let the studio create calendar events from one Google account. */
export async function GET(request: NextRequest) {
  const me = (await (await db()).rpc("me")).data;
  if (me?.role !== "pm" || !process.env.GOOGLE_CLIENT_ID) return NextResponse.redirect(new URL("/settings", request.url));
  const state = crypto.randomUUID();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: `${request.nextUrl.origin}/api/calendar/callback`, response_type: "code",
    // Calendar events for the invites, and permission to send (not read) email for reminders.
    scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.send", access_type: "offline", prompt: "consent select_account", state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("cal_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/calendar" });
  return res;
}
