import { Go } from "../go";
import { signInEmail, signInGoogle } from "../actions";
import { Alert } from "../ui";

const points = [
  ["See your work", "Open the studio and the videos waiting for you are right there."],
  ["Paste the link, press Done", "No long forms. One link, one button, and it moves to the next person."],
  ["Nothing gets lost", "Every script, shoot and edit has one owner and one place."],
];

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error, sent } = await searchParams;
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-indigo-600 p-12 text-white lg:flex">
        <div className="flex items-center gap-3 font-display text-xl font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="" width={44} height={44} className="logo rounded-xl" />TSB Studio
        </div>
        <div>
          <p className="font-display text-5xl leading-[1.05] font-semibold">Every video,<br />from script<br />to <span className="text-indigo-400">published.</span></p>
          <ul className="mt-10 space-y-5">
            {points.map(([t, d]) => (
              <li key={t} className="flex gap-4">
                <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-400" />
                <span><b className="block">{t}</b><span className="text-sm text-white/70">{d}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/60">The Skilled Brains</p>
      </section>

      <section className="flex flex-col items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="TSB Studio" width={56} height={56} className="logo mb-8 rounded-2xl lg:hidden" />
          <h1 className="text-4xl sm:text-4xl">Welcome</h1>
          <p className="mt-2 text-slate-600">Sign in to TSB Studio with your Google account.</p>
          <Alert error={typeof error === "string" ? error : undefined} />
          {sent && <p className="my-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">Check your email and tap the sign-in link.</p>}

          <form action={signInGoogle} className="mt-8">
            <Go className="flex min-h-14 w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-6 text-base font-bold shadow-sm hover:bg-slate-50">
              <svg aria-hidden width="20" height="20" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              Continue with Google
            </Go>
          </form>

          <details className="mt-6">
            <summary className="cursor-pointer text-center text-sm font-bold text-slate-600">No Google account? Use an email link</summary>
            <form action={signInEmail} className="mt-4 space-y-3">
              <div><label htmlFor="email">Your email</label><input id="email" name="email" type="email" required autoComplete="email" /></div>
              <Go className="btn-plain w-full">Email me a sign-in link</Go>
            </form>
          </details>

          <p className="muted mt-10 text-center">
            First time here? Sign in, and your project manager will let you in. <a href="/privacy" className="underline">Privacy</a>
          </p>
        </div>
      </section>
    </main>
  );
}
