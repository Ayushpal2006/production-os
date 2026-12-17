import Link from "next/link";
import { redirect } from "next/navigation";
import { dueDate } from "@/lib/score";
import { admin, session, today, type Member, type Role, type Task } from "@/lib/supabase";
import { addPlan, deleteRoutine, dropPlanItem, saveRoutine, sendPlan, setPlanItem } from "../actions";
import { Go } from "../go";
import { Linked, Alert, Face, Head, RoleChip, Shell, Tell, roleName, shortDate } from "../ui";

type Item = { id: string; title: string; member_id: string | null; urgent: boolean; status: "draft" | "sent" };
type Routine = { id: string; title: string; member_id: string | null; role: Role | null; days: number[] };

const week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const small = "min-h-11 px-4 py-2 text-sm";
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const makes = (m: Member) => !["pm", "lead", "hr"].includes(m.role);

/** The morning plan: drafted tasks, shared out by the database, that a manager checks and sends. One page per day, a week ahead. */
export default async function Plan({ searchParams }: PageProps<"/plan">) {
  const { error, d } = await searchParams;
  const { sb, me } = await session();
  if (!admin(me)) redirect("/");
  const now = today();
  const days = Array.from({ length: 8 }, (_, i) => dueDate(now, -i)!);
  const day = days.find((x) => x === d) ?? now;
  // First, because it writes the day's repeating tasks that the next query reads.
  const drafted = await sb.rpc("open_plan", { p_day: day });
  const [it, rt, mb, op, dt] = await Promise.all([
    sb.from("plan_items").select("*").eq("day", day).neq("status", "dropped").order("created_at").order("id"),
    sb.from("routines").select("*").order("created_at").order("id"),
    sb.from("members").select("*").order("name"),
    sb.from("tasks").select("member_id, due").is("done_at", null),
    sb.from("tasks").select("member_id, title, done_at").eq("due", day),
  ]);
  const failed = [drafted, it, rt, mb, op, dt].find((r) => r.error)?.error?.message;
  const items = (it.data ?? []) as Item[];
  const routines = (rt.data ?? []) as Routine[];
  const members = ((mb.data ?? []) as Member[]).sort((a, b) => Number(makes(b)) - Number(makes(a)));
  const open = (op.data ?? []) as Pick<Task, "member_id" | "due">[];
  const dated = (dt.data ?? []) as { member_id: string; title: string; done_at: string | null }[];

  const drafts = items.filter((i) => i.status === "draft");
  const sent = items.filter((i) => i.status === "sent");
  const of = (list: Item[], id: string | null) => list.filter((i) => i.member_id === id);
  const people = (list: Item[]) => new Set(list.map((i) => i.member_id).filter(Boolean)).size;
  const nobody = of(drafts, null);
  // Leave is judged for the planned day, not for today.
  const away = (m: Member) => !!m.leave_from && !!m.leave_to && m.leave_from <= day && day <= m.leave_to;
  const openFor = (m: Member) => open.filter((t) => t.member_id === m.id && (!t.due || t.due <= day)).length;
  // A sent task is an ordinary task now, matched by person and title. With the same title twice, both must be done.
  const isDone = (i: Item) => {
    const same = dated.filter((t) => t.member_id === i.member_id && t.title === i.title);
    return same.length > 0 && same.every((t) => t.done_at);
  };
  // Shared tasks never go to managers or HR, so an empty list there is not a gap and needs no card.
  const cards = members.filter((m) => makes(m) || of(drafts, m.id).length);
  const roles = [...new Set(members.filter(makes).map((m) => m.role))];

  const weekday = (iso: string) => week[(new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7];
  const label = (iso: string) => (iso === now ? "Today" : iso === days[1] ? "Tomorrow" : `${weekday(iso)} ${shortDate(iso)}`);
  const personName = (m: Member) => `${m.name} (${roleName[m.role]})${away(m) ? ", on leave" : ""}`;
  const dayField = <input type="hidden" name="day" value={day} />;

  const who = (id: string, value = "") => (
    <div>
      <label htmlFor={id}>Who</label>
      <select id={id} name="who" defaultValue={value}>
        <option value="">Share among everyone who makes videos</option>
        {roles.map((r) => <option key={r} value={`role:${r}`}>Share among {roleName[r].toLowerCase()}s</option>)}
        {members.map((m) => <option key={m.id} value={m.id}>{personName(m)}</option>)}
      </select>
    </div>
  );

  const draftRow = (i: Item) => (
    // A new key after each save: a <select> would otherwise fall back to its old value and the next save would write it back.
    <li key={JSON.stringify(i)} className="rounded-2xl bg-slate-50 p-3">
      <form action={setPlanItem} id={`f${i.id}`}>
        <input type="hidden" name="id" value={i.id} />{dayField}
        <input name="title" aria-label="Task" required defaultValue={i.title} />
        <select name="member" aria-label={`Person for ${i.title}`} defaultValue={i.member_id ?? ""} className="mt-2">
          <option value="">Choose a person</option>
          {members.map((m) => <option key={m.id} value={m.id}>{personName(m)}</option>)}
        </select>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="mr-auto mb-0 flex min-h-11 items-center gap-2"><input type="checkbox" name="urgent" form={`f${i.id}`} defaultChecked={i.urgent} /> Urgent</label>
        <form action={dropPlanItem}><input type="hidden" name="id" value={i.id} />{dayField}<Go aria-label={`Remove ${i.title}`} className="min-h-11 px-3 text-sm font-semibold text-red-700 underline">Remove</Go></form>
        <button form={`f${i.id}`} aria-label={`Save ${i.title}`} className={`btn-plain ${small}`}>Save</button>
      </div>
    </li>
  );

  const routineForm = (r?: Routine) => (
    <form key={JSON.stringify(r)} action={saveRoutine} className="mt-3 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={r?.id ?? ""} />{dayField}
      <div><label htmlFor={`rt${r?.id}`}>Task</label><input id={`rt${r?.id}`} name="title" required defaultValue={r?.title} /></div>
      {who(`rw${r?.id}`, r?.role ? `role:${r.role}` : r?.member_id ?? "")}
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-sm font-bold text-slate-700">Days</legend>
        <div className="flex flex-wrap gap-x-4">
          {week.map((w, n) => (
            <label key={w} className="mb-0 flex min-h-11 items-center gap-2 font-medium"><input type="checkbox" name="days" value={n + 1} defaultChecked={(r?.days ?? [1, 2, 3, 4, 5, 6]).includes(n + 1)} /> {w}</label>
          ))}
        </div>
      </fieldset>
      <Go className="btn sm:col-span-2">{r ? "Save repeating task" : "Add repeating task"}</Go>
    </form>
  );
  const routineWho = (r: Routine) => (r.role ? `Shared among ${roleName[r.role].toLowerCase()}s` : r.member_id ? members.find((m) => m.id === r.member_id)?.name : "Shared among everyone who makes videos");

  return (
    <Shell me={me}>
      <Head title={day === now ? "Today’s plan" : "Plan ahead"} art="plan">Write the tasks, check who gets what, then approve.</Head>
      <Alert error={typeof error === "string" ? error : failed} />
      <nav aria-label="Day" className="mt-4 flex flex-wrap gap-2">
        {days.map((x) => (
          <Link key={x} href={`/plan?d=${x}`} prefetch={false} aria-current={x === day ? "page" : undefined}
            className={x === day ? `btn ${small}` : `btn-plain ${small}`}>{label(x)}</Link>
        ))}
      </nav>

      <section className={`card mt-4 ${nobody.length ? "border-amber-300 bg-amber-50" : ""}`}>
        <p className="font-display text-2xl leading-snug font-semibold sm:text-3xl">
          {drafts.length ? `${count(drafts.length, "task")} ready for ${count(people(drafts), "person", "people")}. Nobody has been told yet.`
            : sent.length ? `Sent: ${count(sent.length, "task")} to ${count(people(sent), "person", "people")}.`
            : `No tasks are planned for ${day === now ? "today" : label(day)}.`}
        </p>
        {!!drafts.length && !!sent.length && <p className="muted mt-1">{count(sent.length, "task")} for this day {sent.length === 1 ? "was" : "were"} already sent.</p>}
        {!!nobody.length && <p className="mt-1 text-sm font-semibold text-amber-900">{count(nobody.length, "task")} without a person. Choose one below.</p>}
        {drafts.length ? <a href="#send" className={`btn-plain mt-3 ${small}`}>Go to approve</a> : !sent.length && <p className="muted mt-1">Write them below. Nobody gets a task before you approve.</p>}
      </section>

      {(!!drafts.length || !sent.length) && (
        <section className="mt-6">
          <h2>Who does what</h2>
          <div className="mt-3 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {!!nobody.length && (
              <div className="card min-w-0 border-amber-300 bg-amber-50 p-4">
                <h3 className="font-bold text-amber-900">No person yet</h3>
                <ul className="mt-3 space-y-3">{nobody.map(draftRow)}</ul>
              </div>
            )}
            {cards.map((m) => {
              const list = of(drafts, m.id), n = openFor(m);
              return (
                <div key={m.id} className="card min-w-0 p-4">
                  <h3 className="flex flex-wrap items-center gap-2 font-bold"><Face name={m.name} />{m.name} <RoleChip role={m.role} />{away(m) && <span className="chip bg-red-100 text-red-800">On leave till {shortDate(m.leave_to!)}</span>}</h3>
                  <p className="muted mt-1">{n ? `Already has ${count(n, "open task")}.` : "Has no other open tasks."}</p>
                  {list.length ? <ul className="mt-3 space-y-3">{list.map(draftRow)}</ul> : <p className="mt-3 text-sm font-semibold text-slate-600">{away(m) ? "Away, so no new task." : "No new task yet."}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card mt-6">
        <h2>Add tasks</h2>
        <form action={addPlan} className="mt-3 grid gap-3">
          {dayField}
          <div><label htmlFor="titles">Tasks, one on each line</label><textarea id="titles" name="titles" rows={4} required /></div>
          {who("who")}
          <Go className="btn-plain">Add to the plan</Go>
        </form>
      </section>

      {!!drafts.length && (
        <section id="send" className="card mt-6 scroll-mt-24 border-indigo-400">
          <h2>Approve</h2>
          <form action={sendPlan} className="mt-3 grid gap-4">
            {dayField}
            <Tell />
            <p id="send-note" className={nobody.length ? "text-sm font-semibold text-amber-900" : "muted"}>
              {nobody.length ? `You can send the plan once every task has a person. Still missing: ${nobody.map((i) => i.title).join(", ")}.` : "If you changed a task above, press its Save button first."}
            </p>
            <Go className="btn" disabled={!!nobody.length} aria-describedby="send-note">Approve and send to the team</Go>
          </form>
        </section>
      )}

      {!!sent.length && (
        <section className="mt-6">
          <h2>Already sent</h2>
          <div className="mt-3 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {members.filter((m) => of(sent, m.id).length).map((m) => (
              <div key={m.id} className="card min-w-0 p-4">
                <h3 className="font-bold">{m.name}</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {of(sent, m.id).map((i) => (
                    <li key={i.id} className="flex items-start gap-2">
                      <span className={`chip shrink-0 ${isDone(i) ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-700"}`}>{isDone(i) ? "Done" : "Not done"}</span>
                      <span className="min-w-0 pt-0.5 [overflow-wrap:anywhere]"><Linked text={i.title} />{i.urgent && <b className="text-red-700"> Urgent</b>}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <details className="card mt-6">
        <summary className="cursor-pointer font-bold">Repeating tasks ({routines.length})</summary>
        <p className="muted mt-2">Each morning at 9:00 these are drafted and shared out evenly. Nobody gets them before a manager approves.</p>
        <ul className="mt-3 space-y-2">
          {routines.map((r) => (
            <li key={r.id}>
              <details className="rounded-2xl bg-slate-50 p-3">
                <summary className="min-h-10 cursor-pointer [overflow-wrap:anywhere]"><b>{r.title}</b> <span className="muted">{routineWho(r)}, {[...r.days].sort().map((n) => week[n - 1]).join(" ")}</span></summary>
                {routineForm(r)}
                <form action={deleteRoutine} className="mt-2 text-center"><input type="hidden" name="id" value={r.id} />{dayField}<Go className="min-h-11 px-3 text-sm font-semibold text-red-700 underline">Delete this repeating task</Go></form>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mt-5 font-bold">Add a repeating task</h3>
        {routineForm()}
      </details>
    </Shell>
  );
}
