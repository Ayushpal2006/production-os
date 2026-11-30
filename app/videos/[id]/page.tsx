import { notFound } from "next/navigation";
import { holderName, holds, session, today, when, type Member, type Stage, type Video } from "@/lib/supabase";
import { advance, reject, savePlan, saveWork } from "../../actions";
import { Alert, People, Shell } from "../../ui";

const classes = [
  ["execution", "Execution: the maker got it wrong"],
  ["unclear_instruction", "Unclear instruction"],
  ["missing_information", "Missing information"],
  ["coordination", "Coordination or scheduling"],
  ["broken_sop", "Broken SOP (process fault, nobody's error)"],
  ["technical_failure", "Technical failure (nobody's error)"],
];

export default async function VideoPage({ params, searchParams }: PageProps<"/videos/[id]">) {
  const { id } = await params;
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
  const canAct = me.role === "pm" || holds(me, v, s);

  return (
    <Shell me={me}>
      <p className="mt-6 font-mono text-xs text-stone-500">{v.code} · {v.kind}{v.heavy ? " · heavy edit" : ""}</p>
      <h1 className="text-xl font-bold">{v.title}</h1>
      <p className="mt-1 text-sm text-stone-700">
        Stage {s.pos} of {stages.length}: <strong>{s.name}</strong> · with <strong>{holderName(v, s, members)}</strong> since {when(v.stage_entered_at)}
        {v.planned_publish && <> · publish {v.planned_publish}{v.date_moves > 0 && ` (moved ${v.date_moves}×)`}</>}
        {v.planned_publish && next && v.planned_publish < today() && <strong className="text-red-700"> · Overdue</strong>}
      </p>
      <Alert error={typeof error === "string" ? error : undefined} />

      <form action={saveWork} className="card mt-6 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={v.id} />
        {([["script_url", "Script link"], ["footage_url", "Raw footage link"], ["review_url", "Edit review link"]] as const).map(([k, label]) => (
          <div key={k}>
            <label htmlFor={k}>
              {label} {v[k] && <a className="font-normal underline" href={v[k]!} target="_blank" rel="noreferrer">open</a>}
            </label>
            <input id={k} name={k} type="url" defaultValue={v[k] ?? ""} disabled={!canAct} />
          </div>
        ))}
        <div>
          <label htmlFor="edit_minutes">Human edit minutes</label>
          <input id="edit_minutes" name="edit_minutes" type="number" min={1} defaultValue={v.edit_minutes ?? ""} disabled={!canAct} />
        </div>
        {canAct && <button className="btn-plain sm:col-span-2">Save links</button>}
      </form>

      {next && canAct && (
        <form action={advance} className="card mt-6">
          <input type="hidden" name="id" value={v.id} />
          <input type="hidden" name="count" value={s.checklist.length} />
          <h2 className="font-bold">{s.is_check ? "Pass" : "Hand over"}: tick every line that is true</h2>
          <ul className="mt-3 space-y-2">
            {s.checklist.map((line, i) => (
              <li key={i}>
                <label className="flex items-start gap-3 text-base font-normal"><input type="checkbox" name={`c${i}`} required /> {line}</label>
              </li>
            ))}
          </ul>
          <button className="btn mt-4">{s.is_check ? "Pass to" : "Hand over to"} {next.name}</button>
        </form>
      )}
      {next && !canAct && <p className="card mt-6 text-sm text-stone-600">Only {holderName(v, s, members)} or the PM can move this video on.</p>}

      {s.is_check && canAct && (
        <form action={reject} className="card mt-6 grid gap-3 border-red-200 sm:grid-cols-2">
          <input type="hidden" name="id" value={v.id} />
          <h2 className="font-bold sm:col-span-2">Send back</h2>
          <div>
            <label htmlFor="origin">Where was the mistake made?</label>
            <select id="origin" name="origin" defaultValue={lastMaker?.id}>{earlier.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.owner_role})</option>)}</select>
          </div>
          <div>
            <label htmlFor="return">Send the video back to</label>
            <select id="return" name="return" defaultValue={lastMaker?.id}>{earlier.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="class">Kind of problem</label>
            <select id="class" name="class">{classes.map(([val, label]) => <option key={val} value={val}>{label}</option>)}</select>
          </div>
          <div className="sm:col-span-2"><label htmlFor="issue">Exact issue</label><textarea id="issue" name="issue" rows={2} required /></div>
          <div><label htmlFor="ref">Timestamp or line</label><input id="ref" name="ref" placeholder="04:12 or line 18" /></div>
          <div><label htmlFor="deadline">Fix by</label><input id="deadline" name="deadline" type="date" min={today()} defaultValue={today()} required /></div>
          <div className="sm:col-span-2"><label htmlFor="fix">Expected fix</label><textarea id="fix" name="fix" rows={2} required /></div>
          <button className="btn-warn sm:col-span-2">Send back</button>
        </form>
      )}

      {me.role === "pm" && (
        <details className="card mt-6">
          <summary className="cursor-pointer font-bold">Plan: title, people, date</summary>
          <form action={savePlan} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={v.id} />
            <div className="sm:col-span-2"><label htmlFor="title">Title</label><input id="title" name="title" defaultValue={v.title} required /></div>
            <div><label htmlFor="planned">Planned publish date</label><input id="planned" name="planned" type="date" defaultValue={v.planned_publish ?? ""} /></div>
            <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="heavy" defaultChecked={v.heavy} /> Heavy edit</label>
            <People members={members} v={v} />
            <button className="btn-plain sm:col-span-2">Save plan</button>
          </form>
        </details>
      )}

      {!!rj.data?.length && (
        <section className="mt-8">
          <h2 className="font-bold">Rejections on this video</h2>
          <ul className="mt-2 space-y-2">
            {rj.data.map((r) => (
              <li key={r.id} className="card text-sm">
                <p className="font-semibold">{r.issue} {r.ref && <span className="font-normal text-stone-600">({r.ref})</span>}</p>
                <p className="mt-1 text-stone-700">Fix: {r.expected_fix}</p>
                <p className="mt-1 text-stone-600">
                  {r.class.replace("_", " ")} · made at {stageName(r.origin_stage)} by {name(r.person_id)} · found at {stageName(r.found_stage)} ·{" "}
                  {r.fixed_at ? `fixed ${when(r.fixed_at)}` : `fix by ${r.deadline}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-bold">History</h2>
        <ol className="mt-2 space-y-1 text-sm text-stone-700">
          {(ev.data ?? []).map((e) => (
            <li key={e.id}>
              {when(e.at)} · {name(e.actor_id)} ·{" "}
              {e.kind === "create" ? "added the video" : e.kind === "date_move" ? `moved the date: ${e.note}`
                : `${e.kind === "reject" ? "sent back" : "moved"} ${stageName(e.from_stage)} → ${stageName(e.to_stage)}`}
            </li>
          ))}
        </ol>
      </section>
    </Shell>
  );
}
