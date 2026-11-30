/** Shown the moment a link is clicked, while the page's data loads. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 pt-20" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-40 rounded bg-slate-200" />
      <div className="mt-3 h-4 w-72 rounded bg-slate-200" />
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-slate-200" />)}
      </div>
    </div>
  );
}
