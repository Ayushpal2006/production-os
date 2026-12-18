import Link from "next/link";
import { JOBS, onCamera, peopleOf, short } from "@/lib/pieces";
import { PAGES, isMain, pageOf } from "@/lib/pages";
import { livePosts } from "@/lib/posts";
import { byPage, pieces, type Piece } from "@/lib/rank";
import { daysAgo, pipeline, session, today, when } from "@/lib/supabase";
import type { Upload } from "@/lib/youtube";
import { Picture } from "../picture";
import "./board.css";
import { Live } from "./live";

// -1 is this calendar month, the window the Calendar adds up, so the two totals can be put side by side.
const PERIODS = [["7", "7 days", 7], ["", "30 days", 30], ["m", "This month", -1], ["all", "All time", 0]] as const;
/** One shelf per format, ranked in itself: a long video and a Reel are not the same race. */
const SHELVES = [
  { key: "long", name: "Long videos", by: "views", shape: "aspect-video", fits: (u: Upload) => u.on === "YT" && u.kind !== "Short" },
  { key: "reels", name: "Reels and Shorts", by: "views", shape: "aspect-9/16", fits: (u: Upload) => u.kind === "Reel" || u.kind === "Short" },
  { key: "carousels", name: "Carousels", by: "likes", shape: "aspect-4/5", fits: (u: Upload) => u.kind === "Carousel" || u.kind === "Post" },
] as const;

/** The first day of a period of n days that ends today, in India. No days means no limit. */
const since = (n: number) => (n < 0 ? `${today().slice(0, 7)}-01` : n ? new Date(daysAgo(n - 1)).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");

/** Open to every member: which posts got the most views, on all our pages. Channel totals stay on /views, for managers. People are ranked only for being on camera, never for writing or editing. */
export default async function Leaderboard({ searchParams }: PageProps<"/leaderboard">) {
  const q = await searchParams;
  const { sb, me } = await session();
  const [{ posts, credits, readAt }, { videos, members }] = await Promise.all([livePosts(sb), pipeline(sb)]);

  const tv = q.tv === "1";
  const on = SHELVES.find((s) => s.key === q.on)?.key ?? "";
  const page = PAGES.find((p) => p.ig === q.pg);
  const [period, periodName, days] = PERIODS.find(([k]) => k === q.p) ?? PERIODS[1];
  const href = (o: { on?: string; p?: string; pg?: string; tv?: boolean }) => {
    const s = new URLSearchParams(Object.entries({ on: o.on ?? on, p: o.p ?? period, pg: o.pg ?? page?.ig ?? "", tv: (o.tv ?? tv) ? "1" : "" }).filter(([, v]) => v)).toString();
    return `/leaderboard${s ? `?${s}` : ""}`;
  };

  const from = since(days);
  const onPage = posts.filter((u) => !page || pageOf(u)?.ig === page.ig);
  const inPeriod = onPage.filter((u) => u.day >= from);
  // Pieces are made from every post, then cut to the period: a Short and its Reel posted either side of the first day stay one piece, as on the Calendar.
  const ranked = { views: pieces(onPage, "views", videos), likes: pieces(onPage, "likes", videos) };
  const shelves = SHELVES.filter((s) => (on ? s.key === on : !tv || s.key !== "carousels")).map((s) => {
    // Full rows: long videos have one big card and small ones beside it, a TV has one row for each shelf.
    const top = s.key === "long" ? (tv ? (on ? 10 : 5) : on ? 13 : 5) : tv ? 8 : on ? 18 : 6;
    return { ...s, posts: inPeriod.filter(s.fits).length, list: ranked[s.by].filter((p) => p.day >= from && s.fits(p.parts[0])).slice(0, top) };
  });
  const faces = onCamera(inPeriod, videos, credits).flatMap((x) => { const m = members.find((y) => y.id === x.id); return m ? [{ ...x, name: m.name, you: m.id === me.id }] : []; }).slice(0, 5);

  /** The page when it is not our main one, the people, and the count of each place when there are two. */
  const about = (p: Piece) => {
    const jobs = p.parts.map((u) => peopleOf(u, videos, credits));
    const names = [...new Set(JOBS.flatMap((j) => jobs.map((x) => members.find((m) => m.id === x[j])?.name.split(" ")[0] ?? "")))].filter(Boolean);
    return [isMain(p.parts[0]) ? "" : pageOf(p.parts[0])?.name, p.parts.length > 1 && p.parts.map((u) => `${u.kind} ${short(u.views ?? 0)}`).join(" + "), names.join(", ")].filter(Boolean).join(" · ");
  };
  const tab = (active: boolean) => `flex min-h-10 items-center border-b-2 text-[0.95rem] font-bold whitespace-nowrap ${active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"}`;

  return (
    <main className={`px-4 pt-4 pb-12 sm:px-8 lg:px-10 ${tv ? "lb-tv lg:h-dvh lg:overflow-hidden lg:pb-0" : ""}`}>
      <Live />
      <header className="flex flex-wrap items-end gap-x-10 gap-y-2 border-b border-slate-300">
        <div className="mr-auto pb-3">
          {!tv && <Link href="/" className="inline-flex min-h-10 items-center text-sm font-bold text-slate-500 hover:text-slate-900">← TSB Studio</Link>}
          <h1>{page ? page.name : "Leaderboard"}</h1>
        </div>
        <nav aria-label="What to rank" className="flex max-w-full gap-6 overflow-x-auto">{[{ key: "", name: "Everything" }, ...SHELVES].map((s) => <Link key={s.key} href={href({ on: s.key })} aria-current={on === s.key ? "page" : undefined} className={tab(on === s.key)}>{s.name}</Link>)}</nav>
        <nav aria-label="Posted in the last" className="flex gap-6">{PERIODS.map(([k, n]) => <Link key={k} href={href({ p: k })} aria-current={period === k ? "page" : undefined} className={tab(period === k)}>{n}</Link>)}</nav>
      </header>
      <p className="mt-3 text-sm text-slate-500">Views so far of what was posted {days < 0 ? "this month" : days ? `in the last ${periodName}` : "at any time"}, on {page ? page.name : "all our pages"}.{readAt && ` Numbers read ${when(readAt)}.`}</p>

      <nav aria-label="Our pages" className="mt-5 grid grid-cols-4 gap-x-2 gap-y-3 lg:grid-cols-8">
        {byPage(posts, from).map((x) => {
          const active = page?.ig === x.page.ig;
          return (
            <Link key={x.page.ig} href={href({ pg: active ? "" : x.page.ig })} aria-current={active ? "page" : undefined} className={`group min-w-0 ${tv ? "flex items-center gap-2.5" : "py-1.5 text-center"} ${page && !active ? "opacity-45 hover:opacity-100" : ""}`}>
              <img src={`/pages/${x.page.ig}.webp`} alt="" width={160} height={160} className={`aspect-square shrink-0 rounded-full bg-slate-200 object-cover ${tv ? "w-12" : "mx-auto w-14 lg:w-20"} ${active ? "outline-3 outline-offset-3 outline-slate-900" : ""}`} />
              <span className="min-w-0">
              <span className={`block leading-tight font-bold group-hover:underline ${tv ? "text-sm" : "mt-2 text-xs lg:text-sm"}`}>{x.page.name}</span>
              <span className="block text-xs text-slate-500 lg:text-sm" title={x.views?.toLocaleString("en-IN")}>{x.views !== undefined ? `${short(x.views)} views` : x.posts ? "no count yet" : x.read ? "no new posts" : "not read yet"}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className={tv ? "mt-6 space-y-6" : "mt-8 space-y-12"}>
        {shelves.map((s) => {
          const big = s.key === "long";
          return (
            <section key={s.key}>
              <h2 className={tv ? "text-xl" : "text-2xl"}>{s.name}{s.by === "likes" && <span className="ml-3 font-sans text-sm font-medium text-slate-500">by likes: Instagram gives no views for them</span>}</h2>
              {s.list.length ? (
                <ol className={`grid gap-x-4 gap-y-6 ${tv ? `mt-2.5 ${big ? "grid-cols-2 lg:grid-cols-5" : "grid-cols-4 lg:grid-cols-8"}` : `mt-4 grid-cols-2 ${big ? "lg:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-6"}`}`}>
                  {s.list.map((p, i) => {
                    const first = big && !i && !tv, u = p.parts[0];
                    return (
                      <li key={p.id} className={`min-w-0 ${first ? "col-span-2 lg:row-span-2" : ""}`}>
                        <a href={u.url} target="_blank" rel="noreferrer" title={p.title} className="group block">
                          <span className="block overflow-hidden rounded-2xl">
                            <Picture u={u} title={p.title} className={`${s.shape} w-full transition-transform duration-300 group-hover:scale-[1.03]`} />
                          </span>
                          <span className="mt-2.5 flex items-baseline gap-1.5" title={`${p.n.toLocaleString("en-IN")} ${s.by}`}>
                            <span className={`mr-1 font-bold text-slate-500 ${first ? "text-2xl" : "text-base"}`}>#{i + 1}</span><span className={`lb-n ${first ? "text-5xl" : "text-2xl"}`}>{short(p.n)}</span><span className="text-sm text-slate-500">{s.by}</span></span>
                          <span className={`mt-1 font-bold group-hover:underline ${first ? "line-clamp-2 text-xl leading-tight" : tv ? "line-clamp-1 text-sm" : "line-clamp-2 text-sm leading-snug"}`}>{p.title}</span>
                          <span className="block truncate text-xs text-slate-500">{about(p)}</span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
              ) : <p className="muted mt-2">{s.posts ? `${s.posts} posted, but no ${s.by} count has been read yet.` : `Nothing posted ${days < 0 ? "this month" : days ? `in the last ${periodName}` : "yet"}.`}</p>}
            </section>
          );
        })}
      </div>

      {!tv && (
        <footer className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-slate-300 pt-4 text-sm">
          {!!faces.length && <p><b>On camera:</b> {faces.map((f) => `${f.name}${f.you ? " (you)" : ""} ${short(f.views)} views`).join(", ")}</p>}
          <Link href={href({ tv: true })} className="ml-auto hidden min-h-10 items-center font-bold text-slate-500 hover:text-slate-900 lg:flex">Open on a TV</Link>
        </footer>
      )}
    </main>
  );
}
