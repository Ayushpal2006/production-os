import Link from "next/link";
import { redirect } from "next/navigation";
import { guides, worked, type Block } from "@/lib/guide";
import { Shell } from "../../ui";
import { QuickCheck } from "../check";
import { Icon } from "../line-icon";
import { load, progress } from "../load";

const Marks = ({ items, good }: { items: string[]; good?: boolean }) => (
  <ul className="mt-3 space-y-2.5">
    {items.map((t) => (
      <li key={t} className="flex gap-3">
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${good ? "bg-indigo-100 text-indigo-800" : "bg-red-100 text-red-800"}`}>
          {good ? <Icon name="check" size={14} /> : <svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>}
        </span>{t}
      </li>
    ))}
  </ul>
);

const Card = ({ b }: { b: Block }) => (
  <section className="card text-[0.95rem] leading-relaxed">
    <h2>{b.h}</h2>
    {b.text && <p className="mt-2">{b.text}</p>}
    {b.steps && <ol className="mt-3 space-y-2.5">{b.steps.map((t, i) => <li key={t} className="flex gap-3"><span aria-hidden className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs">{i + 1}</span>{t}</li>)}</ol>}
    {b.good && <Marks items={b.good} good />}
    {b.bad && <Marks items={b.bad} />}
  </section>
);

export default async function ModulePage({ params, searchParams }: PageProps<"/guide/[module]">) {
  const { module } = await params;
  const { me, pick, own, done } = await load((await searchParams).role);
  if (!pick) redirect("/guide");
  const { list } = progress(pick, own, done);
  const i = list.findIndex((m) => m.key === module), m = list[i];
  if (!m?.open) redirect(`/guide?role=${pick}`);
  const to = (key: string) => `/guide/${key}?role=${pick}`;
  const after = list[i + 1];
  const row = "flex min-h-10 items-center justify-center gap-2.5 rounded-full text-sm font-semibold max-lg:w-10 lg:justify-start lg:px-4";
  return (
    <Shell me={me}>
      <div className="grid gap-6 lg:grid-cols-[17rem_1fr] lg:gap-10">
        <nav aria-label="Modules" className="lg:sticky lg:top-24 lg:self-start">
          <Link href={`/guide?role=${pick}`} className="inline-block py-2 text-sm font-semibold text-indigo-700 underline">All modules</Link>
          <ol className="mt-2 flex flex-wrap gap-1 lg:block lg:space-y-1">
            {list.map((x) => {
              const inside = <><span className="num">{x.n}</span><span className="flex-1 max-lg:sr-only">{x.title}</span>{x.done ? <Icon name="check" size={16} className="max-lg:hidden" /> : !x.open && <Icon name="lock" size={15} className="max-lg:hidden" />}<span className="sr-only">{x.done ? "Finished" : x.open ? "" : "Locked"}</span></>;
              return (
                <li key={x.key}>
                  {x.open ? <Link href={to(x.key)} aria-current={x === m ? "page" : undefined} className={`${row} ${x === m ? "bg-indigo-600 text-white" : x.done ? "max-lg:bg-indigo-100 hover:bg-indigo-100" : "max-lg:bg-white hover:bg-slate-100"}`}>{inside}</Link>
                    : <span className={`${row} text-slate-600 max-lg:bg-slate-100`}>{inside}</span>}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="max-w-2xl min-w-0 space-y-4">
          <header className="pb-2">
            <p className="hand text-2xl text-slate-600">{m.hand}</p>
            <h1 className="mt-1">{m.title}</h1>
            <p className="muted mt-2">{guides[pick].title}, module {i + 1} of {list.length}.{own ? "" : " You are reading another role: nothing is saved."}</p>
          </header>
          {m.blocks.map((b) => <Card key={b.h} b={b} />)}
          {m.videos && worked.map((w) => (
            <section key={w.url} className="card text-[0.95rem]">
              <a className="font-bold text-indigo-700 underline" href={w.url} target="_blank" rel="noreferrer">{w.title}</a>
              <p className="mt-1 text-xs font-semibold text-slate-500">About {w.views} views (4 Nov 2026)</p>
              <p className="mt-2">{w.notice}</p>
            </section>
          ))}
          <QuickCheck key={`${pick}-${m.key}`} guide={pick} module={m.key} n={m.n} check={m.check} save={own} done={m.done} last={list.every((x) => x.done || x === m)}
            next={after ? { href: to(after.key), label: `Next: ${after.title}` } : { href: to("first-work"), label: "Your first real work" }} />
        </div>
      </div>
    </Shell>
  );
}
