/** Shown the moment a link is pressed, until the page is ready. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto max-w-6xl animate-pulse px-4 pt-4 motion-reduce:animate-none">
      <div className="h-10 w-44 rounded-xl bg-slate-200" />
      <div className="mt-10 h-9 w-56 rounded-xl bg-slate-200" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-32 rounded-3xl bg-slate-100" />)}</div>
    </div>
  );
}
