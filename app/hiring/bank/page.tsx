import { redirect } from "next/navigation";
import { all, type Bank, type Work } from "@/lib/hiring";
import { hirer, session } from "@/lib/supabase";
import { deleteBank, saveBank } from "../../actions";
import { Go } from "../../go";
import { Alert, Linked } from "../../ui";
import { caps } from "../parts";

const words = {
  assignment: { title: "Title", add: "Add an assignment", hint: "Edit one Short (30 to 40 seconds)" },
  question: { title: "Question", add: "Add a question", hint: "What do you check before you send a video?" },
  link: { title: "Name", add: "Add a link", hint: "Application form" },
};

/** Adds an assignment, a question or a link to the bank, or changes `b`. */
function BankForm({ kind, b }: { kind: Bank["kind"]; b?: Bank }) {
  const at = b?.id ?? kind;
  const task = kind === "assignment";
  return (
    <form key={JSON.stringify(b)} action={saveBank} className="mt-3 space-y-3">
      <input type="hidden" name="id" value={b?.id ?? ""} />
      <input type="hidden" name="kind" value={kind} />
      <div><label htmlFor={`title-${at}`}>{words[kind].title}</label><input id={`title-${at}`} name="title" defaultValue={b?.title} placeholder={words[kind].hint} required /></div>
      <div>
        <label htmlFor={`role-${at}`}>Role</label>
        <input id={`role-${at}`} name="role" list="roles" defaultValue={b?.role ?? ""} placeholder="Video editor" aria-describedby={`rolew-${at}`} />
        <p id={`rolew-${at}`} className="mt-1 text-xs text-slate-500">Leave it empty if it fits every role.</p>
      </div>
      {kind !== "link" && <div><label htmlFor={`body-${at}`}>{task ? "Brief: what to do and how to send it" : "What a good answer covers"}</label><textarea id={`body-${at}`} name="body" rows={task ? 8 : 3} defaultValue={b?.body ?? ""} /></div>}
      {kind !== "question" && <div><label htmlFor={`url-${at}`}>{task ? "File link, if they need one" : "Link"}</label><input id={`url-${at}`} name="url" type="url" required={kind === "link"} pattern="https?://.+" title="A link that starts with https://" placeholder="https://" defaultValue={b?.url ?? ""} /></div>}
      <Go className="btn w-full">{b ? "Save" : words[kind].add}</Go>
    </form>
  );
}

/** Managers and HR: assignments, interview questions and links to use again and again. */
export default async function BankPage({ searchParams }: PageProps<"/hiring/bank">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const [bank, tests] = await Promise.all([
    all<Bank>((a, b) => sb.from("hire_bank").select("id, kind, role, title, body, url").order("title").order("id").range(a, b)),
    all<Pick<Work, "bank_id" | "score">>((a, b) => sb.from("hire_tests").select("bank_id, score").order("id").range(a, b)),
  ]);
  const roles = [...new Set(bank.flatMap((b) => b.role ?? []))].sort();

  const used = (b: Bank) => {
    const sent = tests.filter((t) => t.bank_id === b.id);
    const scores = sent.flatMap((t) => t.score ?? []);
    if (!sent.length) return "Not sent yet";
    return `Sent ${sent.length} ${sent.length === 1 ? "time" : "times"}${scores.length ? ` · average score ${(scores.reduce((s, n) => s + n, 0) / scores.length).toFixed(1)} of 5` : ""}`;
  };

  const section = (kind: Bank["kind"], name: string, what: string) => {
    const here = bank.filter((b) => b.kind === kind);
    return (
      <section className="min-w-0">
        <h2>{name} ({here.length})</h2>
        <p className="muted">{what}</p>
        <details className="card mt-3 p-4">
          <summary className="cursor-pointer py-1 font-bold">{words[kind].add}</summary>
          <BankForm kind={kind} />
        </details>
        <div className={`mt-5 grid items-start gap-x-3 gap-y-5 ${kind === "assignment" ? "2xl:grid-cols-2" : kind === "link" ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
          {["", ...roles].map((r) => {
            const list = here.filter((b) => (b.role ?? "") === r);
            return !!list.length && (
              <div key={r} className="min-w-0">
                <h3 className={caps}>{r || "Every role"}</h3>
                <ul className="mt-2 space-y-3">
                  {list.map((b) => (
                    <li key={b.id} className="card min-w-0 p-4 text-sm">
                      <p className="text-base leading-snug font-bold [overflow-wrap:anywhere]">{b.title}</p>
                      {kind === "assignment" && <p className="muted mt-0.5">{used(b)}</p>}
                      {b.body && <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line text-slate-700"><Linked text={b.body} /></p>}
                      {b.url && <a href={b.url} target="_blank" rel="noreferrer" aria-label={`Open ${b.title}`} className="mt-1 inline-block py-2 font-bold underline">{kind === "link" ? "Open" : "Open the file"} ↗</a>}
                      <details className="mt-2">
                        <summary aria-label={`Edit ${b.title}`} className="cursor-pointer py-2.5 font-bold text-slate-600">Edit</summary>
                        <BankForm kind={kind} b={b} />
                        <form action={deleteBank} className="mt-4 border-t border-slate-100 pt-3">
                          <input type="hidden" name="id" value={b.id} />
                          <label className="flex items-start gap-2 font-normal"><input type="checkbox" required className="mt-0.5" /> Delete this from the bank. This cannot be undone.{kind === "assignment" && " People who already have it keep it."}</label>
                          <Go className="mt-2 min-h-10 w-full py-2 text-sm font-semibold text-red-700">Delete</Go>
                        </form>
                      </details>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        {!here.length && <p className="card mt-3 text-sm text-slate-600">Nothing here yet. Add the first one above.</p>}
      </section>
    );
  };

  return (
    <>
      <h1 className="text-3xl sm:text-4xl">Bank</h1>
      <p className="muted mt-1">To give an assignment to people, open a role&apos;s page and pick it there.</p>
      <Alert error={typeof error === "string" ? error : undefined} />
      <datalist id="roles">{roles.map((r) => <option key={r} value={r} />)}</datalist>
      <div className="mt-5 grid items-start gap-8 lg:grid-cols-2 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {section("assignment", "Assignments", "Work a candidate does before you meet them.")}
        {section("question", "Interview questions", "Things to ask when you meet them.")}
      </div>
      <div className="mt-8">{section("link", "Links", "Forms, answers and job descriptions. They also open from the Links button on the board.")}</div>
    </>
  );
}
