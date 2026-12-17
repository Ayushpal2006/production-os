import { after } from "next/server";
import { readNow } from "@/lib/collect";
import { isFreshRun } from "@/lib/instagram";

export const maxDuration = 60;

/** Apify calls this when an Instagram reading has finished. The call carries no key, so the run it names must be a fresh one of our own account. */
export async function POST(request: Request) {
  const key = process.env.CRON_SECRET;
  const body = await request.json().catch(() => null) as { resource?: { id?: unknown } } | null;
  if (!key || !(await isFreshRun(body?.resource?.id))) return new Response(null, { status: 404 });
  console.log("instagram: new reading");
  after(() => readNow(key));
  return new Response(null, { status: 204 });
}
