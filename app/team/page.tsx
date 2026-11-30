import { session, type Member } from "@/lib/supabase";
import { addMember } from "../actions";
import { Alert, Shell } from "../ui";

const roles = ["writer", "editor", "presenter", "designer", "lead", "pm"];

export default async function Team({ searchParams }: PageProps<"/team">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const { data } = await sb.from("members").select("*").order("name");
  const members = (data ?? []) as (Member & { user_id: string | null })[];
  return (
    <Shell me={me}>
      <h1 className="mt-6 text-xl font-bold">Team</h1>
      <Alert error={typeof error === "string" ? error : undefined} />
      <ul className="card mt-4 divide-y divide-stone-100">
        {members.map((m) => (
          <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span className="font-semibold">{m.name}</span>
            <span className="text-stone-600">{m.role} · {m.email} · {m.user_id ? "joined" : "not signed in yet"}</span>
          </li>
        ))}
      </ul>
      {me.role === "pm" && (
        <form action={addMember} className="card mt-6 grid gap-3 sm:grid-cols-4 sm:items-end">
          <div><label htmlFor="name">Name</label><input id="name" name="name" required /></div>
          <div><label htmlFor="email">Google email</label><input id="email" name="email" type="email" required /></div>
          <div>
            <label htmlFor="role">Role</label>
            <select id="role" name="role">{roles.map((r) => <option key={r}>{r}</option>)}</select>
          </div>
          <button className="btn">Add person</button>
        </form>
      )}
    </Shell>
  );
}
