import Link from "next/link";
import { redirect } from "next/navigation";
import { shiftMonth } from "@/lib/month";
import { isMain } from "@/lib/pages";
import { short } from "@/lib/pieces";
import { livePosts } from "@/lib/posts";
import { plain } from "@/lib/rank";
import { admin, session, today } from "@/lib/supabase";
import { gained, lastDay, sumOf, type Reading } from "@/lib/views";
import type { Upload } from "@/lib/youtube";
import { addViewFolder, deleteViewFolder, refreshViews, setFolderItem, setIgMonth } from "../actions";
import { Go } from "../go";
import { Picture } from "../picture";
import { Alert, Head, Shell, shortDate } from "../ui";

type Data = { totals: Reading[]; months: { month: string; views: number }[]; folders: { id: string; name: string; items: { source: string; post_id: string }[] }[] };

const n = (x: number) => x.toLocaleString("en-IN");
const monthName = (ym: string, month: "long" | "short" = "long") => new Date(`${ym}-01T12:00:00Z`).toLocaleDateString("en-IN", { month, ...(month === "long" ? { year: "numeric" } : {}), timeZone: "UTC" });
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const upright = (u: Upload) => u.kind === "Short" || u.kind === "Reel";
const shelves = [
  ["Long videos", "aspect-video", "sm:grid-cols-3 lg:grid-cols-4", (u: Upload) => u.on === "YT" && !upright(u)],
  ["Shorts and Reels", "aspect-9/16", "sm:grid-cols-4 lg:grid-cols-6", upright],
  ["Carousels and posts", "aspect-4/5", "sm:grid-cols-4 lg:grid-cols-6", (u: Upload) => u.on === "IG" && !upright(u)],
] as const;

/** Managers only: how the posts of a month (or any dates) are doing, with their pictures, and folders of posts with their own totals. The Skilled Brains only; the other pages are on the Leaderboard. */
export default async function Views({ searchParams }: PageProps<"/views">) {
  const q = await searchParams;
  const { sb, me } = await session();
  if (!admin(me)) redirect("/me");
  const [{ data, error }, live] = await Promise.all([sb.rpc("views_data"), livePosts(sb)]);
  const d = (data ?? { totals: [], months: [], folders: [] }) as Data;
  const posts = live.posts.filter(isMain);

  const custom = isDay(q.from) && isDay(q.to) && q.from <= q.to;
  const thisMonth = today().slice(0, 7);
  const m = custom ? null : typeof q.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.m) ? q.m : thisMonth;
  const [from, to] = custom ? [q.from as string, q.to as string] : [`${m}-01`, lastDay(m!)];
  const back = custom ? `/views?from=${from}&to=${to}` : `/views?m=${m}`;

  /** The views so far of what was posted in a period. The typed Instagram figure of a month replaces the Reels' own counts. */
  const period = (a: string, b: string, month: string | null) => {
    const typed = month ? d.months.find((x) => x.month === month)?.views : undefined;
    const yt = sumOf(posts, "YT", a, b), ig = typed ?? sumOf(posts, "IG", a, b);
    return { yt, ig, typed: typed !== undefined, total: (yt ?? 0) + (ig ?? 0) };
  };
  const now = period(from, to, m);
  const grew = gained(d.totals, from, to);
  const inRange = posts.filter((p) => p.day >= from && p.day <= to).sort((a, b) => (b.views ?? -1) - (a.views ?? -1) || (b.likes ?? -1) - (a.likes ?? -1));
  // The last six months up to the one shown, or up to now.
  const bars = Array.from({ length: 6 }, (_, i) => shiftMonth(m ?? thisMonth, i - 5)).map((x) => ({ x, ...period(`${x}-01`, lastDay(x), x) }));
  const top = Math.max(1, ...bars.map((b) => b.total));
  const post = (source: string, id: string) => posts.find((p) => p.on === source && p.id === id);
  const backField = <input type="hidden" name="back" value={back} />;
  const item = (p: Upload) => <><input type="hidden" name="source" value={p.on} /><input type="hidden" name="post" value={p.id} /></>;
  const count = (p: Upload) => p.views !== undefined ? <><b className="num text-2xl">{short(p.views)}</b> views</> : p.likes !== undefined ? <><b className="num text-2xl">{short(p.likes)}</b> likes</> : "No count yet";

  return (
    <Shell me={me} wide>
      <Head title="Views" art="part-2">New posts and their numbers come in by themselves. Only the project manager and co-founders see this page.</Head>
      <Alert error={typeof q.error === "string" ? q.error : error?.message} />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {m && <Link href={`/views?m=${shiftMonth(m, -1)}`} aria-label="Month before" className="btn-plain min-h-10 px-4 py-2 text-sm">←</Link>}
        <p className="font-display text-xl font-semibold">{m ? monthName(m) : `${shortDate(from)} to ${shortDate(to)}`}</p>
        {m && m < thisMonth && <Link href={`/views?m=${shiftMonth(m, 1)}`} aria-label="Month after" className="btn-plain min-h-10 px-4 py-2 text-sm">→</Link>}
        {custom && <Link href="/views" className="btn-plain min-h-10 px-4 py-2 text-sm">Back to this month</Link>}
        <form action={refreshViews} className="ml-auto">{backField}<Go className="btn-plain min-h-10 px-4 py-2 text-sm">Refresh now</Go></form>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <dl className="card bg-indigo-600 text-white">
          <dt className="text-sm font-semibold text-indigo-100">Views so far on what we posted {m ? `in ${monthName(m)}` : "in these days"}</dt>
          <dd className="num mt-2 text-6xl">{n(now.total)}</dd>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div><dt className="text-sm font-semibold text-indigo-100">YouTube</dt><dd className="num mt-1 text-3xl">{now.yt === undefined ? "–" : n(now.yt)}</dd></div>
            <div><dt className="text-sm font-semibold text-indigo-100">Instagram{now.typed ? ", from Insights" : " Reels"}</dt><dd className="num mt-1 text-3xl">{now.ig === undefined ? "–" : n(now.ig)}</dd></div>
          </div>
          {now.ig === undefined && inRange.some((p) => p.kind === "Reel") && <dd className="mt-3 text-xs text-indigo-100">The Reels of this period have no view count yet.</dd>}
          {!!grew?.views && <dd className="mt-4 text-sm text-indigo-100">The whole channel, old videos too, got {n(grew.views)} YouTube views from {shortDate(grew.from)} to {shortDate(grew.to)}.</dd>}
        </dl>
        <section className="card">
          <h2 className="text-base">By month posted</h2>
          <ol className="mt-3 grid h-44 grid-cols-6 gap-2 sm:gap-4">
            {bars.map((b) => (
              <li key={b.x}>
                <Link href={`/views?m=${b.x}`} aria-current={b.x === m ? "page" : undefined} aria-label={`${monthName(b.x)}: ${n(b.total)} views`} className="group flex h-full flex-col text-center text-xs">
                  <span className="flex flex-1 flex-col justify-end">
                    <span className="mb-1 font-bold">{b.total ? short(b.total) : "–"}</span>
                    <span className="flex flex-col overflow-hidden rounded-xl" style={{ height: `${(82 * b.total) / top}%` }}>
                      <span className={b.x === m ? "bg-pink-400" : "bg-pink-200"} style={{ flexGrow: b.ig ?? 0 }} />
                      <span className={b.x === m ? "bg-indigo-400" : "bg-indigo-100"} style={{ flexGrow: b.yt ?? 0 }} />
                    </span>
                  </span>
                  <span className={`mt-1.5 rounded-full py-1 font-bold group-hover:underline ${b.x === m ? "bg-indigo-600 text-white" : ""}`}>{monthName(b.x, "short")}</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="muted mt-3 flex gap-4 text-xs"><span><span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-indigo-400" />YouTube</span><span><span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-pink-400" />Instagram</span></p>
        </section>
      </div>

      {shelves.map(([name, shape, cols, fits]) => {
        const list = inRange.filter(fits);
        return !!list.length && (
          <section key={name} className="mt-9">
            <h2>{name} ({list.length})</h2>
            <ul className={`mt-3 grid grid-cols-2 gap-x-4 gap-y-6 ${cols}`}>
              {list.map((p) => (
                <li key={p.on + p.id} className="min-w-0">
                  <a href={p.url} target="_blank" rel="noreferrer" className="group block">
                    <span className="block overflow-hidden rounded-2xl"><Picture u={p} className={`${shape} w-full transition-transform duration-300 group-hover:scale-[1.03]`} /></span>
                    <span className="mt-2 block text-sm text-slate-600">{count(p)}</span>
                    <span className="mt-0.5 line-clamp-2 text-sm leading-snug font-bold group-hover:underline">{plain(p.title)}</span>
                    <span className="muted text-xs">{p.on === "YT" ? "YouTube" : "Instagram"} · {shortDate(p.day)}</span>
                  </a>
                  {!!d.folders.length && (
                    <details className="mt-1"><summary className="cursor-pointer text-xs font-bold text-slate-600">Add to a folder</summary>
                      <form action={setFolderItem} className="mt-2 flex flex-wrap gap-2">
                        {backField}{item(p)}<input type="hidden" name="on" value="1" />
                        <select name="folder" aria-label={`Folder for ${p.title}`} required defaultValue="" className="min-w-0 flex-1 py-2 text-sm">
                          <option value="" disabled>Pick one</option>
                          {d.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                        </select>
                        <Go className="btn-plain min-h-10 px-4 py-2 text-sm">Add</Go>
                      </form>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!inRange.length && <p className="card mt-6 text-sm text-slate-600">Nothing was posted in this period.</p>}

      <section className="mt-12">
        <h2>Folders</h2>
        <p className="muted">Group posts your own way (a series, a campaign) and see their views together.</p>
        <div className="mt-3 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.folders.map((f) => {
            const items = f.items.flatMap((i) => post(i.source, i.post_id) ?? []);
            return (
              <div key={f.id} className="card">
                <div className="flex items-baseline justify-between gap-3"><h3 className="font-bold">{f.name}</h3><p className="num text-3xl">{n(items.reduce((s, p) => s + (p.views ?? 0), 0))}</p></div>
                <p className="muted text-xs">{items.length} post{items.length === 1 ? "" : "s"}, all-time views</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {items.map((p) => (
                    <li key={p.on + p.id} className="flex items-center gap-2.5">
                      <Picture u={p} title="" className="h-11 w-16 shrink-0 rounded-lg p-0" />
                      <a href={p.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate underline">{plain(p.title)}</a>
                      <span className="shrink-0 font-bold">{p.views === undefined ? "–" : short(p.views)}</span>
                      <form action={setFolderItem}>{backField}{item(p)}<input type="hidden" name="folder" value={f.id} /><input type="hidden" name="on" value="0" />
                        <Go aria-label={`Take ${p.title} out of ${f.name}`} className="grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100">×</Go>
                      </form>
                    </li>
                  ))}
                </ul>
                <form action={deleteViewFolder} className="mt-3 border-t border-slate-100 pt-2">{backField}<input type="hidden" name="folder" value={f.id} /><Go className="text-xs font-semibold text-red-700">Delete folder</Go></form>
              </div>
            );
          })}
          <form action={addViewFolder} className="card flex items-end gap-2">
            {backField}
            <div className="min-w-0 flex-1"><label htmlFor="folder">New folder</label><input id="folder" name="name" placeholder="Name" required /></div>
            <Go className="btn-plain shrink-0">Add</Go>
          </form>
        </div>
      </section>

      <div className="mt-6 grid items-start gap-3 sm:grid-cols-2">
        <details className="card">
          <summary className="cursor-pointer font-bold">Custom dates</summary>
          <form action="/views" className="mt-3 grid grid-cols-2 gap-3">
            <div><label htmlFor="from">From</label><input id="from" name="from" type="date" defaultValue={from} max={today()} required /></div>
            <div><label htmlFor="to">To</label><input id="to" name="to" type="date" defaultValue={to > today() ? today() : to} max={today()} required /></div>
            <button className="btn-plain col-span-2">Show</button>
          </form>
        </details>
        {m && (
          <details className="card">
            <summary className="cursor-pointer font-bold">Use the Instagram Insights figure for {monthName(m)}</summary>
            <form action={setIgMonth} className="mt-3 space-y-3">
              {backField}<input type="hidden" name="month" value={m} />
              <div>
                <label htmlFor="ig">Views from Instagram Insights</label>
                <input id="ig" name="views" type="number" min={0} inputMode="numeric" defaultValue={d.months.find((x) => x.month === m)?.views ?? ""} />
                <p className="mt-1 text-xs text-slate-500">Insights counts every view on the account. Leave empty to go back to the Reels&apos; own counts.</p>
              </div>
              <Go className="btn-plain w-full">Save</Go>
            </form>
          </details>
        )}
      </div>
    </Shell>
  );
}
