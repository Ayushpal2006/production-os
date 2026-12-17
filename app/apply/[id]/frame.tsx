/** The look of the two pages a candidate opens without signing in: /apply and /assignment. */
export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="fixed inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_100%_0%,#fde9a9,transparent_70%),radial-gradient(50rem_40rem_at_0%_100%,#fdf0c4,transparent_70%)]" />
      <main className="mx-auto max-w-2xl px-4 pt-6 pb-16 sm:pt-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <p className="flex items-center gap-2.5 font-display text-xl font-semibold"><img src="/icon.png" alt="" width={40} height={40} className="logo rounded-xl" />The Skilled Brains</p>
        {children}
      </main>
    </>
  );
}
