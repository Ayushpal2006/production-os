import { session, type Member } from "@/lib/supabase";
import { createVideo } from "../../actions";
import { Alert, People, Shell } from "../../ui";

export default async function NewVideo({ searchParams }: PageProps<"/videos/new">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const [ch, mb] = await Promise.all([sb.from("channels").select("id, name"), sb.from("members").select("*").order("name")]);
  return (
    <Shell me={me}>
      <h1 className="mt-6 text-xl font-bold">New video</h1>
      <Alert error={typeof error === "string" ? error : undefined} />
      <form action={createVideo} className="card mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label htmlFor="title">Working title</label><input id="title" name="title" required /></div>
        <div>
          <label htmlFor="channel">Channel</label>
          <select id="channel" name="channel">{(ch.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </div>
        <div>
          <label htmlFor="kind">Type</label>
          <select id="kind" name="kind"><option value="long">Long video</option><option value="short">Short</option></select>
        </div>
        <div><label htmlFor="planned">Planned publish date</label><input id="planned" name="planned" type="date" /></div>
        <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" name="heavy" /> Heavy edit (flagship)</label>
        <People members={(mb.data ?? []) as Member[]} />
        <button className="btn sm:col-span-2">Add video</button>
      </form>
    </Shell>
  );
}
