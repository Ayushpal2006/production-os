import Link from "next/link";
import { redirect } from "next/navigation";
import { hirer, session } from "@/lib/supabase";
import { Tabs } from "./tabs";

/** Hiring is a full-screen tool of its own: its own screens, no page margins. Each page checks the role again, as a layout is not run on every click. */
export default async function HiringLayout({ children }: LayoutProps<"/hiring">) {
  const { sb, me } = await session();
  if (!hirer(me)) redirect("/");
  const { count } = await sb.from("hire_tests").select("id", { count: "exact", head: true }).eq("status", "handed");
  return (
    <>
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 pt-4 lg:px-8">
        <Link href="/hiring" className="flex items-center gap-2.5 font-display text-xl font-semibold"><img src="/icon.png" alt="" width={36} height={36} className="logo rounded-xl" />TSB Hire</Link>
        <Tabs waiting={count ?? 0} />
        <Link href="/" className="ml-auto text-sm font-bold text-slate-600 underline hover:text-slate-900">Back to TSB Studio</Link>
      </header>
      <main className="px-4 pt-4 pb-6 lg:px-8">{children}</main>
    </>
  );
}
