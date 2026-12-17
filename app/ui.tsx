import Link from "next/link";
import { markRead, setLeave, signOut } from "./actions";
import { Fast } from "./fast";
import { Go } from "./go";
import { Art } from "./guide/art";
import { Nav } from "./nav";
import { linkParts } from "@/lib/links";
import { admin, db, onLeave, today, type Member, type Role, type Stage, type Video } from "@/lib/supabase";

export { Alert } from "./toast";

export const roleName: Record<Role, string> = {
  pm: "Project manager", writer: "Writer", presenter: "Presenter", editor: "Editor", senior_editor: "Senior editor", designer: "Designer", lead: "Founder or co-founder", hr: "HR",
};
const roleColour: Record<Role, string> = {
  pm: "bg-indigo-100 text-indigo-800", writer: "bg-amber-100 text-amber-900", presenter: "bg-pink-100 text-pink-800",
  editor: "bg-sky-100 text-sky-800", senior_editor: "bg-cyan-100 text-cyan-900", designer: "bg-violet-100 text-violet-800", lead: "bg-slate-200 text-slate-800", hr: "bg-rose-100 text-rose-800",
};

export function RoleChip({ role }: { role: Role }) {
  return <span className={`chip ${roleColour[role]}`}>{roleName[role]}</span>;
}

/** The bell in the top bar: unread notices in a sheet, so they are one tap away on every page. */
async function Bell() {
  const { data } = await (await db()).from("notifications").select("id, body, video_id").is("read_at", null).order("id", { ascending: false }).limit(10);
  const n = data ?? [];
  return (
    <>
      <button type="button" popoverTarget="bell" aria-label={`Notifications, ${n.length} new`} className="relative grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-slate-600 hover:bg-slate-100">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>
        {!!n.length && <span className="absolute top-0.5 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{n.length > 9 ? "9+" : n.length}</span>}
      </button>
      <div id="bell" popover="auto" className="m-auto w-[min(92vw,26rem)] rounded-3xl border border-slate-200 bg-white p-6 text-left text-sm text-slate-900 shadow-2xl backdrop:bg-black/40">
        <h2>Notifications</h2>
        {n.length ? (
          <>
            <ul className="mt-3 space-y-2">
              {n.map((x) => <li key={x.id} className="rounded-2xl bg-slate-50 px-3 py-2.5">{x.video_id ? <Link className="font-semibold underline" href={`/videos/${x.video_id}`}>{x.body}</Link> : <Linked text={x.body} />}</li>)}
            </ul>
            <form action={markRead} className="mt-4"><Go className="btn-plain w-full">Mark all read</Go></form>
          </>
        ) : <p className="muted mt-2">Nothing new.</p>}
      </div>
    </>
  );
}

/** `wide`: the page uses the whole window, for a screen made of pictures. */
export function Shell({ me, wide, children }: { me: Member; wide?: boolean; children: React.ReactNode }) {
  return (
    <>
      <header className="glass sticky top-0 z-10 border-b border-slate-200">
        <div className={`mx-auto flex items-center gap-2 px-4 py-3 sm:gap-4 ${wide ? "lg:px-8" : "max-w-6xl"}`}>
          <Link href="/" className="flex shrink-0 items-center gap-2.5 font-display text-lg font-semibold"><img src="/icon.png" alt="" width={36} height={36} className="logo rounded-xl" /><span className="hidden md:inline">TSB Studio</span></Link>
          <nav aria-label="Main"><Nav /></nav>
          {/* Matches create_video() in the database: only the project manager, co-founders and writers start a video. */}
          {admin(me) || me.role === "writer" ? <Link href="/videos/new" data-tour="new" className="btn ml-auto min-h-10 px-4 py-2 text-sm whitespace-nowrap">+ New video</Link> : <span className="ml-auto" />}
          <Bell />
          <Link href="/settings" data-tour="settings" aria-label="Settings" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl text-slate-600 hover:bg-slate-100">⚙</Link>
          <form action={signOut}>
            <button className="text-right text-xs whitespace-nowrap text-slate-500 hover:text-slate-900">
              <span className="block max-w-20 truncate font-semibold text-slate-800 sm:max-w-none">{me.name}</span>Sign out
            </button>
          </form>
        </div>
      </header>
      <main className={`mx-auto px-4 pt-6 pb-28 ${wide ? "lg:px-8" : "max-w-6xl"}`}>{children}</main>
      {/* Outside the header: a blurred bar would otherwise trap this fixed bar inside itself. */}
      <Nav bar />
    </>
  );
}

/** The top of a page: its name, one short line, and a drawing that says the same. */
export function Head({ title, art, role, children }: { title: React.ReactNode; art: string; role?: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col-reverse overflow-hidden p-0 sm:grid sm:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="p-5 sm:self-center sm:p-7"><h1>{title}</h1>{children && <div className="muted mt-2 max-w-xl">{children}</div>}</div>
      <Art name={art} role={role} className="h-40 sm:h-full" />
    </div>
  );
}

/** The drawing of a step on the board: the person whose turn it is. */
export function StageArt({ s, className }: { s: Pick<Stage, "name" | "pos" | "is_check" | "owner_role">; className?: string }) {
  return s.name === "Published" ? <Art name="export" className={className} /> : s.is_check ? <Art name={s.pos > 3 ? "before-you-start" : "facts"} className={className} /> : <Art name="your-job" role={s.owner_role} className={className} />;
}

/** Typed text with its links made clickable. */
export const Linked = ({ text }: { text: string }) => <>{linkParts(text).map((p, i) => (p.url ? <a key={i} href={p.url} title={p.url} target="_blank" rel="noreferrer" className="font-bold text-indigo-700 underline">{p.text}&nbsp;↗</a> : p.text))}</>;

/** A round picture with the first letters of a name. The same name always has the same colour. */
export function Face({ name, className = "h-10 w-10 text-sm" }: { name: string; className?: string }) {
  const looks = ["bg-[#ffd24a]", "bg-[#8fd0f5]", "bg-[#b9a5f0]", "bg-[#ff9d7d]", "bg-[#5fe0a3]", "bg-[#f7a8c4]"];
  const letters = name.trim().split(/\s+/).filter((_, i, all) => !i || i === all.length - 1).map((w) => [...w][0]?.toUpperCase() ?? "").join("");
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold text-slate-900 ${looks[[...name].reduce((n, c) => n + c.codePointAt(0)!, 0) % looks.length]} ${className}`}>{letters}</span>;
}

/** Super admins choose how people hear about what they just added: a phone notification, an email, both or neither. Read by how() in actions.ts. */
export function Tell({ who = "them", phone = true }: { who?: string; phone?: boolean }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <legend className="mb-1 text-sm font-bold text-slate-700">Tell {who} now</legend>
      <input type="hidden" name="tell" value="1" />
      <label className="mb-0 flex items-center gap-2 font-medium"><input type="checkbox" name="tell_phone" defaultChecked={phone} /> Phone notification</label>
      <label className="mb-0 flex items-center gap-2 font-medium"><input type="checkbox" name="tell_mail" /> Email</label>
    </fieldset>
  );
}

/** One video as a card: used on My work and on the board. */
export function VideoCard({ v, stage, holder, late, sentBack, due }: { v: Video; stage?: Stage; holder: string; late: boolean; sentBack: boolean; due?: string | null }) {
  return (
    <Fast href={`/videos/${v.id}`} className="card flex items-start gap-3 p-3 hover:border-indigo-400">
      {stage && <span className="w-24 shrink-0"><StageArt s={stage} className="aspect-square rounded-2xl" /></span>}
      <span className="block min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{v.title}</span>
        <span className="muted mt-1 block">{stage ? `${stage.name} · ` : ""}{holder}</span>
        <span className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="chip bg-slate-100 font-mono text-slate-600">{v.code}</span>
          {v.urgent && <span className="chip bg-red-600 text-white">Urgent</span>}
          {due && <span className="chip bg-slate-100 text-slate-700">Due {shortDate(due)}</span>}
          {late && <span className="chip bg-red-100 text-red-800">Late</span>}
          {sentBack && <span className="chip bg-orange-100 text-orange-900">Sent back</span>}
        </span>
      </span>
    </Fast>
  );
}

/** Why a piece of work was sent back: the stored word and what people read. */
export const classes = [
  ["execution", "The maker got it wrong"],
  ["unclear_instruction", "The instruction was unclear"],
  ["missing_information", "Information was missing"],
  ["coordination", "Scheduling or coordination problem"],
  ["broken_sop", "The process itself is wrong (nobody's error)"],
  ["technical_failure", "Technical failure (nobody's error)"],
];
export const why = (c: string) => classes.find(([k]) => k === c)?.[1] ?? c;

export const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** "On leave till 5 Dec" today, "Leave from 3 Dec" when it is still ahead, nothing otherwise. */
export const leaveNote = (m: Member) =>
  onLeave(m) ? `On leave till ${shortDate(m.leave_to!)}` : m.leave_from && m.leave_to && m.leave_from > today() ? `Leave from ${shortDate(m.leave_from)} to ${shortDate(m.leave_to)}` : null;

/** Leave dates for one person; `back` is the page the form sits on. */
export function LeaveForm({ m, back }: { m: Member; back: "/me" | "/team" }) {
  return (
    <form action={setLeave} className="space-y-3">
      <input type="hidden" name="id" value={m.id} />
      <input type="hidden" name="back" value={back} />
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor={`lf${m.id}`}>Leave from</label><input id={`lf${m.id}`} name="from" type="date" defaultValue={m.leave_from ?? ""} /></div>
        <div><label htmlFor={`lt${m.id}`}>Last day</label><input id={`lt${m.id}`} name="to" type="date" defaultValue={m.leave_to ?? ""} /></div>
      </div>
      <p className="muted">During leave no alerts are sent. Empty both dates to cancel.</p>
      <Go className="btn-plain w-full">Save leave</Go>
    </form>
  );
}

/** One person can do several jobs (a co-founder who presents, a senior editor who shoots), so every slot lists everyone. */
const does = { writer: "Writes the script.", presenter: "The person on camera who shoots it.", editor: "Edits the video.", designer: "Makes the thumbnail. Optional." } as const;

export function People({ members, v }: { members: Member[]; v?: Record<string, unknown> }) {
  const fits = (m: Member, role: Role) => m.role === role || (role === "editor" && m.role === "senior_editor");
  // The thumbnail field shows only once a designer is on the team (or one is already set on this video).
  const roles = (["writer", "presenter", "editor", "designer"] as const).filter((r) => r !== "designer" || v?.designer_id || members.some((m) => m.role === "designer"));
  return (
    <>
      {roles.map((role) => (
        <div key={role}>
          <label htmlFor={role}>{roleName[role]} for this video</label>
          <select id={role} name={`${role}_id`} defaultValue={String(v?.[`${role}_id`] ?? "")} aria-describedby={`${role}-does`}>
            <option value="">Not assigned</option>
            {[...members].sort((a, b) => Number(fits(b, role)) - Number(fits(a, role))).map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({roleName[m.role]}){leaveNote(m) ? `, ${leaveNote(m)!.toLowerCase()}` : ""}</option>
            ))}
          </select>
          <p id={`${role}-does`} className="mt-1 text-xs text-slate-500">{does[role]}</p>
        </div>
      ))}
    </>
  );
}
