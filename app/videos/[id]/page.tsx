import { Go } from "../../go";
import { headers } from "next/headers";
import { guideFor } from "@/lib/guide";
import Link from "next/link";
import { notFound } from "next/navigation";
import { holderName, holds, session, stepDue, today, when, type Member, type Stage, type Video, admin } from "@/lib/supabase";
import { advance, deleteVideo, reject, savePlan, saveWork, setUrgent } from "../../actions";
import { Linked, Alert, People, Shell, StageArt, Tell, classes, roleName, shortDate } from "../../ui";

const links = [["script_url", "Script"], ["footage_url", "Raw footage"], ["review_url", "Edit for review"], ["live_url", "YouTube link (unlisted or scheduled until approved)"], ["thumbnail_url", "Thumbnail"]] as const;
const fieldName: Record<string, string> = {
  script_url: "the script link", footage_url: "the raw footage link", review_url: "the review link", live_url: "the YouTube link of the uploaded video (keep it unlisted or scheduled until approved)",
  edit_minutes: "your edit minutes", planned_publish: "the publish date",
};

export default async function VideoPage({ params, searchParams }: PageProps<"/videos/[id]">) {
  const { id } = await params;
  const host = (await headers()).get("host");
  const { error } = await searchParams;
  const { sb, me } = await session();
  const { data } = await sb.from("videos").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const v = data as Video;
  const [st, mb, ev, rj] = await Promise.all([
    sb.from("stages").select("*").eq("channel_id", v.channel_id).eq("kind", v.kind).order("pos"),
    sb.from("members").select("*").order("name"),
    sb.from("events").select("*").eq("video_id", id).order("id"),
    sb.from("rejections").select("*").eq("video_id", id).order("id", { ascending: false }),
  ]);
  const stages = (st.data ?? []) as Stage[];
  const members = (mb.data ?? []) as Member[];
  const name = (mid: string | null) => members.find((m) => m.id === mid)?.name ?? "nobody (process fault)";
  const stageName = (sid: string | null) => stages.find((s) => s.id === sid)?.name ?? "";
  const s = stages.find((x) => x.id === v.stage_id)!;
  const next = stages.find((x) => x.pos === s.pos + 1);
  const earlier = stages.filter((x) => x.pos < s.pos);
  const lastMaker = [...earlier].reverse().find((x) => !x.is_check);
  const pm = admin(me); // project manager or co-founder
  const canAct = pm || holds(me, v, s);
  const missing = s.requires && !v[s.requires as keyof Video] ? fieldName[s.requires] : null;
  const linkField = links.map(([k]) => k).find((k) => k === s.requires);
  const due = next ? stepDue(v, s) : null;
  const late = !!due && due < today();
  // The thumbnail link is the one field the designer may fill, at any step.
  // Matches update_video() in the database: a field the person may not change stays locked, so it is not sent and the save goes through.
  const canEdit = (k: string) => (k === "thumbnail_url" ? pm || v.designer_id === me.id : canAct);
  const openFixes = (rj.data ?? []).filter((r) => !r.fixed_at);

  return (
    <Shell me={me}>
      <Link href="/board" className="text-sm font-semibold text-indigo-700">← Board</Link>
      <h1 className="mt-2">{v.title}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="chip bg-slate-100 font-mono text-slate-600">{v.code}</span>
        {v.urgent && <span className="chip bg-red-600 text-white">Urgent</span>}
        <span className="chip bg-slate-100 text-slate-700">{v.kind === "long" ? "Long video" : "Short"}</span>
        {v.heavy && <span className="chip bg-violet-100 text-violet-800">Heavy edit</span>}
        {v.source_url && <a href={v.source_url} target="_blank" rel="noreferrer" className="chip bg-sky-100 text-sky-900 underline">Repurpose: open the long video</a>}
        {v.planned_publish && <span className="chip bg-slate-100 text-slate-700">Publish {shortDate(v.planned_publish)}</span>}
        {v.date_moves > 0 && <span className="chip bg-amber-100 text-amber-900">Date moved {v.date_moves}×</span>}
        {late && <span className="chip bg-red-100 text-red-800">Late</span>}
      </p>

      {next && pm && (
        <form action={setUrgent} className="mt-3">
          <input type="hidden" name="id" value={v.id} />
          <input type="hidden" name="on" value={v.urgent ? "off" : "on"} />
          <Go className="btn-plain min-h-10 px-4 py-2 text-sm">{v.urgent ? "Remove urgent" : "Mark urgent"}</Go>
        </form>
      )}

      <ol aria-label="Progress" className="mt-5 flex gap-1">
        {stages.map((x) => (
          <li key={x.id} title={x.name} aria-current={x.id === s.id ? "step" : undefined}
            className={`h-2 flex-1 rounded-full ${x.pos < s.pos || !next ? "bg-emerald-500" : x.id === s.id ? "bg-indigo-600" : "bg-slate-200"}`} />
        ))}
      </ol>
      <p className="mt-2 text-sm">
        Step {s.pos} of {stages.length}: <strong>{s.name}</strong>
        {next && <> · with <strong>{holderName(v, s, members)}</strong></>}
        <span className="text-slate-500"> since {when(v.stage_entered_at)}</span>
        {due && <span className={late ? "font-bold text-red-700" : "text-slate-500"}> · due {shortDate(due)}</span>}
        {next && <span className="text-slate-500"> · next: {next.name}</span>}
      </p>
      <Alert error={typeof error === "string" ? error : undefined} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {openFixes.map((r) => (
            <section key={r.id} className="card border-orange-300 bg-orange-50">
              <h2 className="text-orange-900">Sent back: fix this by {shortDate(r.deadline)}</h2>
              <p className="mt-2 font-semibold"><Linked text={r.issue} /> {r.ref && <span className="font-normal text-slate-600">(<Linked text={r.ref} />)</span>}</p>
              {r.expected_fix !== r.issue && <p className="mt-1 text-sm">What is expected: <Linked text={r.expected_fix} /></p>}
            </section>
          ))}

          {next && canAct && (
            <form action={advance} className="card">
              <input type="hidden" name="id" value={v.id} />
              <input type="hidden" name="count" value={s.checklist.length} />
              <div className="mb-4 w-48"><StageArt s={s} className="aspect-3/2 rounded-2xl" /></div>
              <h2>{s.is_check ? "Check it" : `Your step: ${s.name}`}</h2>
              {(s.sop_url || guideFor(s.owner_role)) && <a className="mt-1 inline-block text-sm font-semibold text-indigo-700 underline" href={s.sop_url ?? `/guide?role=${guideFor(s.owner_role)}`} target="_blank" rel="noreferrer">How to do this step</a>}
              {linkField && (
                <div className="mt-3">
                  <label htmlFor={`do_${linkField}`}>Paste {fieldName[linkField]}</label>
                  <input id={`do_${linkField}`} name={linkField} type="url" placeholder="https://" defaultValue={v[linkField] ?? ""} required />
                </div>
              )}
              {!!s.checklist.length && (
                <ul className="mt-3 space-y-1">
                  {s.checklist.map((line, i) => (
                    <li key={i}>
                      <label className="mb-0 flex cursor-pointer items-center gap-3 rounded-lg p-2 text-base font-normal text-slate-900 hover:bg-slate-50">
                        <input type="checkbox" name={`c${i}`} required /> <span>{line}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {missing && !linkField && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">First add {missing} under “Links and time”.</p>}
              <Go className="btn mt-4 w-full sm:w-auto">{s.is_check ? "Approve" : "Done"}, pass to {next.name} →</Go>
            </form>
          )}
          {next && !canAct && (
            <p className="card text-sm text-slate-600">This step is with {holderName(v, s, members)}. Only they or the project manager can move it on.</p>
          )}
          {!next && (
            <p className="card border-emerald-300 bg-emerald-50 font-semibold text-emerald-900">
              This video is published. {v.live_url && <a className="underline" href={v.live_url} target="_blank" rel="noreferrer">Watch it</a>}
            </p>
          )}
          {next && pm && !holds(me, v, s) && members.some((m) => holds(m, v, s)) && (
            <a className="btn-plain w-full sm:w-auto" target="_blank" rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`${holderName(v, s, members)}, "${v.title}" is waiting for you at step ${s.name}. Open it: https://${host}/videos/${v.id}`)}`}>
              Remind on WhatsApp
            </a>
          )}

          {s.is_check && canAct && (
            <details className="card border-red-200">
              <summary className="cursor-pointer font-bold text-red-700">Something is wrong? Send it back</summary>
              <form action={reject} className="mt-4 space-y-3">
                <input type="hidden" name="id" value={v.id} />
                <div><label htmlFor="issue">What is wrong?</label><textarea id="issue" name="issue" rows={3} required /></div>
                <p className="muted">It goes back to {lastMaker?.name}, to be fixed today.</p>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-slate-600">More options</summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div><label htmlFor="ref">Where? (time or line)</label><input id="ref" name="ref" placeholder="04:12 or line 18" /></div>
                    <div><label htmlFor="deadline">Fix by</label><input id="deadline" name="deadline" type="date" min={today()} defaultValue={today()} required /></div>
                    <div className="sm:col-span-2"><label htmlFor="fix">What should the fix be?</label><textarea id="fix" name="fix" rows={2} /></div>
                    <div>
                      <label htmlFor="origin">Step where the mistake was made</label>
                      <select id="origin" name="origin" defaultValue={lastMaker?.id}>
                        {earlier.map((x) => <option key={x.id} value={x.id}>{x.name} ({roleName[x.owner_role]})</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="return">Send the video back to</label>
                      <select id="return" name="return" defaultValue={lastMaker?.id}>{earlier.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="class">Why did it happen?</label>
                      <select id="class" name="class">{classes.map(([val, label]) => <option key={val} value={val}>{label}</option>)}</select>
                    </div>
                  </div>
                </details>
                <Go className="btn-warn w-full sm:w-auto">Send back</Go>
              </form>
            </details>
          )}

          {!!rj.data?.length && (
            <section>
              <h2>Sent-back record</h2>
              <ul className="mt-2 space-y-2">
                {rj.data.map((r) => (
                  <li key={r.id} className="card text-sm">
                    <p className="font-semibold"><Linked text={r.issue} /> {r.ref && <span className="font-normal text-slate-600">(<Linked text={r.ref} />)</span>}</p>
                    {r.expected_fix !== r.issue && <p className="mt-1 text-slate-700">Fix: <Linked text={r.expected_fix} /></p>}
                    <p className="mt-1 text-slate-500">
                      {classes.find(([c]) => c === r.class)?.[1]} · made at {stageName(r.origin_stage)} by {name(r.person_id)} · found at {stageName(r.found_stage)} ·{" "}
                      {r.fixed_at ? `fixed ${when(r.fixed_at)}` : `fix by ${shortDate(r.deadline)}`}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <form action={saveWork} className="card space-y-3">
            <input type="hidden" name="id" value={v.id} />
            <h2>Links and time</h2>
            {links.map(([k, label]) => (
              <div key={k}>
                <label htmlFor={k}>
                  {label} {v[k] && <a className="font-semibold text-indigo-700 underline" href={v[k]!} target="_blank" rel="noreferrer">open</a>}
                </label>
                <input id={k} name={k} type="url" placeholder="Paste the link" defaultValue={v[k] ?? ""} disabled={!canEdit(k)} />
              </div>
            ))}
            <div>
              <label htmlFor="edit_minutes">Minutes you spent editing (optional)</label>
              <input id="edit_minutes" name="edit_minutes" type="number" min={1} defaultValue={v.edit_minutes ?? ""} disabled={!canAct} />
            </div>
            {(canAct || canEdit("thumbnail_url")) && <Go className="btn-plain w-full">Save</Go>}
          </form>

          {pm && (
            <details className="card">
              <summary className="cursor-pointer font-bold">Change title, people or date</summary>
              <form action={savePlan} className="mt-3 space-y-3">
                <input type="hidden" name="id" value={v.id} />
                <div><label htmlFor="title">Title</label><input id="title" name="title" defaultValue={v.title} required /></div>
                <div><label htmlFor="planned">Planned publish date</label><input id="planned" name="planned" type="date" defaultValue={v.planned_publish ?? ""} /></div>
                <label className="flex items-center gap-2"><input type="checkbox" name="heavy" defaultChecked={v.heavy} /> Heavy edit</label>
                <People members={members} v={v} />
                <div >
          <label htmlFor="source">Cut from a long video (repurpose)</label>
          <input id="source" name="source" type="url" placeholder="https://" aria-describedby="source-does" defaultValue={v.source_url ?? ""} />
          <p id="source-does" className="mt-1 text-xs text-slate-500">Only for a Short cut from one of our long videos: paste that video&apos;s link. Leave empty otherwise.</p>
        </div>
                <Tell who="whoever holds it" />
                <Go className="btn-plain w-full">Save</Go>
              </form>
              <form action={deleteVideo} className="mt-4 border-t border-slate-100 pt-3">
                <input type="hidden" name="id" value={v.id} />
                <label className="flex items-start gap-2 font-normal">
                  <input type="checkbox" required className="mt-0.5" /> Delete this video and its whole history. This cannot be undone.
                </label>
                <Go className="mt-2 w-full py-2 text-sm font-semibold text-red-700">Delete video</Go>
              </form>
            </details>
          )}

          <section className="card">
            <h2>History</h2>
            <ol className="mt-2 space-y-2 text-sm text-slate-700">
              {(ev.data ?? []).map((e) => (
                <li key={e.id}>
                  <span className="block text-xs text-slate-500">{when(e.at)} · {name(e.actor_id)}</span>
                  {e.kind === "create" ? "Added the video" : e.kind === "date_move" ? <>Moved the date: <Linked text={e.note ?? ""} /></>
                    : `${e.kind === "reject" ? "Sent back" : "Moved"} ${stageName(e.from_stage)} → ${stageName(e.to_stage)}`}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </Shell>
  );
}
