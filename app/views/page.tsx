import Link from "next/link";
import { redirect } from "next/navigation";
import { shiftMonth } from "@/lib/month";
import { admin, session, today } from "@/lib/supabase";
import { gained, lastDay, published, type Reading } from "@/lib/views";
import { addViewFolder, deleteViewFolder, refreshViews, setFolderItem, setIgMonth } from "../actions";
import { Go } from "../go";
import { Alert, Shell, shortDate } from "../ui";

type Post = { source: "YT" | "IG"; post_id: string; title: string; url: string; day: string; kind: string; views: number };
type Data = { totals: Reading[]; posts: Post[]; months: { month: string; views: number }[]; folders: { id: string; name: string; items: { source: string; post_id: string }[] }[] };

const n = (x: number) => x.toLocaleString("en-IN");
const monthName = (ym: string) => new Date(`${ym}-01T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Managers only: views for a month or any date range, YouTube and Instagram together, and folders of uploads with their own totals. */
export default async function Views({ searchParams }: PageProps<"/views">) {
  const q = await searchParams;
  const { sb, me } = await session();
  if (!admin(me)) redirect("/me");
  const { data, error } = await sb.rpc("views_data");
  const d = (data ?? { totals: [], posts: [], months: [], folders: [] }) as Data;

  const custom = isDay(q.from) && isDay(q.to) && q.from <= q.to;
  const m = custom ? null : typeof q.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.m) ? q.m : today().slice(0, 7);
  const [from, to] = custom ? [q.from as string, q.to as string] : [`${m}-01`, lastDay(m!)];
  const back = custom ? `/views?from=${from}&to=${to}` : `/views?m=${m}`;

  /** One period: YouTube from the morning readings; Instagram from the typed month figure when there is one, else from Reel plays. */
  const period = (a: string, b: string, month: string | null) => {
    const yt = gained(d.totals, a, b);
    const typed = month ? d.months.find((x) => x.month === month)?.views : undefined;
    const ig = typed ?? published(d.posts, "IG", a, b);
    return { yt, ig, typed: typed !== undefined, total: (yt?.views ?? 0) + ig };
  };
  const now = period(from, to, m);
  const before = m ? period(`${shiftMonth(m, -1)}-01`, lastDay(shiftMonth(m, -1)), shiftMonth(m, -1)) : null;
  const change = before && before.total > 0 ? Math.round((100 * (now.total - before.total)) / before.total) : null;
  const inRange = d.posts.filter((p) => p.day >= from && p.day <= to);
  const post = (source: string, id: string) => d.posts.find((p) => p.source === source && p.post_id === id);
  const backField = <input type="hidden" name="back" value={back} />;
  const source = (p: Post) => <span className={`chip ${p.source === "YT" ? "bg-red-100 text-red-800" : "bg-pink-100 text-pink-800"}`}>{p.source === "YT" ? "YouTube" : `Instagram ${p.kind}`}</span>;

  return (
    <Shell me={me}>
      <h1>Views</h1>
      <p className="muted mt-1">Only the project manager and co-founders see this page. Read every morning from public data; nothing is typed in.</p>
      <Alert error={typeof q.error === "string" ? q.error : error?.message} />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {m && <Link href={`/views?m=${shiftMonth(m, -1)}`} aria-label="Month before" className="btn-plain min-h-10 px-4 py-2 text-sm">←</Link>}
        <p className="font-display text-xl font-semibold">{m ? monthName(m) : `${shortDate(from)} to ${shortDate(to)}`}</p>
        {m && m < today().slice(0, 7) && <Link href={`/views?m=${shiftMonth(m, 1)}`} aria-label="Month after" className="btn-plain min-h-10 px-4 py-2 text-sm">→</Link>}
        {custom && <Link href="/views" className="btn-plain min-h-10 px-4 py-2 text-sm">Back to this month</Link>}
        <form action={refreshViews} className="ml-auto">{backField}<Go className="btn-plain min-h-10 px-4 py-2 text-sm">Refresh now</Go></form>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="card bg-indigo-600 text-white">
          <dt className="text-sm font-semibold text-indigo-100">Total views</dt>
          <dd className="num mt-2 text-5xl">{n(now.total)}</dd>
          <dd className="mt-2 text-xs text-indigo-100">{change === null ? "YouTube + Instagram" : `${change >= 0 ? "+" : ""}${change}% against ${monthName(shiftMonth(m!, -1))}`}</dd>
        </div>
        <div className="card">
          <dt className="text-sm font-semibold">YouTube</dt>
          <dd className="num mt-2 text-5xl">{now.yt ? n(now.yt.views) : "–"}</dd>
          <dd className="muted mt-2 text-xs">
            {now.yt ? (now.yt.from > from ? `Counted from ${shortDate(now.yt.from)}, the first reading.` : "Every view the channel got in this period.")
              : process.env.YOUTUBE_API_KEY ? "No reading in this period." : "Waiting for YOUTUBE_API_KEY on the server."}
          </dd>
        </div>
        <div className="card">
          <dt className="text-sm font-semibold">Instagram</dt>
          <dd className="num mt-2 text-5xl">{n(now.ig)}</dd>
          <dd className="muted mt-2 text-xs">{now.typed ? "Typed in from Insights." : "Plays of the Reels posted in this period."}</dd>
        </div>
      </dl>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            <summary className="cursor-pointer font-bold">Type the Instagram figure for {monthName(m)}</summary>
            <form action={setIgMonth} className="mt-3 space-y-3">
              {backField}<input type="hidden" name="month" value={m} />
              <div>
                <label htmlFor="ig">Views from Instagram Insights</label>
                <input id="ig" name="views" type="number" min={0} inputMode="numeric" defaultValue={d.months.find((x) => x.month === m)?.views ?? ""} />
                <p className="mt-1 text-xs text-slate-500">Insights counts every view on the account; Reel plays count only Reels posted this month. Leave empty to go back to Reel plays.</p>
              </div>
              <Go className="btn-plain w-full">Save</Go>
            </form>
          </details>
        )}
      </div>

      <section className="mt-8">
        <h2>Folders</h2>
        <p className="muted">Group uploads your own way (a series, a campaign) and see their views together.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {d.folders.map((f) => {
            const items = f.items.flatMap((i) => post(i.source, i.post_id) ?? []);
            return (
              <div key={f.id} className="card">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-bold">{f.name}</h3>
                  <p className="num text-3xl">{n(items.reduce((s, p) => s + p.views, 0))}</p>
                </div>
                <p className="muted text-xs">{items.length} upload{items.length === 1 ? "" : "s"}, all-time views</p>
                <ul className="mt-3 space-y-2 text-sm">
                  {items.map((p) => (
                    <li key={p.source + p.post_id} className="flex items-center gap-2">
                      <a href={p.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate underline">{p.title}</a>
                      <span className="shrink-0 font-bold">{n(p.views)}</span>
                      <form action={setFolderItem}>
                        {backField}<input type="hidden" name="folder" value={f.id} /><input type="hidden" name="source" value={p.source} /><input type="hidden" name="post" value={p.post_id} /><input type="hidden" name="on" value="0" />
                        <Go aria-label={`Take ${p.title} out of ${f.name}`} className="grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100">×</Go>
                      </form>
                    </li>
                  ))}
                </ul>
                <form action={deleteViewFolder} className="mt-3 border-t border-slate-100 pt-2">
                  {backField}<input type="hidden" name="folder" value={f.id} />
                  <Go className="text-xs font-semibold text-red-700">Delete folder</Go>
                </form>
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

      <section className="mt-8">
        <h2>Uploads in this period ({inRange.length})</h2>
        {inRange.length ? (
          <ul className="mt-3 space-y-2">
            {inRange.map((p) => (
              <li key={p.source + p.post_id} className="card flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                <div className="min-w-0 flex-1 basis-56">
                  <a href={p.url} target="_blank" rel="noreferrer" className="block truncate font-semibold underline">{p.title}</a>
                  <p className="mt-1 flex items-center gap-1.5">{source(p)}<span className="muted text-xs">{shortDate(p.day)}</span></p>
                </div>
                <p className="num text-2xl">{n(p.views)}</p>
                {!!d.folders.length && (
                  <form action={setFolderItem} className="flex gap-2">
                    {backField}<input type="hidden" name="source" value={p.source} /><input type="hidden" name="post" value={p.post_id} /><input type="hidden" name="on" value="1" />
                    <select name="folder" aria-label={`Folder for ${p.title}`} required defaultValue="" className="min-w-32 py-2 text-sm">
                      <option value="" disabled>Add to folder…</option>
                      {d.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                    <Go className="btn-plain min-h-10 px-4 py-2 text-sm">Add</Go>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="card mt-3 text-sm text-slate-600">No upload with a view count was published in this period. Press Refresh now to read today&apos;s numbers.</p>}
      </section>
    </Shell>
  );
}
