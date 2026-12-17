// Every account whose posts we count (D-42). Pure: also run by `node --test lib/pages.test.mjs`.
// A new YouTube channel for a page: put its channel id (starts with UC) in `yt` and the job reads it from the next hour. Nothing else changes.
export const MAIN = "theskilledbrains";
export type Page = { ig: string; name: string; yt?: string };
export const PAGES: Page[] = [
  { ig: MAIN, name: "The Skilled Brains", yt: "UCQepwC7BNXg-QLWDmYNtf1g" },
  { ig: "forkcast.dev", name: "Forkcast" },
  { ig: "aiupdate.in", name: "AI Update" },
  { ig: "aiseekho.hq", name: "AI Seekho" },
  { ig: "cutaway.hindi", name: "Cutaway" },
  { ig: "shortlisted.hindi", name: "Shortlisted" },
  { ig: "companysecrets.hindi", name: "Company Secrets" },
  { ig: "unexpectedai.hindi", name: "Unexpected AI" },
];
/** The page a post is on. A post without one is from before the other pages were added, so it is ours. */
export const pageOf = (u: { page?: string }) => PAGES.find((p) => p.ig === (u.page ?? MAIN));
export const isMain = (u: { page?: string }) => (u.page ?? MAIN) === MAIN;
