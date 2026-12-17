import type { Metadata } from "next";
import { cache } from "react";
import type { Job } from "@/lib/hiring";
import { db } from "@/lib/supabase";
import { Go } from "../../go";
import { kinds } from "../../hiring/parts";
import { Alert, Linked } from "../../ui";
import { ApplyForm } from "./form";
import { Frame } from "./frame";

/** The role, or null when it is closed or the link is wrong. Cached: the title and the page both ask. */
const openJob = cache(async (id: string) => {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await (await db()).rpc("open_job", { p_id: id });
  if (error) throw new Error(error.message);
  return data as Pick<Job, "title" | "team" | "kind" | "note"> | null;
});

export async function generateMetadata({ params }: PageProps<"/apply/[id]">): Promise<Metadata> {
  const j = await openJob((await params).id);
  return { title: j ? `${j.title}: apply to The Skilled Brains` : "Apply: The Skilled Brains", description: "Apply to work with The Skilled Brains.", robots: { index: false, follow: false } };
}

/** Public, no sign-in: one open role and its application form. */
export default async function Apply({ params, searchParams }: PageProps<"/apply/[id]">) {
  const [{ id }, { error, sent }] = await Promise.all([params, searchParams]);
  if (sent) return (
    <Frame>
      <section className="card mt-6">
        <h1 className="text-3xl sm:text-4xl">Thank you</h1>
        <p className="mt-3">Your application has reached us. If we want to go ahead, we will write to you.</p>
        <p className="muted mt-3">You can close this page now.</p>
      </section>
    </Frame>
  );
  const j = await openJob(id);
  if (!j) return (
    <Frame>
      <section className="card mt-6">
        <h1 className="text-3xl sm:text-4xl">This role is closed</h1>
        <p className="mt-3">We are not taking applications on this link right now. If someone sent it to you, please ask them for the latest one.</p>
      </section>
    </Frame>
  );
  const link = { type: "url", inputMode: "url", pattern: "https?://.+", title: "A link that starts with https://", placeholder: "https://", maxLength: 600, "aria-describedby": "links" } as const;
  return (
    <Frame>
      <Alert error={typeof error === "string" ? error : undefined} />
      <h1 className="mt-6 text-3xl [overflow-wrap:anywhere] sm:text-5xl">{j.title}</h1>
      <p className="mt-3 flex flex-wrap gap-1.5">
        <span className="chip bg-indigo-100 text-indigo-800">{kinds[j.kind]}</span>
        {j.team && <span className="chip bg-white text-slate-700">{j.team}</span>}
      </p>
      {j.note && <section className="mt-5"><h2>What you will do</h2><p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-line"><Linked text={j.note} /></p></section>}

      <section className="card mt-6">
        <h2>Apply</h2>
        <ApplyForm failed={!!error} className="mt-4 space-y-4">
          <input type="hidden" name="job" value={id} />
          <div><label htmlFor="name">Your name</label><input id="name" name="name" autoComplete="name" maxLength={120} required /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" pattern="[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+" title="An email like name@example.com" maxLength={200} required /></div>
            <div><label htmlFor="phone">Phone or WhatsApp (optional)</label><input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} /></div>
          </div>
          <div className="space-y-4">
            <p id="links" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Add at least one of these two links. Set each one so that anyone with the link can open it, or we cannot see it.</p>
            <div><label htmlFor="cv_url">Link to your CV</label><input id="cv_url" name="cv_url" {...link} /></div>
            <div><label htmlFor="work_url">Link to your work</label><input id="work_url" name="work_url" {...link} /></div>
          </div>
          <div><label htmlFor="note">Why you? (optional)</label><textarea id="note" name="note" rows={5} maxLength={2000} /></div>
          {/* A trap for programs that fill in every field. People never see it. */}
          <div aria-hidden className="sr-only"><label htmlFor="website">Leave this empty</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
          <Go className="btn w-full">Send my application</Go>
          <p className="muted">We use your details only for hiring at The Skilled Brains. <a href="/privacy" target="_blank" className="underline">Privacy</a></p>
        </ApplyForm>
      </section>
    </Frame>
  );
}
