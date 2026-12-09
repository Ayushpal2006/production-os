/** Shown the moment a link is clicked, while the page's data loads: grey shapes where the bar, title and cards will be. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="glass sticky top-0 border-b border-slate-200"><div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3"><div className="skel h-9 w-9 rounded-xl" /><div className="skel h-8 w-64 max-w-[50vw] rounded-full" /></div></div>
      <div className="mx-auto max-w-6xl px-4 pt-6">
        <div className="skel h-11 w-56" />
        <div className="skel mt-3 h-4 w-40" />
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skel h-24" />)}</div>
      </div>
    </div>
  );
}
