import { Go } from "../go";
import Link from "next/link";
import { pushReady } from "@/lib/notify";
import { session, type Stage, admin } from "@/lib/supabase";
import { calendarCanConnect, calendarReady } from "@/lib/calendar";
import { setCalendarSync, setStage } from "../actions";
import { PushSwitch } from "./push";
import { Alert, Head, Shell } from "../ui";

export default async function Settings({ searchParams }: PageProps<"/settings">) {
  const { error } = await searchParams;
  const { sb, me } = await session();
  const { data } = await sb.from("members").select("calendar_sync").eq("id", me.id).single();
  const on = data?.calendar_sync ?? true;
  const { data: st } = admin(me) ? await sb.from("stages").select("*").order("kind").order("pos") : { data: [] };
  const stages = (st ?? []) as Stage[];
  return (
    <Shell me={me}>
      <Head title="Settings" art="phone" />
      <Alert error={typeof error === "string" ? error : undefined} />

      <form action={setCalendarSync} className="card mt-6 max-w-xl">
        <h2>Google Calendar</h2>
        <label className="mt-3 mb-0 flex cursor-pointer items-center gap-3 text-base font-medium text-slate-900">
          <input type="checkbox" name="on" defaultChecked={on} /> Sync my tasks with my Google Calendar
        </label>
        <p className="muted mt-2">
          When this is on, every task that reaches you arrives as a calendar invite on the video’s publish date, at {me.email}. It moves or disappears when the task does.
        </p>
        {!calendarReady() && <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Calendar invites are not switched on for the studio yet.</p>}
        <Go className="btn mt-4">Save</Go>
      </form>

      <section className="card mt-4 max-w-xl">
        <h2>Phone notifications</h2>
        <p className="muted mt-2">Get a notification when a video reaches you or is sent back, and one each morning if something is overdue.</p>
        {pushReady() ? <PushSwitch /> : <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Notifications are not switched on for the studio yet.</p>}
      </section>

      {admin(me) && (
        <section className="card mt-4 max-w-xl">
          <h2>Studio calendar connection</h2>
          {calendarReady() ? (
            <>
              <p className="mt-2 text-sm font-bold text-emerald-800">Connected. Invites are being sent.</p>
              <p className="muted mt-2">Reminder emails need permission to send mail. If you connected before that was added, <a className="underline" href="/api/calendar/connect">connect again</a> and replace the key.</p>
            </>
          ) : calendarCanConnect() ? (
            <>
              <p className="muted mt-2">Choose the Google account that will send the invites. Use a shared account, not a personal one.</p>
              <a href="/api/calendar/connect" className="btn mt-4">Connect Google Calendar</a>
            </>
          ) : (
            <p className="muted mt-2">Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the host&apos;s settings first, then come back here.</p>
          )}
        </section>
      )}

      {admin(me) && (
        <section id="steps" className="card mt-4 max-w-xl">
          <h2>Steps: guides</h2>
          <p className="muted mt-2">For each step: a link to its “how to do this step” document. Every step is due on the video’s publish date.</p>
          <ul className="mt-3 space-y-4">
            {stages.filter((x) => x.name !== "Published").map((x) => (
              <li key={x.id}>
                <form action={setStage} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
                  <input type="hidden" name="id" value={x.id} />
                  <p className="text-sm font-bold sm:col-span-2">{x.name} <span className="font-normal text-slate-500">({x.kind === "long" ? "long video" : "Short"})</span></p>
                  <input type="hidden" name="days" value={x.days_before} />
                  <div><label htmlFor={`sop-${x.id}`}>Guide link</label><input id={`sop-${x.id}`} name="sop" type="url" placeholder="https://" defaultValue={x.sop_url ?? ""} /></div>
                  <Go className="btn-plain">Save</Go>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-4 max-w-xl">
        <h2>Use it like an app</h2>
        <p className="muted mt-2">
          On a phone, open the browser menu and choose “Add to Home screen”. On a laptop, use the install icon in the address bar. TSB Studio then opens in its own window.
        </p>
        <p className="mt-3"><Link className="text-sm font-semibold text-indigo-700 underline" href="/?tour=1">Show the welcome tour again</Link></p>
      </section>
    </Shell>
  );
}
