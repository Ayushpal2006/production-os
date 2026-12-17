import Link from "next/link";
import { JOBS, jobName, onCamera, peopleOf, short } from "@/lib/pieces";
import { livePosts } from "@/lib/posts";
import { daysAgo, pipeline, session } from "@/lib/supabase";
import type { Upload } from "@/lib/youtube";
import { Shell } from "../ui";
import "./board.css";
import { Live } from "./live";

const TABS = [["", "All"], ["yt", "YouTube"], ["ig", "Instagram"]] as const;
const PERIODS = [["7", "Last 7 days", 7], ["", "Last 30 days", 30], ["all", "All we have", 0]] as const;
const RANK = ["#ffd91a", "#d5dedb", "#f0954a"]; // gold, silver, bronze

/** The first day of a period of n days that ends today, in India. No days means no limit. */
const since = (n: number) => (n ? new Date(daysAgo(n - 1)).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");
const order = (i: number) => ({ "--i": i }) as React.CSSProperties;

type Line = { id: string; title: string; url?: string; note?: React.ReactNode; n: number };

const Count = ({ n, unit, className }: { n: number; unit: string; className: string }) =>
  <span title={`${n.toLocaleString("en-IN")} ${unit}`} className={`num shrink-0 lining-nums tabular-nums ${className}`}>{short(n)}<span className="sr-only"> {unit}</span></span>;

function Panel({ name, note, unit, lines, empty, tv }: { name: string; note: string; unit: string; lines: Line[]; empty: string; tv: boolean }) {
  return (
    <section className="lb-panel flex min-w-0 flex-col rounded-3xl p-4">
      <h2 className="lb-head text-[#ffd91a]">{name}</h2>
      <p className={`text-xs text-white/60 ${tv ? "truncate" : ""}`}>{note}</p>
      {lines.length ? (
        <ol className={`mt-2 ${tv ? (lines[0].note ? "grid flex-1 grid-rows-4" : "space-y-1") : ""}`}>
          {lines.map((l, i) => (
            <li key={l.id} style={order(i)} className={`lb-rise flex items-center gap-3 ${tv ? "" : "py-2"}`}>
              <span className="lb-head w-6 shrink-0 text-center text-xl" style={{ color: RANK[i] ?? "rgb(255 255 255 / 0.6)" }}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  {l.url ? <a href={l.url} target="_blank" rel="noreferrer" title={l.title} className={`min-w-0 flex-1 text-sm font-bold hover:underline ${tv ? "line-clamp-2 leading-tight" : "truncate"}`}>{l.title}</a> : <p className="min-w-0 flex-1 truncate text-sm font-bold">{l.title}</p>}
                  <Count n={l.n} unit={unit} className="text-xl" />
                </div>
                {l.note && <div className="mt-1 text-xs text-white/65">{l.note}</div>}
                {l.note && (
                  <div aria-hidden className="mt-1.5 h-1 rounded-full bg-white/8">
                    <div className="lb-bar h-full rounded-full" style={{ width: `${(100 * l.n) / (lines[0].n || 1)}%`, background: RANK[i] ?? "#00d579" }} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="mt-4 rounded-2xl bg-white/5 px-4 py-6 text-center text-sm text-white/65">{empty}</p>}
    </section>
  );
}

/** Open to every member: which posts got the most views. Channel totals stay on /views, for managers. People are ranked only for being on camera, never for writing or editing. */
export default async function Leaderboard({ searchParams }: PageProps<"/leaderboard">) {
  const q = await searchParams;
  const { sb, me } = await session();
  const [{ posts, credits, igDown }, { videos, members }] = await Promise.all([livePosts(sb), pipeline(sb)]);

  const tv = q.tv === "1";
  const on = TABS.find(([k]) => k === q.on)?.[0] ?? "";
  const [period, periodName, days] = PERIODS.find(([k]) => k === q.p) ?? PERIODS[1];
  const href = (o: { on?: string; p?: string; tv?: boolean }) => {
    const s = new URLSearchParams(Object.entries({ on: o.on ?? on, p: o.p ?? period, tv: (o.tv ?? tv) ? "1" : "" }).filter(([, v]) => v)).toString();
    return `/leaderboard${s ? `?${s}` : ""}`;
  };

  const rows = tv ? 4 : 10;
  const name = (id?: string) => members.find((m) => m.id === id)?.name;
  const shown = posts.filter((u) => !on || u.on === on.toUpperCase());
  const within = (n: number) => shown.filter((u) => u.day >= since(n));
  const top = (list: Upload[], by: "views" | "likes") => list.filter((u) => u[by] !== undefined).sort((a, b) => b[by]! - a[by]!);
  const credit = (u: Upload) => {
    const p = peopleOf(u, videos, credits);
    // Across a room there is space for first names only.
    if (tv) return [...new Set(JOBS.flatMap((j) => name(p[j])?.split(" ")[0] ?? []))].join(", ");
    return JOBS.flatMap((j) => (name(p[j]) ? `${jobName(j, u.kind)}: ${name(p[j])}` : [])).join(" · ");
  };
  const chip = (u: Upload) => <span className={`chip shrink-0 px-2 py-0.5 text-white ${u.on === "YT" ? "bg-red-700" : "bg-pink-700"}`}>{tv ? u.on : u.on === "YT" ? "YouTube" : "Instagram"} {u.kind}</span>;
  const line = (u: Upload, by: "views" | "likes"): Line => ({
    id: u.on + u.id, title: u.title, url: u.url, n: u[by]!,
    note: <span className={`flex items-center gap-x-2 gap-y-1 ${tv ? "" : "flex-wrap"}`}>{chip(u)}<span title={credit(u)} className={tv ? "truncate" : ""}>{credit(u)}</span></span>,
  });

  const chosen = within(days);
  const podium = top(chosen, "views").slice(0, 3);
  const faces = onCamera(chosen, videos, credits).flatMap((x) => (name(x.id) ? { id: x.id, title: name(x.id)!, n: x.views, note: tv ? undefined : `${x.posts} post${x.posts === 1 ? "" : "s"}` } : [])).slice(0, tv ? 3 : 10);
  const carousels = top(chosen.filter((u) => u.kind === "Carousel"), "likes").slice(0, rows);
  const pill = (active: boolean) => `rounded-full px-3 py-2 text-sm whitespace-nowrap sm:px-4 font-bold transition-colors ${active ? "bg-[#ffd91a] text-[#012816]" : "text-white/75 hover:bg-white/10 hover:text-white"}`;
  const group = "flex max-w-full overflow-x-auto rounded-full bg-white/8 p-1";

  const camera = <Panel tv={tv} name="On camera" note={`${periodName}. Views of posts they present.`} unit="views" lines={faces} empty="No post in this period has a presenter's name on it yet." />;
  const board = (
    <div className={`lb-board ${tv ? "lb-tv flex min-h-dvh flex-col gap-3 p-4 lg:h-dvh lg:overflow-hidden" : "space-y-4 rounded-3xl p-3 sm:p-6"}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="lb-head mr-auto text-3xl sm:text-4xl"><span className="text-[#ffd91a]">Most</span> viewed</h1>
        <nav aria-label="Platform" className={group}>{TABS.map(([k, n]) => <Link key={k} href={href({ on: k })} aria-current={on === k ? "page" : undefined} className={pill(on === k)}>{n}</Link>)}</nav>
        <nav aria-label="Period for the top 3" className={group}>{PERIODS.map(([k, n]) => <Link key={k} href={href({ p: k })} aria-current={period === k ? "page" : undefined} className={pill(period === k)}>{n}</Link>)}</nav>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-white/65">
          Posts published in each period, ranked by all the views they have so far.
          {igDown && on !== "yt" && <span className="font-bold text-[#ffd91a]"> Instagram cannot be read right now, so its numbers are the last ones we saved.</span>}
        </p>
        <div className="flex items-center gap-4"><Live /><Link href={href({ tv: !tv })} className={`rounded-full bg-white/8 px-4 py-2 text-sm font-bold hover:bg-white/15 ${tv ? "" : "hidden sm:block"}`}>{tv ? "Exit TV" : "TV screen"}</Link></div>
      </div>

      {shown.length ? (
        <>
          <div className={tv ? "grid gap-3 lg:grid-cols-4" : ""}>
            <section aria-label={`Top 3, ${periodName.toLowerCase()}`} className={tv ? "lg:col-span-3" : ""}>
              {podium.length ? (
                <ol className={`grid h-full gap-3 sm:grid-cols-3 ${tv ? "" : "items-end"}`}>
                  {podium.map((u, i) => (
                    <li key={u.on + u.id} style={{ ...order(i * 2), ...(i ? { borderColor: `${RANK[i]}66` } : { background: RANK[0] }) }}
                      className={`lb-rise flex min-w-0 flex-col rounded-3xl border border-transparent sm:row-start-1 ${tv ? "p-4" : `p-5 ${["sm:min-h-56", "sm:min-h-48", "sm:min-h-44"][i]}`} ${["text-[#012816] sm:col-start-2", "lb-panel sm:col-start-1", "lb-panel sm:col-start-3"][i]}`}>
                      <div className="flex items-start justify-between gap-3">
                        <span className={`lb-head leading-none ${tv ? "text-4xl" : "text-5xl"}`} style={i ? { color: RANK[i] } : undefined}>{i + 1}</span>
                        {chip(u)}
                      </div>
                      <a href={u.url} target="_blank" rel="noreferrer" title={u.title} className="mt-2 line-clamp-2 font-bold leading-snug hover:underline">{u.title}</a>
                      <p className="mt-1 text-xs opacity-75">{credit(u)}</p>
                      <p className="mt-auto flex items-baseline gap-2 pt-2"><Count n={u.views!} unit="views" className={i ? "text-4xl" : "text-5xl"} /><span aria-hidden className="text-sm font-bold opacity-75">views</span></p>
                    </li>
                  ))}
                </ol>
              ) : <p className="lb-panel grid h-full place-items-center rounded-3xl px-4 py-10 text-center text-white/65">No post with a view count was published in this period. Choose a longer one above.</p>}
            </section>
            {tv && camera}
          </div>
          <div className={`grid ${tv ? `min-h-0 flex-1 gap-3 ${on === "yt" ? "lg:grid-cols-3" : "lg:grid-cols-4"}` : "gap-4 lg:grid-cols-2"}`}>
            {PERIODS.map(([k, n, d]) => <Panel key={k} tv={tv} name={n} note={d ? "By views" : "Every post we have numbers for, by views"} unit="views" lines={top(within(d), "views").slice(0, rows).map((u) => line(u, "views"))} empty="No post with a view count was published in this period." />)}
            <div className={tv ? "contents" : "min-w-0 space-y-4"}>
              {!tv && camera}
              {on !== "yt" && <Panel tv={tv} name="Carousels, by likes" note={`${periodName}. They have no view count.`} unit="likes" lines={carousels.map((u) => line(u, "likes"))} empty="No carousel with a like count in this period." />}
            </div>
          </div>
        </>
      ) : (
        <div className="lb-panel rounded-3xl px-4 py-16 text-center">
          <p className="lb-head text-2xl">No posts yet</p>
          <p className="mt-2 text-sm text-white/65">Numbers show here once a post is live and has been read. This page checks again by itself.</p>
        </div>
      )}
    </div>
  );
  return tv ? <main>{board}</main> : <Shell me={me}>{board}</Shell>;
}
