import Link from "next/link";
import { JOBS, onCamera, peopleOf, short } from "@/lib/pieces";
import { PAGES, isMain, pageOf } from "@/lib/pages";
import { livePosts } from "@/lib/posts";
import { byPage, pieces, type Piece } from "@/lib/rank";
import { daysAgo, pipeline, session } from "@/lib/supabase";
import type { Upload } from "@/lib/youtube";
import "./board.css";
import { Live } from "./live";

const TABS = [["", "Everything"], ["yt", "YouTube"], ["reels", "Reels"], ["carousels", "Carousels"]] as const;
const PERIODS = [["7", "7 days", 7], ["", "30 days", 30], ["all", "All time", 0]] as const;
const fits: Record<string, (u: Upload) => boolean> = { "": () => true, yt: (u) => u.on === "YT", reels: (u) => u.kind === "Reel", carousels: (u) => u.kind === "Carousel" };

/** The first day of a period of n days that ends today, in India. No days means no limit. */
const since = (n: number) => (n ? new Date(daysAgo(n - 1)).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");

const hasPic = (p: Piece) => p.parts.some((u) => u.on === "YT");

/** The picture of a video. Instagram's picture links stop working after some days, so a post that is only there gets a plain tile. */
function Thumb({ p, className }: { p: Piece; className: string }) {
  const yt = p.parts.find((u) => u.on === "YT");
  return yt ? <img src={`https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg`} alt="" loading="lazy" className={`aspect-video bg-slate-200 object-cover ${className}`} />
    : <span aria-hidden className={`aspect-video bg-slate-200 ${className}`} />;
}

const N = ({ n, unit, className = "" }: { n: number; unit: string; className?: string }) =>
  <span title={`${n.toLocaleString("en-IN")} ${unit}`} className={`lb-n shrink-0 ${className}`}>{short(n)}<span className="sr-only"> {unit}</span></span>;

/** Open to every member: which posts got the most views. Channel totals stay on /views, for managers. People are ranked only for being on camera, never for writing or editing. */
export default async function Leaderboard({ searchParams }: PageProps<"/leaderboard">) {
  const q = await searchParams;
  const { sb, me } = await session();
  const [{ posts, credits, igDown }, { videos, members }] = await Promise.all([livePosts(sb), pipeline(sb)]);

  const tv = q.tv === "1";
  const on = TABS.find(([k]) => k === q.on)?.[0] ?? "";
  const page = PAGES.find((p) => p.ig === q.pg);
  const [period, periodName, days] = PERIODS.find(([k]) => k === q.p) ?? PERIODS[1];
  const href = (o: { on?: string; p?: string; pg?: string; tv?: boolean }) => {
    const s = new URLSearchParams(Object.entries({ on: o.on ?? on, p: o.p ?? period, pg: o.pg ?? page?.ig ?? "", tv: (o.tv ?? tv) ? "1" : "" }).filter(([, v]) => v)).toString();
    return `/leaderboard${s ? `?${s}` : ""}`;
  };

  const by = on === "carousels" ? "likes" : "views";
  const from = since(days);
  const inPeriod = posts.filter((u) => u.day >= from && (!page || pageOf(u)?.ig === page.ig));
  const shown = inPeriod.filter(fits[on]);
  const [first, ...rest] = pieces(shown, by).slice(0, tv ? 8 : 12);
  // With no picture in the whole list, a column of empty tiles would say nothing.
  const pics = rest.some(hasPic);
  const uncounted = shown.filter((u) => u.views === undefined && u.kind === "Reel").length;
  const faces = onCamera(inPeriod, videos, credits).flatMap((x) => { const m = members.find((y) => y.id === x.id); return m ? [{ ...x, name: m.name, you: m.id === me.id }] : []; }).slice(0, 5);
  const pages = byPage(posts, from);

  /** Where it is, with the count of each place when there are two, then the page and the people. */
  const about = (p: Piece) => {
    const jobs = p.parts.map((u) => peopleOf(u, videos, credits));
    const names = [...new Set(JOBS.flatMap((j) => jobs.map((x) => members.find((m) => m.id === x[j])?.name.split(" ")[0] ?? "")))].filter(Boolean);
    const where = p.parts.length > 1 ? p.parts.map((u) => `${u.kind} ${short(u[by]!)}`).join(" + ") : p.parts[0].kind === "Video" ? "YouTube" : p.parts[0].kind;
    return [where, isMain(p.parts[0]) ? "" : pageOf(p.parts[0])?.name, names.join(", ")].filter(Boolean).join(" · ");
  };
  const tab = (active: boolean) => `flex min-h-10 items-center border-b-2 text-[0.95rem] font-bold whitespace-nowrap ${active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"}`;

  return (
    <main className={`px-4 pt-5 pb-12 sm:px-8 lg:px-10 ${tv ? "lb-tv lg:h-dvh lg:overflow-hidden lg:pb-0" : ""}`}>
      <Live />
      <header className="flex flex-wrap items-end gap-x-10 gap-y-3 border-b border-slate-300">
        <div className="mr-auto pb-4">
          {!tv && <Link href="/" className="inline-flex min-h-10 items-center text-sm font-bold text-slate-500 hover:text-slate-900">← TSB Studio</Link>}
          <h1>{page ? page.name : "Leaderboard"}</h1>
        </div>
        <nav aria-label="What to rank" className="flex max-w-full gap-6 overflow-x-auto">{TABS.map(([k, n]) => <Link key={k} href={href({ on: k })} aria-current={on === k ? "page" : undefined} className={tab(on === k)}>{n}</Link>)}</nav>
        <nav aria-label="Posted in the last" className="flex gap-6">{PERIODS.map(([k, n]) => <Link key={k} href={href({ p: k })} aria-current={period === k ? "page" : undefined} className={tab(period === k)}>{n}</Link>)}</nav>
      </header>
      {igDown && <p className="mt-4 text-sm font-bold text-amber-900">Instagram cannot be read right now, so its numbers are the last ones we saved.</p>}

      <div className="mt-8 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_minmax(0,2.6fr)]">
        {first ? (
          <>
            <section aria-label="First place">
              <a href={first.parts[0].url} target="_blank" rel="noreferrer" className="group block">
                {hasPic(first) && <Thumb p={first} className="mb-6 w-full rounded-2xl" />}
                <p className="flex items-baseline gap-3"><N n={first.n} unit={by} className="text-7xl xl:text-8xl" /><span aria-hidden className="text-lg font-bold text-slate-500">{by}</span></p>
                <h2 className="mt-4 max-w-[22ch] text-2xl leading-tight group-hover:underline xl:text-3xl">{first.title}</h2>
                <p className="muted mt-2">{about(first)}</p>
              </a>
            </section>
            <ol start={2} aria-label="The next ones" className="-mt-3">
              {rest.map((p, i) => (
                <li key={p.id} className="border-b border-slate-200 last:border-0">
                  <a href={p.parts[0].url} target="_blank" rel="noreferrer" className="group flex items-center gap-4 py-3">
                    <span className="lb-n w-6 shrink-0 text-slate-500">{i + 2}</span>
                    {pics && <Thumb p={p} className="hidden w-24 shrink-0 rounded-lg sm:block" />}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 leading-snug font-bold group-hover:underline">{p.title}</span>
                      <span className="muted mt-0.5 block truncate">{about(p)}</span>
                    </span>
                    <N n={p.n} unit={by} className="text-2xl" />
                  </a>
                </li>
              ))}
              {!rest.length && <li className="muted py-3">Nothing else in this period yet.</li>}
            </ol>
          </>
        ) : (
          <p className="text-lg text-slate-600 lg:col-span-2">
            {uncounted ? `${uncounted} ${uncounted === 1 ? "Reel was" : "Reels were"} posted in this period, but no view count has been read yet.` : `Nothing with a count was posted in this period. Choose a longer one above.`}
          </p>
        )}

        <aside className="grid content-start gap-10 sm:grid-cols-2 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
          <section>
            <h2 className="text-lg">Our pages</h2>
            <p className="muted">Views of what they posted, {days ? `last ${periodName}` : "all time"}</p>
            <ul className="mt-3">
              {pages.map((x) => (
                <li key={x.page.ig}>
                  <Link href={href({ pg: page?.ig === x.page.ig ? "" : x.page.ig })} aria-current={page?.ig === x.page.ig ? "page" : undefined} className={`flex min-h-10 items-center justify-between gap-3 hover:underline ${page?.ig === x.page.ig ? "font-bold" : ""}`}>
                    <span className="truncate">{x.page.name}</span>
                    {x.views !== undefined ? <N n={x.views} unit="views" /> : <span className="shrink-0 text-sm text-slate-500">{x.posts ? "no count yet" : x.read ? "no posts" : "not read yet"}</span>}
                  </Link>
                </li>
              ))}
            </ul>
            {page && <Link href={href({ pg: "" })} className="mt-1 inline-flex min-h-10 items-center text-sm font-bold underline">Show all pages</Link>}
          </section>
          {!!faces.length && (
            <section>
              <h2 className="text-lg">On camera</h2>
              <p className="muted">Views of posts they present</p>
              <ul className="mt-3">{faces.map((f) => <li key={f.id} className="flex min-h-10 items-center justify-between gap-3"><span className="truncate">{f.name}{f.you ? " (you)" : ""}</span><N n={f.views} unit="views" /></li>)}</ul>
            </section>
          )}
          <Link href={href({ tv: !tv })} className="hidden min-h-10 items-center text-sm font-bold text-slate-500 hover:text-slate-900 lg:flex">{tv ? "Leave TV view" : "Open on a TV"}</Link>
        </aside>
      </div>
    </main>
  );
}
