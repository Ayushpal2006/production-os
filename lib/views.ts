// The sums behind the Views page. Pure functions only: this file is also run by `node --test lib/views.test.mjs`.
import type { Upload } from "./youtube";

/** One morning's reading of the channel's lifetime view total. */
export type Reading = { day: string; yt_total: number };

const shift = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The last day of a month ("2026-12" gives "2026-12-31"). */
export const lastDay = (ym: string) => shift(shift(`${ym}-28`, 4).slice(0, 8) + "01", -1);

/**
 * Views the channel gained from `from` to `to`, both included. A reading is taken in the morning, so it holds everything up to the
 * day before: the gain is the reading of the morning after `to` (or the newest one) minus the reading on `from` (or the first one
 * after it, when counting began later). `from` and `to` in the answer are the days actually measured. Null with fewer than one reading.
 */
export function gained(readings: Reading[], from: string, to: string): { views: number; from: string; to: string } | null {
  const sorted = [...readings].sort((a, b) => a.day.localeCompare(b.day));
  const start = sorted.find((r) => r.day >= from);
  const end = sorted.filter((r) => r.day <= shift(to, 1)).at(-1);
  if (!start || !end || end.day < start.day) return null;
  return { views: Math.max(0, end.yt_total - start.yt_total), from: start.day, to: end.day };
}

/** Views so far of the posts published from `from` to `to` on one platform. Missing when none of them has a count: "not known" is not zero. */
export function sumOf(posts: Pick<Upload, "day" | "views" | "on">[], on: "YT" | "IG", from: string, to: string): number | undefined {
  const counted = posts.filter((p) => p.on === on && p.day >= from && p.day <= to && p.views !== undefined);
  return counted.length ? counted.reduce((n, p) => n + p.views!, 0) : undefined;
}
