import type { Metadata } from "next";
import { db } from "@/lib/supabase";
import { handIn } from "../../actions";
import { Frame } from "../../apply/[id]/frame";
import { Go } from "../../go";
import { Alert, Linked, shortDate } from "../../ui";

/** What open_test() gives out: only what the candidate may see. */
type Open = { name: string; job: string; title: string; body: string | null; url: string | null; due: string | null; status: "sent" | "handed" | "passed" | "failed"; work_url: string | null; fix: string | null };

export const metadata: Metadata = { title: "Your assignment: The Skilled Brains", description: "An assignment from The Skilled Brains.", robots: { index: false, follow: false } };

/** Public, no sign-in: one candidate's assignment, on their private link. */
export default async function Assignment({ params, searchParams }: PageProps<"/assignment/[token]">) {
  const [{ token }, { error }] = await Promise.all([params, searchParams]);
  let t: Open | null = null;
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) {
    const r = await (await db()).rpc("open_test", { p_token: token });
    if (r.error) throw new Error(r.error.message);
    t = r.data as Open | null;
  }
  const note = <Alert error={typeof error === "string" ? error : undefined} />;
  if (!t) return (
    <Frame>
      {note}
      <section className="card mt-6">
        <h1 className="text-3xl sm:text-4xl">This link does not work</h1>
        <p className="mt-3">Please check that you opened the whole link, or ask the person who sent it for a new one.</p>
      </section>
    </Frame>
  );
  // Passed or not is never said here: the team tells them.
  if (t.status === "passed" || t.status === "failed") return (
    <Frame>
      {note}
      <section className="card mt-6">
        <h1 className="text-3xl sm:text-4xl">Thank you, {t.name}</h1>
        <p className="mt-3">Your work has been reviewed. We will write to you.</p>
      </section>
    </Frame>
  );

  const handed = t.status === "handed";
  const form = (
    // A new key after each save, so the fields show what was saved.
    <form key={`${t.status}${t.work_url}`} action={handIn} className="mt-4 space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="url">Link to your work</label>
        <input id="url" name="url" type="url" inputMode="url" pattern="https?://.+" title="A link that starts with https://" placeholder="https://" maxLength={600} defaultValue={handed ? "" : (t.work_url ?? "")} aria-describedby="url-does" required />
        <p id="url-does" className="mt-1 text-sm text-slate-600">Set it so that anyone with the link can open it, or we cannot see it.</p>
      </div>
      <div><label htmlFor="note">Anything we should know? (optional)</label><textarea id="note" name="note" rows={4} maxLength={2000} /></div>
      <Go className="btn w-full">{handed ? "Send this link instead" : t.fix ? "Send the new version" : "Send my work"}</Go>
    </form>
  );
  return (
    <Frame>
      {note}
      <p className="mt-6 font-bold text-slate-600 [overflow-wrap:anywhere]">{handed ? t.job : `Hello ${t.name}. This is your assignment for ${t.job}.`}</p>
      <h1 className="mt-1 text-3xl [overflow-wrap:anywhere] sm:text-4xl">{handed ? `Thank you, ${t.name}` : t.title}</h1>
      {handed && (
        <section className="card mt-5">
          <p>We have your work and will look at it soon.</p>
          <p className="mt-3 text-sm font-bold text-slate-700">The link you sent</p>
          <a href={t.work_url ?? undefined} target="_blank" rel="noreferrer" className="inline-block py-2 font-bold [overflow-wrap:anywhere] underline">{t.work_url}</a>
          <details className="mt-2 border-t border-slate-100 pt-2">
            <summary className="cursor-pointer py-2.5 font-bold">Send a different link</summary>
            <p className="muted">You can change it until we review your work.</p>
            {form}
          </details>
        </section>
      )}
      {!handed && t.fix && (
        <section className="mt-5 rounded-3xl border border-amber-300 bg-amber-50 p-5 text-amber-900">
          <h2>What to fix</h2>
          <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={t.fix} /></p>
        </section>
      )}
      {/* After a fix is asked the first date has usually passed, so it is not shown. */}
      {!handed && !t.fix && t.due && <p className="mt-4"><span className="chip bg-white text-sm text-slate-800">Send it by {shortDate(t.due)}</span></p>}
      {(t.body || t.url) && (
        <section className="card mt-5">
          <h2>{handed ? t.title : "What to do"}</h2>
          {t.body && <p className="mt-2 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={t.body} /></p>}
          {t.url && <a href={t.url} target="_blank" rel="noreferrer" className="btn-plain mt-4 w-full sm:w-auto">Open the file for this assignment ↗</a>}
        </section>
      )}
      {!handed && <section className="card mt-5"><h2>Send your work</h2>{form}</section>}
    </Frame>
  );
}
