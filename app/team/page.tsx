import { Go } from "../go";
import { session, type Member, type Role, admin } from "@/lib/supabase";
import { addMember, approveRequest, declineRequest, removeMember, updateMember } from "../actions";
import { RoleMark } from "../guide/art";
import { Alert, Face, Head, LeaveForm, RoleChip, Shell, leaveNote, roleName } from "../ui";
import { guideFor } from "@/lib/guide";

const roles = Object.keys(roleName) as Role[];
const RoleSelect = ({ id, value }: { id: string; value?: Role }) => (
  <select id={id} name="role" defaultValue={value ?? "writer"}>{roles.map((r) => <option key={r} value={r}>{roleName[r]}</option>)}</select>
);

export default async function Team({ searchParams }: PageProps<"/team">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const { data } = await sb.from("members").select("*").order("name");
  const members = (data ?? []) as (Member & { user_id: string | null })[];
  const pm = admin(me); // project manager or co-founder
  const { data: waiting } = pm ? await sb.from("join_requests").select("user_id, name, email").order("created_at") : { data: [] };
  return (
    <Shell me={me}>
      <Head title="Team" art="team">{members.length} {members.length === 1 ? "person" : "people"}. The role is their main job; on any video you can still give anyone any task.</Head>
      <Alert error={typeof error === "string" ? error : undefined} />

      {!!waiting?.length && (
        <section className="card mt-6 border-amber-300 bg-amber-50">
          <h2>Waiting for you ({waiting.length})</h2>
          <p className="muted">These people signed in. They see nothing until you choose a role and let them in.</p>
          <ul className="mt-3 space-y-3">
            {waiting.map((w) => (
              <li key={w.user_id} className="rounded-2xl bg-white p-4">
                <form action={approveRequest} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
                  <input type="hidden" name="email" value={w.email} />
                  <input type="hidden" name="user" value={w.user_id} />
                  <div><label htmlFor={`n_${w.user_id}`}>{w.email}</label><input id={`n_${w.user_id}`} name="name" defaultValue={w.name} required /></div>
                  <div><label htmlFor={`r_${w.user_id}`}>Role</label><RoleSelect id={`r_${w.user_id}`} /></div>
                  <Go className="btn">Let them in</Go>
                </form>
                <form action={declineRequest} className="mt-2">
                  <input type="hidden" name="user" value={w.user_id} />
                  <Go className="text-sm font-bold text-red-700 underline">Not on my team</Go>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pm && (
        <details className="card mt-4"><summary className="cursor-pointer font-bold">Add a person before they sign in (optional)</summary>
        <form action={addMember} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_12rem_auto] sm:items-end">
          <div><label htmlFor="name">Name</label><input id="name" name="name" required /></div>
          <div><label htmlFor="email">Email they sign in with</label><input id="email" name="email" type="email" required /></div>
          <div><label htmlFor="role">Role</label><RoleSelect id="role" /></div>
          <Go className="btn">Add</Go>
        </form></details>
      )}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => (
          <li key={m.id} className="card p-3">
            <RoleMark role={m.role} className="h-28 rounded-2xl" />
            <div className="flex items-end gap-3 px-2">
              <Face name={m.name} className="-mt-7 h-16 w-16 border-4 border-white text-xl" />
              <div className="min-w-0 pt-2">
                <p className="truncate font-semibold">{m.name}{m.id === me.id && " (you)"}</p>
                <p className="muted truncate">{m.email}</p>
              </div>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-2 px-2">
              <RoleChip role={m.role} />
              {leaveNote(m) && <span className="chip bg-amber-100 text-amber-900">{leaveNote(m)}</span>}
              {pm && guideFor(m.role) && (
                <span className={`chip ${m.guide_done_at ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{m.guide_done_at ? "Guide done" : "Guide not done"}</span>
              )}
              <span className={`chip ${m.user_id ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                {m.user_id ? "Signed in" : "Has not signed in yet"}
              </span>
            </p>
            {(pm || m.id === me.id) && (
              <details className="mx-2 mt-3 border-t border-slate-100 py-3">
                <summary className="cursor-pointer text-sm font-semibold text-indigo-700">{pm ? "Change, or set leave" : "Set my leave"}</summary>
                <div className="mt-3"><LeaveForm m={m} back="/team" /></div>
                {pm && (
                  <form action={updateMember} className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                    <input type="hidden" name="id" value={m.id} />
                    <div><label htmlFor={`n${m.id}`}>Name</label><input id={`n${m.id}`} name="name" defaultValue={m.name} required /></div>
                    <div><label htmlFor={`r${m.id}`}>Role</label><RoleSelect id={`r${m.id}`} value={m.role} /></div>
                    <Go className="btn-plain w-full">Save</Go>
                  </form>
                )}
                {pm && m.id !== me.id && (
                  <form action={removeMember} className="mt-2">
                    <input type="hidden" name="id" value={m.id} />
                    <Go className="w-full py-2 text-sm font-semibold text-red-700">Remove from team</Go>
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
