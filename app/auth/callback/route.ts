import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const sb = await db();
    const { data, error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) {
      // Links a pre-added email to its member, or files a join request for the project manager to approve.
      // It fails only when no team exists yet; /setup then offers to create the first one.
      await sb.rpc("join_or_create", { p_org: "", p_channel: "", p_name: String(data.user?.user_metadata?.full_name ?? "") });
      return NextResponse.redirect(new URL("/", request.url));
    }
  }
  return NextResponse.redirect(new URL("/login?error=Sign-in+failed.+Try+again.", request.url));
}
