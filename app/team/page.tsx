import { session, type Member, type Role } from "@/lib/supabase";
import { addMember, removeMember, updateMember } from "../actions";
import { Alert, RoleChip, Shell, roleName } from "../ui";

const roles = Object.keys(roleName) as Role[];
const RoleSelect = ({ id, value }: { id: string; value?: Role }) => (
  <select id={id} name="role" defaultValue={value ?? "writer"}>{roles.map((r) => <option key={r} value={r}>{roleName[r]}</option>)}</select>
);

export default async function Team({ searchParams }: PageProps<"/team">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const { data } = await sb.from("members").select("*").order("name");
  const members = (data ?? []) as (Member & { user_id: string | null })[];
  const pm = me.role === "pm";
  return (
    <Shell me={me}>
      <h1>Team</h1>
      <p className="muted mt-1">{members.length} {members.length === 1 ? "person" : "people"}. Each person signs in with the email shown here. The role is their main job; on any video you can still give anyone any task.</p>
      <Alert error={typeof error === "string" ? error : undefined} />

      {pm && (
        <form action={addMember} className="card mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_12rem_auto] sm:items-end">
          <h2 className="sm:col-span-4">Add a person</h2>
          <div><label htmlFor="name">Name</label><input id="name" name="name" required /></div>
          <div><label htmlFor="email">Email they sign in with</label><input id="email" name="email" type="email" required /></div>
          <div><label htmlFor="role">Role</label><RoleSelect id="role" /></div>
          <button className="btn">Add</button>
        </form>
      )}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => (
          <li key={m.id} className="card">
            <div className="flex items-center gap-3">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-indigo-100 font-bold text-indigo-800">
                {m.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{m.name}{m.id === me.id && " (you)"}</p>
                <p className="muted truncate">{m.email}</p>
              </div>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-2">
              <RoleChip role={m.role} />
              <span className={`chip ${m.user_id ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                {m.user_id ? "Signed in" : "Has not signed in yet"}
              </span>
            </p>
            {pm && (
              <details className="mt-3 border-t border-slate-100 pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-indigo-700">Change</summary>
                <form action={updateMember} className="mt-3 space-y-3">
                  <input type="hidden" name="id" value={m.id} />
                  <div><label htmlFor={`n${m.id}`}>Name</label><input id={`n${m.id}`} name="name" defaultValue={m.name} required /></div>
                  <div><label htmlFor={`r${m.id}`}>Role</label><RoleSelect id={`r${m.id}`} value={m.role} /></div>
                  <button className="btn-plain w-full">Save</button>
                </form>
                {m.id !== me.id && (
                  <form action={removeMember} className="mt-2">
                    <input type="hidden" name="id" value={m.id} />
                    <button className="w-full py-2 text-sm font-semibold text-red-700">Remove from team</button>
                  </form>
                )}
              </details>
            )}
          </li>
        ))}
      </ul>
    </Shell>
  );
}
