import Link from "next/link";
import { signOut } from "./actions";
import type { Member } from "@/lib/supabase";

export function Shell({ me, children }: { me: Member; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-stone-200 py-3 text-sm font-semibold">
        <Link href="/" className="text-emerald-900">Board</Link>
        <Link href="/calendar">Calendar</Link>
        <Link href="/videos/new">New video</Link>
        <Link href="/rejections">Rejections</Link>
        {me.role === "pm" && <Link href="/team">Team</Link>}
        <form action={signOut} className="ml-auto">
          <button className="font-normal text-stone-500">{me.name} ({me.role}) · Sign out</button>
        </form>
      </nav>
      {children}
    </div>
  );
}

export function Alert({ error }: { error?: string }) {
  if (!error) return null;
  return <p role="alert" className="my-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>;
}

export function People({ members, v }: { members: Member[]; v?: Record<string, unknown> }) {
  return (
    <>
      {(["writer", "presenter", "editor", "designer"] as const).map((role) => (
        <div key={role}>
          <label htmlFor={role} className="capitalize">{role}</label>
          <select id={role} name={`${role}_id`} defaultValue={String(v?.[`${role}_id`] ?? "")}>
            <option value="">Not assigned</option>
            {members.filter((m) => m.role === role || m.role === "lead" || m.role === "pm").map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
            ))}
          </select>
        </div>
      ))}
    </>
  );
}
