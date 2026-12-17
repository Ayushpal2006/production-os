import { posts } from "@/lib/instagram";
import { db } from "@/lib/supabase";
import { shrink } from "@/lib/thumb";

/** The picture of one Instagram post, for signed-in members: the stored copy, or for a post of today Instagram's own. */
export async function GET(_: Request, { params }: RouteContext<"/api/thumb/[id]">) {
  const { id } = await params;
  const { data, error } = await (await db()).rpc("post_thumb", { p_id: id });
  if (error) return new Response(null, { status: 403 });
  const url = data ? undefined : (await posts())?.find((u) => u.id === id)?.img;
  const img = data ? Buffer.from(data as string, "base64") : url ? await shrink(url) : null;
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=2592000" } });
}
