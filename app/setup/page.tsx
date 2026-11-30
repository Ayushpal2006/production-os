import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { setup } from "../actions";
import { Alert } from "../ui";

export default async function Setup({ searchParams }: PageProps<"/setup">) {
  const { error } = await searchParams;
  const sb = await db();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  if ((await sb.rpc("me")).data?.id) redirect("/");
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-bold">Join your team</h1>
      <p className="mt-1 text-stone-600">
        Signed in as {user.email}. If your manager already added this email, leave the fields empty and press the button.
      </p>
      <Alert error={typeof error === "string" ? error : undefined} />
      <form action={setup} className="mt-6 space-y-3">
        <div><label htmlFor="name">Your name</label><input id="name" name="name" /></div>
        <div><label htmlFor="org">Company (only when creating a new team)</label><input id="org" name="org" /></div>
        <div><label htmlFor="channel">Channel name (only when creating a new team)</label><input id="channel" name="channel" /></div>
        <button className="btn w-full">Continue</button>
      </form>
    </main>
  );
}
