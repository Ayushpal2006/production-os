import { NextResponse, type NextRequest } from "next/server";
import { admin, db } from "@/lib/supabase";

/** Shows the project manager the calendar key once, to paste into the host's settings. It is never stored by the tool. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const me = (await (await db()).rpc("me")).data;
  const fail = (why: string) => NextResponse.redirect(new URL(`/settings?error=${encodeURIComponent(why)}`, request.url));
  if (!admin(me)) return fail("Only the project manager or a co-founder can connect the calendar");
  if (!q.get("code") || q.get("state") !== request.cookies.get("cal_state")?.value) return fail("Google sign-in was cancelled. Try again.");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code: q.get("code")!, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${request.nextUrl.origin}/api/calendar/callback`, grant_type: "authorization_code",
    }),
  });
  const token = (await r.json()).refresh_token;
  if (!token) return fail("Google did not return a key. Try again.");
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Calendar key</title>
<body style="font-family:system-ui;max-width:36rem;margin:3rem auto;padding:0 1rem;line-height:1.5">
<h1>Last step</h1>
<p>Copy the value below. In Vercel, open Settings, Environment Variables, add <b>GOOGLE_CALENDAR_REFRESH_TOKEN</b> with this value, then redeploy.</p>
<textarea readonly rows="4" style="width:100%;font-family:monospace" onclick="this.select()">${String(token).replace(/[<&]/g, "")}</textarea>
<p>Treat it like a password. It is shown only now and is not saved by the tool.</p><p><a href="/settings">Back to Settings</a></p>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
