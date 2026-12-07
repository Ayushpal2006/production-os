// The month view of the Calendar. Dates are "2026-12-07", months "2026-12"; noon UTC keeps a date stable in every time zone.

/** Every day shown for a month: whole weeks, Monday first, so it can start and end in the neighbouring months. */
export function monthGrid(ym: string): string[] {
  const d = new Date(`${ym}-01T12:00:00Z`);
  d.setUTCDate(1 - ((d.getUTCDay() + 6) % 7));
  const out: string[] = [];
  while (out.length % 7 || d.toISOString().slice(0, 7) <= ym) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** The month `n` months away. */
export function shiftMonth(ym: string, n: number): string {
  const d = new Date(`${ym}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
