import Link from "next/link";
import { guides, type GuideRole } from "@/lib/guide";
import { hirer } from "@/lib/supabase";
import { Alert, Shell } from "../ui";
import { Art } from "./art";
import { Icon } from "./line-icon";
import { lastWork, load, progress } from "./load";

const pins = ["pin", "clip", "tape", "pin", "tape", "pin", "clip"];
const tilts = ["-1.4deg", "0.9deg", "-0.6deg", "1.5deg", "1.1deg", "-1.2deg", "0.7deg"];

/** The board: one role's guide as pinned cards. Your own role opens card by card; any other role is open to read. */
export default async function GuidePage({ searchParams }: PageProps<"/guide">) {
  const { sb, me, pick, own, done, error } = await load((await searchParams).role);
  const g = pick && guides[pick];
  const p = pick && progress(pick, own, done);
  const next = p?.list.find((m) => !m.done);
  const { work } = own && p?.all ? await lastWork(sb, me.id, pick!) : { work: null };
  const state = !own ? "Open to read" : !p?.all ? "Opens after the last module" : !work ? "Ready for you" : { sent: "Waiting for review", passed: "Passed", again: "Needs a fix" }[work.status];
  const first = `/guide/first-work?role=${pick}`;
  return (
    <Shell me={me}>
      <Alert error={error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Roles" className="flex flex-wrap gap-2">
          {(Object.keys(guides) as GuideRole[]).map((r) => (
            <Link key={r} href={`/guide?role=${r}`} aria-current={r === pick ? "page" : undefined}
              className={`min-h-10 rounded-full border px-4 py-2 text-sm font-bold ${r === pick ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white"}`}>{guides[r].title}</Link>
          ))}
        </nav>
        {hirer(me) && <Link href="/guide/review" className="btn-plain min-h-10 px-4 py-2 text-sm">Progress and reviews</Link>}
      </div>

      {!pick || !g || !p ? (
        <>
          <h1 className="mt-8">Learn your role</h1>
          <ul className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {(Object.keys(guides) as GuideRole[]).map((r) => <li key={r}><Link href={`/guide?role=${r}`} className="card block h-full p-3"><Art name="your-job" role={r} className="rounded-2xl" /><span className="mt-3 block px-1 pb-1 font-display text-lg leading-tight font-semibold">{guides[r].title}</span></Link></li>)}
          </ul>
        </>
      ) : (
        <>
          <div className="mt-6 grid items-center gap-x-10 gap-y-6 md:grid-cols-2">
            <Art name="your-job" role={pick} className="rounded-3xl md:order-last" />
            <div>
              <p className="hand text-2xl text-slate-600">hey {me.name.split(" ")[0]},</p>
              <h1 className="mt-1">Learn your role</h1>
              <p className="mt-3 max-w-xl text-base text-slate-700"><b>{g.title}.</b> {g.job}</p>
              {!own && <p className="muted mt-2">You are reading another role. Nothing is saved.</p>}
              {own && <Link href={next ? `/guide/${next.key}?role=${pick}` : first} className="btn mt-5">{next ? (p.finished ? `Carry on with ${next.n}` : "Start") : "Go to your first work"}</Link>}
              {own && (
                <div className="mt-6 max-w-sm">
                  <p className="text-sm font-bold">{p.finished} of {p.list.length} done</p>
                  <div aria-hidden className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(100 * p.finished) / p.list.length}%` }} /></div>
                </div>
              )}
            </div>
          </div>

          <ol className="mt-12 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-6 md:grid-cols-3">
            {p.list.map((m, i) => {
              const now = own && m === next;
              const cls = `paper ${pins[i % 7]}`, style = { "--tilt": tilts[i % 7] } as React.CSSProperties;
              const body = (
                <>
                  <span className={`relative block overflow-hidden rounded-[1.1rem] ${now ? "outline-3 outline-indigo-500" : ""}`}>
                    <Art name={m.key} role={pick} className={`aspect-4/3 ${m.open ? "" : "opacity-65"}`} />
                    {(m.done || !m.open) && <span className={`absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full ${m.done ? "bg-indigo-600 text-white" : "bg-white"}`}><Icon name={m.done ? "check" : "lock"} size={17} /></span>}
                  </span>
                  <span className="flex flex-1 flex-col px-1 pt-3 pb-1">
                    <span className="font-display text-base leading-tight font-semibold sm:text-lg">{m.title}</span>
                    <span className="sr-only">{m.done ? "Finished" : m.open ? "" : "Locked"}</span>
                    <span className="hand mt-1 text-lg text-slate-600">{m.hand}</span>
                  </span>
                </>
              );
              return <li key={m.key}>{m.open ? <Link href={`/guide/${m.key}?role=${pick}`} className={cls} style={style}>{body}</Link> : <div className={cls} style={style}>{body}</div>}</li>;
            })}
          </ol>

          <section className="card mt-10 flex flex-wrap items-center gap-x-6 gap-y-4 border-transparent bg-indigo-600 p-3 text-white">
            <Art name="first-work" className="max-w-72 rounded-2xl" />
            <div className="min-w-0 flex-1 basis-52"><h2>Your first real work</h2><p className="mt-1 text-sm text-indigo-100">{own ? state : "What this person makes first, and the checklist for it"}</p></div>
            {p.all && <Link href={first} className="btn-plain border-transparent text-slate-900">Open</Link>}
          </section>
        </>
      )}
    </Shell>
  );
}
