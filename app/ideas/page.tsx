import { Go } from "../go";
import { session, today, admin } from "@/lib/supabase";
import { addIdea, deleteIdea, planIdea } from "../actions";
import { Art } from "../guide/art";
import { Linked, Alert, Head, Shell } from "../ui";
import { STAGES, mix, stageOf } from "@/lib/angles";

type Idea = { id: string; kind: "long" | "short"; title: string; note: string | null; angle: string | null; created_by: string | null };

export default async function Ideas({ searchParams }: PageProps<"/ideas">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const [{ data: ideas }, { data: channels }] = await Promise.all([
    sb.from("ideas").select("*").order("created_at", { ascending: false }),
    sb.from("channels").select("id, name").order("name"),
  ]);
  const list = (ideas ?? []) as Idea[];
  const canPlan = admin(me) || me.role === "writer";
  // shortcut: counts the idea bank only, a planned idea leaves it and drops its angle; carry the angle onto videos when the mix must cover what was published.
  const shares = mix(list.map((i) => i.angle));
  return (
    <Shell me={me}>
      <Head title="Idea bank" art="part-1">Anyone can drop an idea here. {canPlan ? "Pick a date and it becomes a video on the calendar." : "The project manager or a writer turns it into a video."}</Head>
      <Alert error={typeof error === "string" ? error : undefined} />

      <form action={addIdea} className="card mt-6 grid gap-3 sm:grid-cols-[1fr_10rem] sm:items-end">
        {channels?.length === 1
          ? <input type="hidden" name="channel" value={channels[0].id} />
          : <div className="sm:col-span-2"><label htmlFor="channel">Channel</label><select id="channel" name="channel">{channels?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>}
        <div><label htmlFor="title">New idea</label><input id="title" name="title" required placeholder="Working title" /></div>
        <div><label htmlFor="kind">Type</label><select id="kind" name="kind"><option value="long">Long video</option><option value="short">Short</option></select></div>
        <div className="sm:col-span-2"><label htmlFor="angle">Angle (optional)</label><select id="angle" name="angle" defaultValue=""><option value="">No angle yet</option>{STAGES.map((s) => <optgroup key={s.key} label={`${s.key}: ${s.name}`}>{s.angles.map((a) => <option key={a}>{a}</option>)}</optgroup>)}</select></div>
        <div className="sm:col-span-2"><label htmlFor="note">Note (optional)</label><input id="note" name="note" placeholder="Reference link, why now" /></div>
        <Go className="btn sm:col-span-2 sm:justify-self-start">Add idea</Go>
      </form>

      {shares.some((s) => s.n > 0) && (
        <p className="mt-4 flex flex-wrap gap-2 text-sm">
          {shares.map((s) => <span key={s.key} className="chip bg-slate-100 text-slate-700" title={s.name}>{s.key} {s.got}% of ideas, aim {s.share}%</span>)}
        </p>
      )}

      {!list.length && <div className="card mt-4 grid grid-cols-[8rem_1fr] items-center gap-4 p-3 text-sm text-slate-600 sm:grid-cols-[14rem_1fr]"><Art name="videos-that-worked" className="rounded-2xl" /><p>No ideas yet. Add the first one above.</p></div>}
      <ul className="mt-4 space-y-3">
        {list.map((i) => (
          <li key={i.id} className="card">
            <p className="font-bold [overflow-wrap:anywhere]"><Linked text={i.title} /> <span className="chip ml-1 bg-slate-100 text-slate-700">{i.kind === "long" ? "Long video" : "Short"}</span>{stageOf(i.angle) && <span className="chip ml-1 bg-amber-100 text-amber-900">{stageOf(i.angle)!.key}: {i.angle}</span>}</p>
            {i.note && <p className="muted mt-1 break-words"><Linked text={i.note} /></p>}
            <div className="mt-3 flex flex-wrap items-end gap-3">
              {canPlan && (
                <form action={planIdea} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={i.id} />
                  <div><label htmlFor={`d-${i.id}`}>Publish date</label><input id={`d-${i.id}`} name="date" type="date" min={today()} required /></div>
                  <Go className="btn-plain">Plan it</Go>
                </form>
              )}
              {(canPlan || i.created_by === me.id) && (
                <form action={deleteIdea}><input type="hidden" name="id" value={i.id} /><Go className="py-3 text-sm font-semibold text-slate-500 underline">Remove</Go></form>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
