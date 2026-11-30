import { signInEmail, signInGoogle } from "../actions";
import { Alert } from "../ui";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error, sent } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <div className="card p-7">
        <img src="/icon.png" alt="The Skilled Brains" width={56} height={56} className="logo mb-5 rounded-2xl" />
        <h1 className="text-2xl whitespace-nowrap sm:text-3xl">Production OS</h1>
        <p className="muted mt-1">Sign in with the email your manager added.</p>
        <Alert error={typeof error === "string" ? error : undefined} />
        {sent && <p className="my-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">Check your email and tap the sign-in link.</p>}
        <form action={signInGoogle} className="mt-6">
          <button className="btn w-full">Continue with Google</button>
        </form>
        <p className="muted my-4 text-center">or</p>
        <form action={signInEmail} className="space-y-3">
          <div><label htmlFor="email">Your email</label><input id="email" name="email" type="email" required autoComplete="email" /></div>
          <button className="btn-plain w-full">Email me a sign-in link</button>
        </form>
      </div>
      <p className="muted mt-4 text-center"><a href="/privacy" className="underline">Privacy</a></p>
    </main>
  );
}
