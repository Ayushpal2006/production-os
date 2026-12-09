"use client"; // error screens must run in the browser

/** Shown when a page fails to load. "Try again" fetches the page once more. */
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.png" alt="" width={56} height={56} className="rounded-2xl" />
      <h1 className="mt-6 text-3xl sm:text-3xl">This page did not load</h1>
      <p className="muted mt-2">Your work is safe. Check your internet and try again.</p>
      <button type="button" onClick={() => retry()} className="btn mt-6">Try again</button>
      {/* A plain link on purpose: a full reload clears whatever broke. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="mt-3 text-sm font-semibold text-slate-600 underline">Back to My work</a>
    </div>
  );
}
