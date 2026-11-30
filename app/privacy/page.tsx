export const metadata = { title: "Privacy: Production OS" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1>Privacy</h1>
      <p className="muted mt-1">Production OS is an internal tool for video production teams. Last updated 30 November 2026.</p>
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
