// Sums for the hiring pages. Pure: also run by `node --test lib/hiring.test.mjs`.
export const PATH = ["applied", "screen", "assignment", "interview", "offer", "hired"] as const;
export const COLUMNS = [...PATH, "rejected"] as const;
export type HireStage = (typeof COLUMNS)[number];
export type Job = { id: string; title: string; team: string | null; kind: string; priority: string; status: "open" | "paused" | "closed"; target: string | null; note: string | null; public: boolean; created_by: string | null; created_at: string };
export type Person = {
  id: string; job_id: string; name: string; email: string | null; phone: string | null; cv_url: string | null; work_url: string | null;
  source: string | null; referred_by: string | null; contacted_by: string | null; note: string | null; rating: number | null; stage: HireStage; stage_at: string; created_at: string; keep: boolean; member_id: string | null;
};
export type Interview = { id: string; person_id: string; at: string; with_id: string | null; link: string | null };
/** Something to reuse: an assignment to send, or a question to ask. `role` is free text, empty for every role. */
export type Bank = { id: string; kind: "assignment" | "question" | "link"; role: string | null; title: string; body: string | null; url: string | null };
/** One assignment given to one person. `handed` waits for a review. `token` is in the candidate's private link, /assignment/<token>. */
export type Work = {
  id: string; person_id: string; bank_id: string | null; title: string; body: string | null; url: string | null; due: string | null; token: string;
  status: "sent" | "handed" | "passed" | "failed"; work_url: string | null; work_note: string | null; sent_at: string; handed_at: string | null;
  score: number | null; feedback: string | null; reviewed_at: string | null;
};

/** The stages in plain words. */
export const stageName: Record<HireStage, string> = { applied: "Applied", screen: "First check", assignment: "Assignment", interview: "Interview", offer: "Offer", hired: "Hired", rejected: "Not selected" };

/** The places people come from that the forms offer. */
export const SOURCES = ["Naukri.com", "Google Form", "LinkedIn", "Instagram", "WhatsApp", "Friend or referral", "Apply page"];
const places: [RegExp, string][] = [[/naukri/i, "Naukri.com"], [/google form/i, "Google Form"], [/linked\s?in/i, "LinkedIn"], [/insta/i, "Instagram"], [/friend|refer/i, "Friend or referral"], [/whats\s?app/i, "WhatsApp"], [/apply page/i, "Apply page"]];
/** One name for each place, however it was typed. */
export const sourceOf = (source: string | null) => places.find(([is]) => is.test(source ?? ""))?.[1] ?? (source?.trim() || "Not known");

type Origin = Pick<Person, "source" | "referred_by" | "contacted_by">;
// The filter's value starts with what it looks at: s = place, t = the person they came through, c = who reached out.
const origins = (p: Origin) => [["s", sourceOf(p.source)], ["t", p.referred_by?.trim()], ["c", p.contacted_by?.trim()]].flatMap(([k, name]) => (name ? { k, name, value: `${k}:${name.toLowerCase()}` } : []));
/** What the "Came from" filter offers: only what these people have. */
export function fromOptions(people: Origin[]) {
  const seen = new Map(people.flatMap(origins).map((o) => [o.value, o]));
  return ["s", "t", "c"].map((k) => [...seen.values()].filter((o) => o.k === k).sort((a, b) => a.name.localeCompare(b.name)));
}
/** The people who fit every filter in use. */
export function pick<T extends Origin & Pick<Person, "job_id" | "name" | "email" | "phone">>(people: T[], { role, from, find }: { role?: string; from?: string; find?: string }) {
  const words = (find ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return people.filter((p) => {
    const text = [p.name, p.email, p.phone, p.referred_by, p.contacted_by].join(" ").toLowerCase();
    return (!role || p.job_id === role) && (!from || origins(p).some((o) => o.value === from)) && words.every((w) => text.includes(w));
  });
}

const step = (stage: string) => PATH.indexOf(stage as (typeof PATH)[number]); // -1 for rejected
const days = (from: string, to: number) => Math.max(0, (to - Date.parse(from)) / 864e5);

/** Days since a moment, in words for a card. */
export function since(iso: string, now = Date.now()) {
  const d = Math.floor(days(iso, now));
  return d ? `${d} day${d > 1 ? "s" : ""}` : "today";
}

/** The stage one tap moves a person to. None after Hired or Rejected. */
export const nextStage = (stage: HireStage) => (stage === "rejected" ? undefined : PATH[step(stage) + 1]);

/** How many people got at least as far as each stage, and the share (%) of the stage before. The furthest stage counts, so a jump passes the stages between. */
export function funnel(people: Pick<Person, "id" | "stage">[], moves: { person_id: string; from_stage: string; to_stage: string }[]) {
  const far = new Map(people.map((p) => [p.id, Math.max(0, step(p.stage))]));
  for (const m of moves) {
    const f = far.get(m.person_id);
    if (f !== undefined) far.set(m.person_id, Math.max(f, step(m.from_stage), step(m.to_stage)));
  }
  const reached = PATH.map((_, i) => [...far.values()].filter((f) => f >= i).length);
  return PATH.map((stage, i) => ({ stage, count: reached[i], share: i && reached[i - 1] ? Math.round((100 * reached[i]) / reached[i - 1]) : null }));
}

/** Average days from being added to being hired; null when nobody is hired. For a hired person stage_at is the day of the hire. */
export function daysToHire(people: Pick<Person, "stage" | "stage_at" | "created_at">[]) {
  const hired = people.filter((p) => p.stage === "hired");
  return hired.length ? Math.round(hired.reduce((s, p) => s + days(p.created_at, Date.parse(p.stage_at)), 0) / hired.length) : null;
}

/** Where people come from, biggest first, and how many of them were hired. "instagram" and "Instagram " are one place. */
export function sources(people: Pick<Person, "source" | "stage">[]) {
  const by = new Map<string, { name: string; count: number; hired: number }>();
  for (const p of people) {
    const name = sourceOf(p.source), k = name.toLowerCase();
    const s = by.get(k) ?? { name, count: 0, hired: 0 };
    by.set(k, { ...s, count: s.count + 1, hired: s.hired + Number(p.stage === "hired") });
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const jobWords = (s: string) => (s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map((w) => w.replace(/s$/, "")).filter((w) => w.length > 1 && !/^(senior|junior|intern|lead|head|and|for|of|the)$/.test(w));
/** Is something in the bank meant for this role? One shared word is enough ("Video editor" fits "Senior editor"), and no role means every role. */
export const fits = (role: string | null, title: string) => !role || jobWords(role).some((w) => jobWords(title).includes(w));

/** The job description of a role: the link in the bank that is named JD or Job description and made for this role. */
export const jdOf = (bank: Pick<Bank, "kind" | "title" | "role" | "url">[], title: string) =>
  bank.find((b) => b.kind === "link" && b.role && /\bjd\b|job description/i.test(b.title) && fits(b.role, title))?.url ?? undefined;

/** Opens WhatsApp with a ready message. A number of 10 digits is Indian. Null when the number cannot be right. */
export function whatsapp(phone: string | null, text: string) {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return d.length < 10 || d.length > 15 ? null : `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(text)}`;
}

/** Interviews still to come, soonest first. One stays for an hour after its start, so a late joiner finds the link. Rejected people are left out. */
export function upcoming<T extends Pick<Interview, "person_id" | "at">>(interviews: T[], people: Pick<Person, "id" | "stage">[], now = Date.now()) {
  const going = new Set(people.filter((p) => p.stage !== "rejected").map((p) => p.id));
  return interviews.filter((i) => going.has(i.person_id) && Date.parse(i.at) > now - 36e5).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Every row of a query: Supabase hands out at most 1000 at a time. Throws, because a half-read list would show wrong numbers. */
export async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < 1000) return rows;
  }
}
