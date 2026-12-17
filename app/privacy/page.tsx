export const metadata = { title: "Privacy: TSB Studio" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1>Privacy</h1>
      <p className="muted mt-1">TSB Studio is an internal tool for video production teams. Last updated 17 December 2026.</p>
      <div className="card mt-6 space-y-4 text-sm leading-relaxed">
        <section>
          <h2>What we store</h2>
          <p className="mt-1">
            Your name, your email address and your role on the team, entered by your project manager. When you sign in with Google we
            receive your name, email address and profile picture link from Google, and use only the email address, to match you to your team.
          </p>
          <p className="mt-1">
            The work you record in the tool: videos, links you paste, checklist hand-overs, corrections sent back, dates and edit minutes,
            each with the time and the person who did it.
          </p>
        </section>
        <section>
          <h2>Who can see it</h2>
          <p className="mt-1">
            Only members of your own team. Records of work sent back for a fix are visible to the person concerned, the person who raised
            it, the project manager and co-founders.
          </p>
        </section>
        <section>
          <h2>If you apply to work with us</h2>
          <p className="mt-1">
            We store what you send: your name, email address, phone number, links to your CV and work, your answers, your assignment and our
            review of it. Only the project manager, the founders and HR see it. We use it only for hiring, and may keep it to ask you about
            another role later. To have it deleted, reply to the email you got from us, or write to the person who sent you the link.
          </p>
        </section>
        <section>
          <h2>What we do not do</h2>
          <p className="mt-1">We do not sell or share your data, show adverts, or read your Google Drive, Gmail or any other Google data.</p>
        </section>
        <section>
          <h2>Where it is kept</h2>
          <p className="mt-1">In a database hosted by Supabase and a website hosted by Vercel. A small cookie keeps you signed in.</p>
        </section>
        <section>
          <h2>Removing your data</h2>
          <p className="mt-1">Ask your project manager. They can remove you from the team, and can ask for your records to be deleted.</p>
        </section>
      </div>
      <p className="mt-6"><a href="/login" className="font-semibold text-indigo-700 underline">Back to sign in</a></p>
    </main>
  );
}
