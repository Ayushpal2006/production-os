// Candidates pasted from a Google Sheet. Pure: also run by `node --test lib/sheet.test.mjs`.
export type SheetRow = { name: string; email: string; phone: string; cv_url: string; work_url: string; source: string; referred_by: string; contacted_by: string; note: string };

/** Cells of copied sheet rows. A cell with a line break inside arrives in double quotes. */
function cells(text: string): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  const t = text.replace(/\r\n?/g, "\n");
  for (let i = 0; i < t.length; i++) {
    const row = rows[rows.length - 1], c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else if (c === '"') quoted = false;
      else row[row.length - 1] += c;
    } else if (c === '"' && row[row.length - 1] === "") quoted = true;
    else if (c === "\t") row.push("");
    else if (c === "\n") rows.push([""]);
    else row[row.length - 1] += c;
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

// The first heading that fits wins, so "Portfolio link" is work and "Resume link" is the CV.
const heads: [keyof SheetRow, RegExp][] = [
  ["referred_by", /referr|reference|came through/i], ["contacted_by", /(contacted|called|reached out) by|reached out/i],
  ["email", /e-?mail/i], ["phone", /phone|mobile|whats\s?app|contact (no|num)/i], ["cv_url", /\bcv\b|resume|résumé/i],
  ["work_url", /portfolio|work (link|sample)|showreel|reel|drive/i], ["source", /source|hear about|found us/i], ["name", /name/i],
];

// Finished test work comes before a portfolio when a sheet has both; the portfolio link then stays in the note.
const handed = /assignment|submission|submitted|test task/i;

/** Reads the heading row to find the columns. A column it does not know goes into the note, so no answer is lost. */
export function parseSheet(text: string): { rows: SheetRow[]; error?: string } {
  const [top, ...body] = cells(text);
  if (!top || !body.length) return { rows: [], error: "Paste the heading row and at least one person" };
  const used = new Set<keyof SheetRow>();
  const work = top.find((h) => handed.test(h) && !/date|time|status|score/i.test(h));
  const cols = top.map((h) => {
    const k = work !== undefined && h === work && !used.has("work_url") ? "work_url" : heads.find(([key, re]) => !used.has(key) && (key !== "work_url" || work === undefined) && re.test(h))?.[0];
    if (k) used.add(k);
    return k;
  });
  if (!used.has("name")) return { rows: [], error: "No Name column found. Copy the heading row too" };
  const rows = body.map((r) => {
    const out: SheetRow = { name: "", email: "", phone: "", cv_url: "", work_url: "", source: "", referred_by: "", contacted_by: "", note: "" };
    const extra: string[] = [];
    top.forEach((h, i) => {
      const v = r[i] ?? "", k = cols[i];
      if (!v) return;
      const link = k === "cv_url" || k === "work_url";
      if (k && (!link || /^https?:\/\/\S+$/.test(v))) out[k] = v;
      else if (!/^timestamp$/i.test(h)) extra.push(h ? `${h}: ${v}` : v);
    });
    return { ...out, note: extra.join("\n") };
  }).filter((r) => r.name);
  return rows.length ? { rows } : { rows, error: "No row with a name was found" };
}
