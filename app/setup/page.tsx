import { Go } from "../go";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { setup, signOut } from "../actions";
import { Alert } from "../ui";

/** Where a signed-in person lands until they are on a team: waiting for approval, or creating the very first team. */
export default async function Setup({ searchParams }: PageProps<"/setup">) {
  const { error } = await searchParams;
  const sb = await db();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  if ((await sb.rpc("me")).data?.id) redirect("/");
  const { data: asked } = await sb.from("join_requests").select("name").eq("user_id", user.id).maybeSingle();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="card p-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.png" alt="" width={64} height={64} className="logo mx-auto mb-6 rounded-2xl" />
        {asked ? (
          <>
            <h1 className="text-3xl sm:text-3xl">Almost there, {asked.name.split(" ")[0]}</h1>
            <p className="mt-3 text-slate-600">
              Your project manager has been told. As soon as they approve you and choose your role, this page opens the studio.
            </p>
            <Link href="/" prefetch={false} className="btn mt-6 w-full">Check again</Link>
          </>
        ) : (
          <>
            <h1 className="text-3xl sm:text-3xl">Create your team</h1>
            <p className="mt-3 text-slate-600">No team exists yet. You will be its project manager.</p>
            <Alert error={typeof error === "string" ? error : undefined} />
            <form action={setup} className="mt-6 space-y-3 text-left">
              <div><label htmlFor="name">Your name</label><input id="name" name="name" required /></div>
              <div><label htmlFor="org">Company</label><input id="org" name="org" required /></div>
              <div><label htmlFor="channel">Channel name</label><input id="channel" name="channel" required /></div>
              <Go className="btn w-full">Create team</Go>
            </form>
          </>
        )}
        <p className="muted mt-6">Signed in as {user.email}</p>
        <form action={signOut}><Go className="mt-1 text-sm font-bold text-slate-600 underline">Use another account</Go></form>
      </div>
    </main>
  );
}
