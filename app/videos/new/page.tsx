import { Go } from "../../go";
import { session, type Member, admin } from "@/lib/supabase";
import { createVideo } from "../../actions";
import { Alert, Head, People, Shell, Tell } from "../../ui";

export default async function NewVideo({ searchParams }: PageProps<"/videos/new">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const [ch, mb] = await Promise.all([sb.from("channels").select("id, name"), sb.from("members").select("*").order("name")]);
  return (
    <Shell me={me}>
      <Head title="New video" art="read-then-record">Only the title is needed. People and the date can be added later.</Head>
      <Alert error={typeof error === "string" ? error : undefined} />
      <form action={createVideo} className="card mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label htmlFor="title">Working title</label><input id="title" name="title" required /></div>
        {/* One channel: nothing to choose, so the field is not shown. */}
        {(ch.data ?? []).length === 1
          ? <input type="hidden" name="channel" value={ch.data![0].id} />
          : (
            <div>
              <label htmlFor="channel">Channel</label>
              <select id="channel" name="channel">{(ch.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </div>
          )}
        <div>
          <label htmlFor="kind">Type</label>
          <select id="kind" name="kind"><option value="long">Long video</option><option value="short">Short</option></select>
        </div>
        <div><label htmlFor="planned">Planned publish date</label><input id="planned" name="planned" type="date" /></div>
        <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="heavy" /> Big video that needs extra edit time</label>
        {admin(me) && <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="urgent" /> Urgent: goes first for everyone</label>}
        <People members={(mb.data ?? []) as Member[]} />
        <div className="sm:col-span-2">
          <label htmlFor="source">Cut from a long video (repurpose)</label>
          <input id="source" name="source" type="url" placeholder="https://" aria-describedby="source-does" />
          <p id="source-does" className="mt-1 text-xs text-slate-500">Only for a Short cut from one of our long videos: paste that video&apos;s link. Leave empty otherwise.</p>
        </div>
        {admin(me) && <div className="sm:col-span-2"><Tell who="whoever gets the first step" /></div>}
        <Go className="btn sm:col-span-2">Add video</Go>
      </form>
    </Shell>
  );
}
