import sharp from "sharp";

/** Only Instagram's own picture servers: the address comes from a data feed, so nothing else is ever fetched. */
export const isInstagramPicture = (url: string) => {
  try { const u = new URL(url); return u.protocol === "https:" && /(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(u.hostname); } catch { return false; }
};

/** A small webp copy of an Instagram picture, or null when it cannot be read. */
export async function shrink(url: string): Promise<Buffer | null> {
  if (!isInstagramPicture(url)) return null;
  try {
    const r = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });
    return r.ok ? await sharp(Buffer.from(await r.arrayBuffer())).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer() : null;
  } catch { return null; }
}
