/** Shown the moment a link is clicked, while the page's data loads. */
export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" aria-busy="true" aria-label="Loading">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.png" alt="" width={64} height={64} className="logo-busy rounded-2xl" />
    </div>
  );
}
