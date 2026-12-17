import Link from "next/link";
import { guides, type GuideRole } from "@/lib/guide";
import { admin } from "@/lib/supabase";
import { Alert, Shell } from "../ui";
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
        {admin(me) && <Link href="/guide/review" className="btn-plain min-h-10 px-4 py-2 text-sm">Progress and reviews</Link>}
      </div>

      {!pick || !g || !p ? (
        <><h1 className="mt-8">Learn your role</h1><p className="card mt-6 text-sm">Pick a role above to see what that person does and how we want it done.</p></>
      ) : (
        <>
          <div className="mt-8 grid items-end gap-6 md:grid-cols-[1fr_20rem]">
            <div>
              <p className="hand text-2xl text-slate-600">hey {me.name.split(" ")[0]},</p>
              <h1 className="mt-1">Learn your role</h1>
              <p className="mt-3 max-w-xl text-base text-slate-700"><b>{g.title}.</b> {g.job}</p>
              <p className="muted mt-2 max-w-xl">{own ? "Short modules, one after another. A quick check at the end of each opens the next." : "You are reading another role: everything is open and nothing is saved."}</p>
              {own && <Link href={next ? `/guide/${next.key}?role=${pick}` : first} className="btn mt-5">{next ? (p.finished ? `Carry on with ${next.n}` : "Start") : "Go to your first work"}</Link>}
            </div>
            {own && (
              <div className="card">
                <p className="text-xs font-bold text-slate-500">Your progress</p>
                <p className="mt-2"><span className="num text-4xl">{p.finished} / {p.list.length}</span> <span className="text-sm font-semibold text-slate-600">modules</span></p>
                <div aria-hidden className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(100 * p.finished) / p.list.length}%` }} /></div>
                <p className="mt-4 flex justify-between gap-3 text-sm"><span className="font-semibold">First work</span><span className="text-slate-600">{state}</span></p>
              </div>
            )}
          </div>

          <ol className="mt-12 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
            {p.list.map((m, i) => {
              const now = own && m === next;
              const cls = `paper ${pins[i % 7]}`, style = { "--tilt": tilts[i % 7] } as React.CSSProperties;
              const body = (
                <>
                  <span className={`flex min-h-36 flex-1 flex-col rounded-[1.1rem] p-3.5 sm:min-h-44 ${now ? "bg-linear-to-b from-indigo-400/60 to-indigo-50" : m.done ? "bg-indigo-50" : m.open ? "bg-slate-50" : "bg-slate-100 text-slate-600"}`}>
                    <span className="flex items-center justify-between"><span className="num text-lg">{m.n}</span>{m.done ? <span className="grid h-6 w-6 place-items-center rounded-full bg-indigo-600 text-white"><Icon name="check" size={15} /></span> : !m.open && <Icon name="lock" size={18} />}</span>
                    <Icon name={m.icon} size={26} className="mt-auto" />
                    <span className="mt-2 font-display text-base leading-tight font-semibold sm:text-lg">{m.title}</span>
                    <span className="sr-only">{m.done ? "Finished" : m.open ? "" : "Locked"}</span>
                  </span>
                  <span className="hand px-1 pt-3 pb-1.5 text-center text-lg text-balance text-slate-600">{m.hand}</span>
                </>
              );
              return <li key={m.key}>{m.open ? <Link href={`/guide/${m.key}?role=${pick}`} className={cls} style={style}>{body}</Link> : <div className={cls} style={style}>{body}</div>}</li>;
            })}
          </ol>

          <section className="card mt-10 flex flex-wrap items-center gap-4 border-transparent bg-indigo-600 text-white">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10"><Icon name={p.all ? "star" : "lock"} /></span>
            <div className="min-w-0 flex-1 basis-52"><h2>Your first real work</h2><p className="mt-1 text-sm text-indigo-100">{own ? state : "What this person makes first, and the checklist for it"}</p></div>
            {p.all && <Link href={first} className="btn-plain border-transparent text-slate-900">Open</Link>}
          </section>
        </>
      )}
    </Shell>
  );
}
