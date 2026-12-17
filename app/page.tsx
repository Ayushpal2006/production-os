import { Go } from "./go";
import Link from "next/link";
import { holderName, holds, onLeave, personField, pipeline, session, today, type Task, admin, hirer } from "@/lib/supabase";
import { addTask, doneTask, giveTo, markRead } from "./actions";
import { Tour } from "./tour";
import { forToday } from "@/lib/score";
import { Art } from "./guide/art";
import { Alert, Head, Shell, Tell, VideoCard, leaveNote, roleName, shortDate } from "./ui";

export default async function MyWork({ searchParams }: PageProps<"/">) {
  const { error, tour } = await searchParams;
  const { sb, me } = await session();
  const boss = admin(me);
  const [p, tk, nt, pl] = await Promise.all([
    pipeline(sb),
    sb.from("tasks").select("*").is("done_at", null).order("urgent", { ascending: false }).order("due", { nullsFirst: false }),
    sb.from("notifications").select("id, body, video_id").is("read_at", null).order("id", { ascending: false }).limit(20),
    boss ? sb.from("plan_items").select("status").eq("day", today()).neq("status", "dropped") : null,
  ]);
  const mine = p.videos.filter((v) => !p.live(v) && holds(me, v, p.stageOf.get(v.stage_id)!));
  const others = p.videos.filter((v) => !p.live(v) && !mine.includes(v));
  const drafts = pl?.data?.filter((i) => i.status === "draft").length ?? 0;
  const tasks = (tk.data ?? []) as Task[];
  const myTasks = tasks.filter((t) => t.member_id === me.id);
  const teamTasks = tasks.filter((t) => t.member_id !== me.id);
  const person = (id: string | null) => p.members.find((m) => m.id === id)?.name ?? "someone";
  // Today: urgent, sent back, no date, or due by today. The rest is folded under "Later" so the day starts with a short list.
  const now = today();
  const nowV = mine.filter((v) => p.sentBack.has(v.id) || forToday(p.due(v), v.urgent, now));
  const nowT = myTasks.filter((t) => forToday(t.due, t.urgent, now));
  const laterV = mine.filter((v) => !nowV.includes(v));
  const laterT = myTasks.filter((t) => !nowT.includes(t));
  const todo = nowV.length + nowT.length;
  const later = laterV.length + laterT.length;
  const mineRow = (t: Task) => <TaskRow key={t.id} t={t} who={t.created_by === me.id ? "Your own note" : `From ${person(t.created_by)}`} />;
  const mineCard = (v: (typeof mine)[number]) => <VideoCard key={v.id} v={v} stage={p.stageOf.get(v.stage_id)!} holder="with you" late={p.late(v)} due={p.due(v)} sentBack={p.sentBack.has(v.id)} />;
  // Videos whose every holder is on leave today: they will not move until someone else gets them.
  const stuck = p.videos.filter((v) => {
    const h = p.members.filter((m) => holds(m, v, p.stageOf.get(v.stage_id)!));
    return !p.live(v) && h.length > 0 && h.every(onLeave);
  });
  const TaskRow = ({ t, who }: { t: Task; who: string }) => (
    <li className="card flex items-center gap-3 p-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">{t.title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5">
          {t.urgent && <span className="chip bg-red-600 text-white">Urgent</span>}
          {t.due && <span className={`chip ${t.due < today() ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}`}>{t.due < today() ? "Late, was due" : "Due"} {shortDate(t.due)}</span>}
          <span className="muted">{who}</span>
        </p>
      </div>
      {(boss || t.member_id === me.id || t.created_by === me.id) && (
        <form action={doneTask}><input type="hidden" name="id" value={t.id} /><Go className="btn-plain min-h-10 px-4 py-2 text-sm">Done</Go></form>
      )}
    </li>
  );
  const facts = [
    ["Late", p.videos.filter(p.late).length, "Past their publish date"],
    ["Sent back, not fixed", p.open.length, "Waiting for a correction"],
    ["Fix overdue", p.open.filter((r) => r.deadline < today()).length, "Correction past its deadline"],
    ["Date changed", p.videos.filter((v) => v.date_moves > 0).length, "Publish date was moved"],
  ] as const;

  const makes = ["writer", "presenter", "editor", "senior_editor", "designer"].includes(me.role);
  const places: [string, string, string, boolean?][] = [
    ["/guide", "Learn your role", "four-parts"], ["/me", "My role", "steps"], ["/ideas", "Idea bank", "part-1"], ["/leaderboard", "Leaderboard", "podium"],
    ["/plan", "Today’s plan", "plan", boss], ["/hiring", "Hiring", "interview", hirer(me)], ["/score", "Scorecard", "facts", boss], ["/views", "Views", "part-2", boss],
  ];

  return (
    <Shell me={me}>
      <Tour role={me.role} force={tour === "1"} />
      <Head title={`Hello, ${me.name.split(" ")[0]}`} art={makes ? "your-job" : me.role === "hr" ? "interview" : "team"} role={me.role === "senior_editor" ? "editor" : me.role}>
        {todo ? `${todo} thing${todo > 1 ? "s" : ""} for today.` : "Nothing is waiting for you today."}{later ? ` ${later} more for later.` : ""}
      </Head>
      <Alert error={typeof error === "string" ? error : undefined} />
      <nav aria-label="More" className="-mx-4 mt-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {places.filter(([, , , can]) => can !== false).map(([href, name, art]) => (
          <Link key={href} href={href} data-tour={href === "/guide" ? "guide" : undefined} className="card block w-32 shrink-0 snap-start p-2 text-center hover:border-indigo-400 sm:w-auto">
            <Art name={art} className="aspect-3/2 rounded-2xl" /><span className="mt-2 block pb-1 text-sm leading-tight font-bold">{name}</span>
          </Link>
        ))}
      </nav>

      {/* Without data (a failed read) the card stays away: "nothing is planned" could be wrong. */}
      {pl?.data && (drafts ? (
        <section className="card mt-6 flex flex-wrap items-center justify-between gap-3 border-indigo-400">
          <div>
            <h2>Today’s plan</h2>
            <p className="muted">{drafts} {drafts === 1 ? "task waits" : "tasks wait"} for your approval. Nobody has been told yet.</p>
          </div>
          <Link href="/plan" className="btn">Check and approve</Link>
        </section>
      ) : pl.data.length ? (
        <p className="muted mt-4">Today’s plan is sent: {pl.data.length} {pl.data.length === 1 ? "task" : "tasks"}.</p>
      ) : (
        <p className="card mt-6 text-sm">No tasks are planned for today. <Link href="/plan" className="font-semibold text-indigo-700 underline">Plan the day</Link></p>
      ))}

      {!!nt.data?.length && (
        <section className="card mt-6 border-amber-300 bg-amber-50">
          <div className="flex items-center justify-between gap-3">
            <h2>New for you</h2>
            <form action={markRead}><Go className="text-sm font-semibold text-amber-900 underline">Mark all read</Go></form>
          </div>
          <ul className="mt-2 space-y-1.5 text-sm">
            {nt.data.map((n) => (
              <li key={n.id}>{n.video_id ? <Link className="underline" href={`/videos/${n.video_id}`}>{n.body}</Link> : n.body}</li>
            ))}
          </ul>
        </section>
      )}

      {boss && !!stuck.length && (
        <section className="card mt-6 border-red-300 bg-red-50">
          <h2>Holder is on leave ({stuck.length})</h2>
          <p className="muted">These videos will wait until the leave ends. Open one and give it to someone else.</p>
          <ul className="mt-3 space-y-3 text-sm">
            {stuck.map((v) => {
              const s = p.stageOf.get(v.stage_id)!;
              const field = personField[s.owner_role];
              return (
                <li key={v.id} className="rounded-2xl bg-white p-3">
                  <p><Link className="font-semibold underline" href={`/videos/${v.id}`}>{v.urgent ? "URGENT: " : ""}{v.title}</Link> · {s.name}, with {holderName(v, s, p.members)}</p>
                  {/* A check step belongs to a role, not one person, so there is nobody to swap: another super admin approves it. */}
                  {field && (
                    <form action={giveTo} className="mt-2 flex gap-2">
                      <input type="hidden" name="id" value={v.id} />
                      <input type="hidden" name="field" value={field} />
                      <select name="member" aria-label={`Give ${v.title} to`} required defaultValue="">
                        <option value="" disabled>Give it to…</option>
                        {p.members.filter((m) => !onLeave(m)).map((m) => <option key={m.id} value={m.id}>{m.name} ({roleName[m.role]})</option>)}
                      </select>
                      <Go className="btn-plain min-h-10 shrink-0 px-4 py-2 text-sm">Give</Go>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-6" data-tour="work">
        <h2>Today</h2>
        {!!nowT.length && <ul className="mt-3 grid gap-3 sm:grid-cols-2">{nowT.map(mineRow)}</ul>}
        {nowV.length ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{nowV.map(mineCard)}</div>
        ) : !nowT.length && (
          <div className="card mt-3 grid grid-cols-[8rem_1fr] items-center gap-4 p-3 text-sm text-slate-600 sm:grid-cols-[14rem_1fr]"><Art name="rest" className="rounded-2xl" /><p>
            All done for today. See everything in progress on the <Link href="/board" className="font-semibold text-indigo-700 underline">board</Link>.
          </p></div>
        )}
        {!!later && (
          <details className="card mt-3">
            <summary className="cursor-pointer font-bold">Later ({later}): not due today</summary>
            {!!laterT.length && <ul className="mt-3 grid gap-3 sm:grid-cols-2">{laterT.map(mineRow)}</ul>}
            {!!laterV.length && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{laterV.map(mineCard)}</div>}
          </details>
        )}
        <details className="card mt-3">
          <summary className="cursor-pointer font-bold">{boss ? "Give a task (work that is not a video)" : "Add a task for yourself"}</summary>
          <form action={addTask} className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><label htmlFor="t_title">What needs doing?</label><input id="t_title" name="title" required /></div>
            {boss ? (
              <div>
                <label htmlFor="t_member">For</label>
                <select id="t_member" name="member" defaultValue={me.id}>
                  {p.members.map((m) => <option key={m.id} value={m.id}>{m.name} ({roleName[m.role]}){leaveNote(m) ? `, ${leaveNote(m)!.toLowerCase()}` : ""}</option>)}
                </select>
              </div>
            ) : <input type="hidden" name="member" value={me.id} />}
            <div><label htmlFor="t_due">Due date (optional)</label><input id="t_due" name="due" type="date" min={today()} /></div>
            <label className="flex items-center gap-2"><input type="checkbox" name="urgent" /> Urgent</label>
            {boss && <div className="sm:col-span-2"><Tell /></div>}
            <Go className="btn sm:col-span-2">Add task</Go>
          </form>
        </details>
      </section>

      {!!teamTasks.length && (
        <section className="mt-8">
          <h2>Tasks with the team</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">{teamTasks.map((t) => <TaskRow key={t.id} t={t} who={`With ${person(t.member_id)}`} />)}</ul>
        </section>
      )}

      {boss && !!others.length && (
        <section className="mt-8">
          <h2>With the team</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((v) => {
              const s = p.stageOf.get(v.stage_id)!;
              return <VideoCard key={v.id} v={v} stage={s} holder={holderName(v, s, p.members)} late={p.late(v)} due={p.live(v) ? null : p.due(v)} sentBack={p.sentBack.has(v.id)} />;
            })}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2>Team health</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {facts.map(([label, n, hint]) => (
            <div key={label} className={`card ${n ? "border-red-300 bg-red-50" : ""}`}>
              <dt className="text-sm font-semibold">{label}</dt>
              <dd className={`num text-5xl ${n ? "text-red-700" : "text-emerald-700"}`}>{n}</dd>
              <dd className="muted text-xs">{hint}</dd>
            </div>
          ))}
        </dl>
      </section>

      {boss && p.members.length === 1 && (
        <p className="card mt-8 text-sm">
          You are the only person here. <Link href="/team" className="font-semibold text-indigo-700 underline">Add your team</Link> so videos can be assigned.
        </p>
      )}
    </Shell>
  );
}
