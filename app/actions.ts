"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { admin, db, onLeave, type Member } from "@/lib/supabase";
import { saveViews } from "@/lib/collect";
import { parseSheet } from "@/lib/sheet";
import { removeEvent } from "@/lib/calendar";
import { afterMove, push, sendMail, tell, type How } from "@/lib/notify";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const idOrNull = (f: FormData, k: string) => str(f, k) || null;
/** The ticks from <Tell /> in ui.tsx. Undefined when the form does not show them, so the usual alert goes out. */
const how = (f: FormData): How | undefined => (f.has("tell") ? { phone: f.get("tell_phone") === "on", mail: f.get("tell_mail") === "on" } : undefined);

/** The green banner after each of these. Any other save says "Saved". */
const said: Record<string, string> = {
  create_video: "Video added", advance: "Passed on", reject: "Sent back", delete_video: "Video deleted", track_live: "Added to TSB Studio",
  add_task: "Task added", done_task: "Task done", add_idea: "Idea added", plan_idea: "Added to the plan", set_leave: "Leave saved", mark_read: "All read",
  set_credits: "People saved", submit_test: "Sent for review", review_test: "Review saved", save_job: "Role saved", delete_job: "Role deleted",
  move_person: "Moved", delete_person: "Candidate deleted", add_interview: "Interview added", delete_interview: "Interview removed",
  save_bank: "Saved in the bank", delete_bank: "Deleted from the bank", record_work: "Work added", apply_job: "Application sent", hand_in_test: "Work sent", review_hire_test: "Review saved", onboard_person: "Added to the team",
  add_plan: "Added to the plan", drop_plan_item: "Removed", save_routine: "Repeating task saved", delete_routine: "Repeating task removed",
};

/** Runs a database function, then returns to `back` with its error message, if any, in the URL. A save leaves a short-lived cookie that app/toast.tsx shows as a banner. */
async function run(back: string, fn: string, args: Record<string, unknown>) {
  const sb = await db();
  const { data, error } = await sb.rpc(fn, args);
  const store = await cookies();
  if (error) {
    store.delete("tsb_ok");
    let msg = error.message;
    // P0001 is a rule we wrote in plain words. Anything else is a database fault: log it, show only a reference.
    if (error.code !== "P0001") {
      const ref = crypto.randomUUID().slice(0, 8);
      console.error(`error ${ref}: ${fn} ${error.code} ${error.message}`);
      msg = `Something went wrong. Please try again. Reference: ${ref}`;
    }
    redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`);
  }
  // One action can run several functions: a named one keeps its banner, a plain "Saved" never replaces it.
  if (said[fn] || !store.has("tsb_ok")) store.set("tsb_ok", `${Date.now()}|${said[fn] ?? "Saved"}`, { maxAge: 10, path: "/" });
  revalidatePath("/", "layout");
  return data;
}

export async function signInGoogle() {
  const origin = (await headers()).get("origin");
  const sb = await db();
  const { data, error } = await sb.auth.signInWithOAuth({ provider: "google", options: {
    redirectTo: `${origin}/auth/callback`,
    // Always show Google's account list: on a shared computer the wrong account would otherwise be picked silently.
    queryParams: { prompt: "select_account" },
  } });
  if (error || !data.url) redirect(`/login?error=${encodeURIComponent(error?.message ?? "Google sign-in is not set up")}`);
  redirect(data.url);
}

export async function signInEmail(f: FormData) {
  const origin = (await headers()).get("origin");
  const sb = await db();
  const { error } = await sb.auth.signInWithOtp({ email: str(f, "email"), options: { emailRedirectTo: `${origin}/auth/callback` } });
  redirect(error ? `/login?error=${encodeURIComponent(error.message)}` : "/login?sent=1");
}

export async function signOut() {
  // This device only: signing out on a phone must not sign out the laptop.
  await (await db()).auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function setup(f: FormData) {
  await run("/setup", "join_or_create", { p_org: str(f, "org"), p_channel: str(f, "channel"), p_name: str(f, "name") });
  redirect("/");
}

export async function approveRequest(f: FormData) {
  await run("/team", "approve_request", { p_user: str(f, "user"), p_name: str(f, "name"), p_role: str(f, "role") });
  const origin = (await headers()).get("origin") ?? "";
  if (str(f, "email")) await sendMail(str(f, "email"), "You are in", ["Your project manager has let you in. Sign in with the same Google account to see your work."], origin);
  redirect("/team");
}

export async function declineRequest(f: FormData) {
  await run("/team", "decline_request", { p_user: str(f, "user") });
  redirect("/team");
}

export async function addMember(f: FormData) {
  await run("/team", "add_member", { p_email: str(f, "email"), p_name: str(f, "name"), p_role: str(f, "role") });
  redirect("/team");
}

// Calendar invite and phone alert go out after the page has answered, so a save does not wait on Google.
async function later(...a: Parameters<typeof afterMove> extends [unknown, ...infer R] ? R : never) {
  const sb = await db();
  after(() => afterMove(sb, ...a));
}

export async function createVideo(f: FormData) {
  const id = await run("/videos/new", "create_video", {
    p_channel: str(f, "channel"), p_kind: str(f, "kind"), p_title: str(f, "title"), p_planned: idOrNull(f, "planned"),
    p_writer: idOrNull(f, "writer_id"), p_presenter: idOrNull(f, "presenter_id"), p_editor: idOrNull(f, "editor_id"),
    p_designer: idOrNull(f, "designer_id"), p_heavy: f.get("heavy") === "on",
  });
  if (str(f, "source")) await run(`/videos/${id}`, "set_source", { p_video: id, p_url: str(f, "source") });
  if (f.get("urgent") === "on") await run(`/videos/${id}`, "set_urgent", { p_video: id, p_on: true });
  await later(String(id), (await headers()).get("origin") ?? "", undefined, undefined, how(f));
  redirect(`/videos/${id}`);
}

/** Calendar: a new video planned on the tapped day. Comes back to that month. */
export async function planOnDay(f: FormData) {
  const id = await run("/calendar", "create_video", {
    p_channel: str(f, "channel"), p_kind: str(f, "kind"), p_title: str(f, "title"), p_planned: str(f, "planned"),
    p_writer: null, p_presenter: null, p_editor: null, p_designer: null, p_heavy: false,
  });
  const origin = (await headers()).get("origin") ?? "";
  await later(String(id), origin);
  // Nobody is on the video yet, so a tick here tells the whole team that the plan changed.
  const h = how(f);
  if (h?.phone || h?.mail) {
    const sb = await db();
    after(async () => {
      const [{ data }, { data: me }] = await Promise.all([sb.from("members").select("*"), sb.rpc("me")]);
      const to = ((data ?? []) as Member[]).filter((m) => m.id !== (me as Member | null)?.id && !onLeave(m));
      await tell(sb, to, { title: "New on the calendar", body: `${str(f, "title")}, planned for ${str(f, "planned")}`, url: `${origin}/videos/${id}` }, h.mail, undefined, h.phone);
    });
  }
  redirect(`/calendar?m=${str(f, "planned").slice(0, 7)}`);
}

/** Calendar: takes in an upload that is already live, straight onto the last step. Nobody is told: there is nothing left to do on it. */
export async function trackLive(f: FormData) {
  await run("/calendar", "track_live", { p_channel: str(f, "channel"), p_kind: str(f, "kind"), p_title: str(f, "title"), p_day: str(f, "day"), p_url: str(f, "url") });
  redirect(`/calendar?m=${str(f, "day").slice(0, 7)}`);
}

export async function saveWork(f: FormData) {
  const back = `/videos/${str(f, "id")}`;
  const p: Record<string, unknown> = {};
  for (const k of ["script_url", "footage_url", "review_url", "live_url", "thumbnail_url"]) if (f.has(k)) p[k] = str(f, k);
  if (str(f, "edit_minutes")) p.edit_minutes = Number(str(f, "edit_minutes"));
  await run(back, "update_video", { p_video: str(f, "id"), p });
  redirect(back);
}

export async function savePlan(f: FormData) {
  const back = `/videos/${str(f, "id")}`;
  await run(back, "update_video", {
    p_video: str(f, "id"),
    p: {
      title: str(f, "title"), heavy: f.get("heavy") === "on", writer_id: idOrNull(f, "writer_id"),
      presenter_id: idOrNull(f, "presenter_id"), editor_id: idOrNull(f, "editor_id"), designer_id: idOrNull(f, "designer_id"),
    },
  });
  if (f.has("source")) await run(back, "set_source", { p_video: str(f, "id"), p_url: str(f, "source") });
  if (str(f, "planned")) await run(back, "move_date", { p_video: str(f, "id"), p_date: str(f, "planned") });
  await later(str(f, "id"), (await headers()).get("origin") ?? "", undefined, undefined, how(f));
  redirect(back);
}

export async function advance(f: FormData) {
  const back = `/videos/${str(f, "id")}`;
  // The link for this step travels with the Done button, so there is one form to fill.
  const link = ["script_url", "footage_url", "review_url", "live_url"].find((k) => str(f, k));
  if (link) await run(back, "update_video", { p_video: str(f, "id"), p: { [link]: str(f, link) } });
  const n = Number(str(f, "count"));
  const checks = Array.from({ length: n }, (_, i) => f.get(`c${i}`) === "on");
  await run(back, "advance", { p_video: str(f, "id"), p_checks: checks });
  await later(str(f, "id"), (await headers()).get("origin") ?? "");
  redirect(back);
}

export async function reject(f: FormData) {
  const back = `/videos/${str(f, "id")}`;
  await run(back, "reject", {
    p_video: str(f, "id"), p_origin: str(f, "origin"), p_return: str(f, "return"), p_class: str(f, "class"),
    p_issue: str(f, "issue"), p_ref: str(f, "ref"), p_fix: str(f, "fix") || str(f, "issue"), p_deadline: idOrNull(f, "deadline"),
  });
  await later(str(f, "id"), (await headers()).get("origin") ?? "", `Sent back: ${str(f, "issue")}`, idOrNull(f, "deadline"));
  redirect(back);
}

export async function markRead() {
  await run("/", "mark_read", {});
  redirect("/");
}

export async function updateMember(f: FormData) {
  await run("/team", "update_member", { p_member: str(f, "id"), p_name: str(f, "name"), p_role: str(f, "role") });
  redirect("/team");
}

export async function removeMember(f: FormData) {
  await run("/team", "remove_member", { p_member: str(f, "id") });
  redirect("/team");
}

export async function setStage(f: FormData) {
  await run("/settings", "set_stage", { p_stage: str(f, "id"), p_sop: str(f, "sop"), p_days: Number(str(f, "days") || 0) });
  redirect("/settings#steps");
}

export async function addIdea(f: FormData) {
  await run("/ideas", "add_idea", { p_channel: str(f, "channel"), p_kind: str(f, "kind"), p_title: str(f, "title"), p_note: str(f, "note"), p_angle: idOrNull(f, "angle") });
  redirect("/ideas");
}

export async function deleteIdea(f: FormData) {
  await run("/ideas", "delete_idea", { p_idea: str(f, "id") });
  redirect("/ideas");
}

export async function planIdea(f: FormData) {
  const id = await run("/ideas", "plan_idea", { p_idea: str(f, "id"), p_date: idOrNull(f, "date") });
  await later(String(id), (await headers()).get("origin") ?? "");
  redirect("/ideas");
}

/** Called from the Settings switch, not a form: returns the error text, or null when saved. */
export async function savePush(endpoint: string, p256dh: string, auth: string) {
  const sb = await db();
  const { data: me } = await sb.rpc("me");
  const { error } = await sb.rpc("save_push", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
  if (error) return error.message;
  const origin = (await headers()).get("origin") ?? "";
  const { dead, failed } = await push([{ endpoint, p256dh, auth, member_id: me?.id ?? "" }], { title: "TSB Studio", body: "Notifications are on for this device.", url: origin });
  if (dead.length || failed.length) return `This device is saved, but the test notification was refused: ${failed[0] ?? "the address is no longer valid"}.`;
  return null;
}

export async function dropPush(endpoint: string) {
  await (await db()).rpc("drop_push", { p_endpoint: endpoint });
}

export async function setCalendarSync(f: FormData) {
  await run("/settings", "set_calendar_sync", { p_on: f.get("on") === "on" });
  redirect("/settings");
}

export async function deleteVideo(f: FormData) {
  const { data } = await (await db()).from("videos").select("calendar_event_id").eq("id", str(f, "id")).single();
  await removeEvent(data?.calendar_event_id ?? null);
  await run(`/videos/${str(f, "id")}`, "delete_video", { p_video: str(f, "id") });
  redirect("/board");
}

/** Marks the signed-in person's own role guide as finished, so the project manager can see it on the Team page. */
export async function guideDone() {
  await (await db()).rpc("guide_done");
}

/** Leave dates for one person. Two empty dates cancel the leave. */
export async function setLeave(f: FormData) {
  const back = str(f, "back") === "/me" ? "/me" : "/team";
  await run(back, "set_leave", { p_member: str(f, "id"), p_from: idOrNull(f, "from"), p_to: idOrNull(f, "to") });
  redirect(back);
}

export async function setUrgent(f: FormData) {
  const back = `/videos/${str(f, "id")}`;
  const on = str(f, "on") === "on";
  await run(back, "set_urgent", { p_video: str(f, "id"), p_on: on });
  // Marking a video urgent alerts whoever holds it, the same way a hand-over does.
  if (on) await later(str(f, "id"), (await headers()).get("origin") ?? "");
  redirect(back);
}

export async function addTask(f: FormData) {
  const urgent = f.get("urgent") === "on";
  const [member, title] = [str(f, "member"), str(f, "title")];
  await run("/", "add_task", { p_member: member, p_title: title, p_due: idOrNull(f, "due"), p_urgent: urgent });
  const sb = await db();
  const origin = (await headers()).get("origin") ?? "";
  after(async () => {
    const [{ data }, { data: me }] = await Promise.all([sb.from("members").select("*").eq("id", member), sb.rpc("me")]);
    // No alert for a note to yourself, or for a person on leave: it waits on their My work page.
    const to = ((data ?? []) as Member[]).filter((m) => m.id !== (me as Member | null)?.id && !onLeave(m));
    const h = how(f);
    await tell(sb, to, { title: urgent ? "URGENT task" : "New task", body: title, url: origin }, urgent || !!h?.mail, "Open TSB Studio", h?.phone ?? true);
  });
  redirect("/");
}

export async function doneTask(f: FormData) {
  await run("/", "done_task", { p_task: str(f, "id") });
  redirect("/");
}

/** From the "Holder is on leave" list: hands the video's current step to another person in one click. */
export async function giveTo(f: FormData) {
  const field = str(f, "field");
  if (!["writer_id", "presenter_id", "editor_id", "designer_id"].includes(field)) redirect("/");
  await run("/", "update_video", { p_video: str(f, "id"), p: { [field]: str(f, "member") } });
  await later(str(f, "id"), (await headers()).get("origin") ?? "");
  redirect("/");
}

/** The Views page keeps its month or date range in the address, so every form there says where to come back to. */
const viewsBack = (f: FormData) => (str(f, "back").startsWith("/views") ? str(f, "back") : "/views");

/** Views page: reads YouTube and Instagram now instead of waiting for the morning job. */
export async function refreshViews(f: FormData) {
  const sb = await db();
  const { data: me } = await sb.rpc("me");
  if (!admin(me as Member | null)) redirect("/me");
  const got = await saveViews(sb, process.env.CRON_SECRET ?? "");
  if (got.error) redirect(`/views?error=${encodeURIComponent(got.error === "Not allowed" ? "The server key (CRON_SECRET) is not set, so views cannot be saved." : got.error)}`);
  (await cookies()).set("tsb_ok", `${Date.now()}|Views refreshed`, { maxAge: 10, path: "/" });
  revalidatePath("/views");
  redirect(viewsBack(f));
}

export async function setIgMonth(f: FormData) {
  await run("/views", "set_ig_month", { p_month: str(f, "month"), p_views: str(f, "views") ? Number(str(f, "views")) : null });
  redirect(viewsBack(f));
}

export async function addViewFolder(f: FormData) {
  await run("/views", "add_view_folder", { p_name: str(f, "name") });
  redirect(viewsBack(f));
}

export async function deleteViewFolder(f: FormData) {
  await run("/views", "delete_view_folder", { p_folder: str(f, "folder") });
  redirect(viewsBack(f));
}

export async function setFolderItem(f: FormData) {
  await run("/views", "set_folder_item", { p_folder: str(f, "folder"), p_source: str(f, "source"), p_post: str(f, "post"), p_on: str(f, "on") === "1" });
  redirect(viewsBack(f));
}

/** Calendar: who made a live post that did not go through TSB Studio. */
export async function setCredits(f: FormData) {
  const m = /^\d{4}-\d{2}$/.test(str(f, "m")) ? str(f, "m") : "";
  const back = m ? `/calendar?m=${m}` : "/calendar";
  // "YT:<id>" or "IG:<id>"; a Short and its Reel are one card, so both get the same people.
  for (const post of f.getAll("post").map(String)) {
    await run(back, "set_credits", { p_source: post.slice(0, 2), p_post: post.slice(3), p_people: Object.fromEntries(["writer", "presenter", "editor", "designer"].map((j) => [j, str(f, j)])) });
  }
  redirect(back);
}

/** Learn your role: one module finished. Returns false when it could not be saved, so the page can say so. */
export async function guideStep(guide: string, module: string, misses: number) {
  const { error } = await (await db()).rpc("guide_step", { p_guide: guide, p_module: module, p_misses: misses });
  if (error) console.error("guide step:", error.message);
  revalidatePath("/guide");
  return !error;
}

export async function submitTest(f: FormData) {
  const back = `/guide/first-work?role=${encodeURIComponent(str(f, "guide"))}`;
  await run(back, "submit_test", { p_guide: str(f, "guide"), p_url: str(f, "url"), p_note: str(f, "note") });
  redirect(back);
}

export async function reviewTest(f: FormData) {
  await run("/guide/review", "review_test", { p_test: str(f, "id"), p_ok: str(f, "ok") === "1", p_feedback: str(f, "feedback") });
  redirect("/guide/review");
}

/** Hiring forms may say which hiring page they sit on (`back`). Without it: the page of the role, or the first page. */
const hireBack = (job: string, back = "") => (/^\/hiring(\/[\w-]+)?(\?[\w=&%+.*-]*)?$/.test(back) ? back : /^[0-9a-f-]{36}$/.test(job) ? `/hiring/${job}` : "/hiring");
const hireBackOf = (f: FormData) => hireBack(str(f, "job"), str(f, "back"));
/** Replaces the green banner of the save just made. */
const banner = async (text: string) => (await cookies()).set("tsb_ok", `${Date.now()}|${text}`, { maxAge: 10, path: "/" });
const fields = (f: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, str(f, k)]));
const PERSON = ["name", "email", "phone", "cv_url", "work_url", "source", "referred_by", "contacted_by", "note"];

export async function saveJob(f: FormData) {
  await run(str(f, "id") ? hireBack(str(f, "id")) : "/hiring/more", "save_job", { p_id: idOrNull(f, "id"), p: fields(f, ["title", "team", "kind", "priority", "status", "target", "note"]) });
  redirect("/hiring/more");
}

export async function deleteJob(f: FormData) {
  await run(hireBack(str(f, "id")), "delete_job", { p_id: str(f, "id") });
  redirect("/hiring/more");
}

export async function addPerson(f: FormData) {
  const back = hireBackOf(f);
  const n = await run(back, "add_people", { p_job: str(f, "job"), p_rows: [fields(f, PERSON)], p_stage: str(f, "stage") || "applied", p_bank: idOrNull(f, "bank") });
  if (!n) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent("Someone with that email is already on this role")}`);
  redirect(back);
}

/** Rows copied from a Google Sheet, with the heading row. */
export async function pastePeople(f: FormData) {
  const back = hireBackOf(f);
  const { rows, error } = parseSheet(String(f.get("rows") ?? ""));
  if (error) redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(error)}`);
  const n = Number(await run(back, "add_people", { p_job: str(f, "job"), p_rows: rows.map((r) => ({ ...r, source: r.source || str(f, "source") })), p_stage: str(f, "stage") || "applied", p_bank: idOrNull(f, "bank") }));
  await banner(`${n} added${rows.length > n ? `, ${rows.length - n} already here` : ""}`);
  redirect(back);
}

export async function updatePerson(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "update_person", { p_id: str(f, "id"), p: fields(f, [...PERSON, "rating"]) });
  redirect(back);
}

export async function movePerson(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "move_person", { p_id: str(f, "id"), p_stage: str(f, "stage") });
  redirect(back);
}

export async function deletePerson(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "delete_person", { p_id: str(f, "id") });
  redirect(back);
}

export async function addInterview(f: FormData) {
  const back = hireBackOf(f);
  // The form's date and time are India time.
  await run(back, "add_interview", { p_person: str(f, "id"), p_at: str(f, "at") ? `${str(f, "at")}:00+05:30` : null, p_with: idOrNull(f, "with"), p_link: str(f, "link") });
  redirect(back);
}

export async function deleteInterview(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "delete_interview", { p_id: str(f, "id") });
  redirect(back);
}

export async function keepPerson(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "keep_person", { p_id: str(f, "id"), p_on: str(f, "on") === "1" });
  redirect(back);
}

/** Opens (on=1) or closes the public apply page of a role, /apply/<role id>. */
export async function setJobPublic(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "set_job_public", { p_id: str(f, "job"), p_on: str(f, "on") === "1" });
  redirect(back);
}

export async function saveBank(f: FormData) {
  await run("/hiring/bank", "save_bank", { p_id: idOrNull(f, "id"), p: fields(f, ["kind", "role", "title", "body", "url"]) });
  redirect("/hiring/bank");
}

export async function deleteBank(f: FormData) {
  await run("/hiring/bank", "delete_bank", { p_id: str(f, "id") });
  redirect("/hiring/bank");
}

/** Gives one assignment from the bank to every ticked `person`, and emails each their private link when `mail` is ticked. */
export async function sendTest(f: FormData) {
  const back = hireBackOf(f);
  const people = f.getAll("person").map(String);
  const got = (await run(back, "send_test", { p_people: people, p_bank: idOrNull(f, "bank"), p_due: idOrNull(f, "due") })) as { name: string; email: string | null; token: string; title: string }[];
  const left = people.length - got.length;
  const to = f.get("mail") === "on" ? got.filter((g) => g.email) : [];
  await banner(`Assignment given to ${got.length}${left ? `, ${left} already had one` : ""}${to.length ? `, emailing ${to.length}` : ""}`);
  const origin = (await headers()).get("origin") ?? "";
  after(async () => {
    // One at a time: Gmail refuses a burst.
    for (const g of to) await sendMail(g.email!, "Your assignment", [`Hello ${g.name.split(" ")[0]}. Here is your assignment: ${g.title}`, "How it works: open the link, do the work, and put the link to it on the same page. No sign-in is needed.", ...(str(f, "due") ? [`Send it by: ${str(f, "due")}`] : [])], `${origin}/assignment/${g.token}`, "Open the assignment");
  });
  redirect(back);
}

export async function recordWork(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "record_work", { p_test: str(f, "id"), p_url: str(f, "url") });
  redirect(back);
}

/** `next`: interview, offer, rejected, or again (a better version on the same link). */
export async function reviewWork(f: FormData) {
  const back = hireBackOf(f);
  await run(back, "review_hire_test", { p_test: str(f, "id"), p_score: str(f, "score") ? Number(str(f, "score")) : null, p_feedback: str(f, "feedback"), p_next: str(f, "next") });
  if (str(f, "next") === "again" && f.get("mail") === "on") {
    const sb = await db();
    const origin = (await headers()).get("origin") ?? "";
    after(async () => {
      const { data: t } = await sb.from("hire_tests").select("token, person_id").eq("id", str(f, "id")).single();
      const { data: p } = t ? await sb.from("hire_people").select("email").eq("id", t.person_id).single() : { data: null };
      if (t && p?.email) await sendMail(p.email, "One more round on your assignment", [`What to fix: ${str(f, "feedback")}`], `${origin}/assignment/${t.token}`, "Send the new version");
    });
  }
  redirect(back);
}

/** Puts a candidate on the team with a role. They sign in with their email and land in their role guide. */
export async function onboardPerson(f: FormData) {
  const back = hireBackOf(f);
  const who = await run(back, "onboard_person", { p_id: str(f, "id"), p_role: str(f, "role") });
  if (f.get("mail") === "on") {
    const sb = await db();
    const origin = (await headers()).get("origin") ?? "";
    after(async () => {
      const { data: m } = await sb.from("members").select("email, name").eq("id", String(who)).single();
      if (m) await sendMail(m.email, "Welcome to the team", [`Hello ${m.name.split(" ")[0]}. Your place in TSB Studio is ready.`, `Sign in with: ${m.email}`, "First step: open Learn your role and finish the modules. They take a few minutes each."], origin, "Sign in");
    });
  }
  redirect(back);
}

/** Public: an application from /apply/<role id>. */
export async function applyJob(f: FormData) {
  const id = /^[0-9a-f-]{36}$/.test(str(f, "job")) ? str(f, "job") : "";
  if (!id) redirect("/login");
  // A field people cannot see. Only a program that fills in every field writes in it, and it gets the same thank-you page.
  if (!str(f, "website")) await run(`/apply/${id}`, "apply_job", { p_id: id, p: fields(f, ["name", "email", "phone", "cv_url", "work_url", "note"]) });
  redirect(`/apply/${id}?sent=1`);
}

/** Public: the candidate's finished work, from /assignment/<token>. */
export async function handIn(f: FormData) {
  const token = /^[0-9a-f-]{36}$/.test(str(f, "token")) ? str(f, "token") : "";
  if (!token) redirect("/login");
  await run(`/assignment/${token}`, "hand_in_test", { p_token: token, p_url: str(f, "url"), p_note: str(f, "note") });
  redirect(`/assignment/${token}`);
}

/** The morning plan is one page per day: /plan?d=2026-12-18. */
const planBack = (f: FormData) => (/^\d{4}-\d{2}-\d{2}$/.test(str(f, "day")) ? `/plan?d=${str(f, "day")}` : "/plan");

/** One task per line. `who` is a person's id, "role:<role>" to share among a role, or empty to share among everyone who makes videos. */
export async function addPlan(f: FormData) {
  const back = planBack(f), who = str(f, "who"), role = who.startsWith("role:") ? who.slice(5) : null;
  await run(back, "add_plan", { p_day: str(f, "day"), p_titles: str(f, "titles").split("\n").map((t) => t.trim()).filter(Boolean), p_member: role ? null : who || null, p_role: role });
  redirect(back);
}

export async function setPlanItem(f: FormData) {
  const back = planBack(f);
  await run(back, "set_plan_item", { p_id: str(f, "id"), p_title: str(f, "title"), p_member: idOrNull(f, "member"), p_urgent: f.get("urgent") === "on" });
  redirect(back);
}

export async function dropPlanItem(f: FormData) {
  const back = planBack(f);
  await run(back, "drop_plan_item", { p_id: str(f, "id") });
  redirect(back);
}

/** Approve: every drafted task goes to its person, with one phone notification each (and an email when ticked). */
export async function sendPlan(f: FormData) {
  const back = planBack(f);
  const got = (await run(back, "send_plan", { p_day: str(f, "day") })) as { member_id: string; titles: string[]; urgent: boolean }[];
  await banner(`${got.reduce((n, g) => n + g.titles.length, 0)} tasks sent to ${got.length} ${got.length === 1 ? "person" : "people"}`);
  const sb = await db();
  const origin = (await headers()).get("origin") ?? "", h = how(f);
  after(async () => {
    const [{ data }, { data: me }] = await Promise.all([sb.from("members").select("*").in("id", got.map((g) => g.member_id)), sb.rpc("me")]);
    for (const m of ((data ?? []) as Member[]).filter((m) => m.id !== (me as Member | null)?.id && !onLeave(m))) {
      const g = got.find((x) => x.member_id === m.id)!;
      const n = g.titles.length;
      await tell(sb, [m], { title: `${g.urgent ? "URGENT. " : ""}${n === 1 ? "New task" : `${n} new tasks`}`, body: g.titles.join(", "), url: origin }, g.urgent || !!h?.mail, "Open TSB Studio", h?.phone ?? true);
    }
  });
  redirect(back);
}

/** A task that comes back on the ticked weekdays (1 is Monday). `who` as in addPlan. */
export async function saveRoutine(f: FormData) {
  const back = planBack(f), who = str(f, "who"), role = who.startsWith("role:") ? who.slice(5) : null;
  await run(back, "save_routine", { p_id: idOrNull(f, "id"), p_title: str(f, "title"), p_member: role ? null : who || null, p_role: role, p_days: f.getAll("days").map(Number) });
  redirect(back);
}

export async function deleteRoutine(f: FormData) {
  const back = planBack(f);
  await run(back, "delete_routine", { p_id: str(f, "id") });
  redirect(back);
}
