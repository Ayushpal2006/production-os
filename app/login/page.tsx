import { signInEmail, signInGoogle } from "../actions";
import { Alert } from "../ui";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error, sent } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-bold">Production OS</h1>
      <p className="mt-1 text-stone-600">Sign in with the email your manager added.</p>
      <Alert error={typeof error === "string" ? error : undefined} />
      {sent && <p className="my-4 rounded-md bg-emerald-50 px-3 py-2 text-sm">Check your email for the sign-in link.</p>}
      <form action={signInGoogle} className="mt-6">
        <button className="btn w-full">Continue with Google</button>
      </form>
      <form action={signInEmail} className="mt-6 space-y-2">
        <label htmlFor="email">Or get a sign-in link by email</label>
        <input id="email" name="email" type="email" required autoComplete="email" />
        <button className="btn-plain w-full">Email me a link</button>
      </form>
    </main>
  );
}
