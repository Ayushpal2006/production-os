import type { NextRequest } from "next/server";
import { after } from "next/server";
import { readNow } from "@/lib/collect";
import { isOurs, signed } from "@/lib/hub";

export const maxDuration = 60;

/** The hub asks whether the subscription is really ours before it starts. */
export function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  return q.get("hub.mode") === "subscribe" && isOurs(q.get("hub.topic")) ? new Response(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } }) : new Response(null, { status: 404 });
}

/** A video was published or changed: read everything now. The message itself is not used for data. */
export async function POST(request: NextRequest) {
  const key = process.env.CRON_SECRET;
  const body = await request.text();
  // The hub wants a 2xx also for a message we throw away.
  if (key && signed(body, request.headers.get("x-hub-signature"), key)) { console.log("youtube: new or changed video"); after(() => readNow(key)); }
  return new Response(null, { status: 204 });
}
