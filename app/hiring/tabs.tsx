"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [["/hiring", "Candidates"], ["/hiring/review", "Review work"], ["/hiring/more", "More"]] as const;

/** The hiring screens. The bank, the numbers and a role's settings belong to More. */
export function Tabs({ waiting }: { waiting: number }) {
  const path = usePathname();
  const on = path === "/hiring" || path === "/hiring/review" ? path : "/hiring/more";
  return (
    <nav aria-label="Hiring" className="flex gap-1 rounded-full bg-slate-900/5 p-1">
      {tabs.map(([href, name]) => (
        <Link key={href} href={href} prefetch aria-current={on === href ? "page" : undefined}
          className={`flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-bold whitespace-nowrap transition-colors sm:px-4 ${on === href ? "bg-indigo-600 text-white" : "text-slate-700 hover:bg-white/70"}`}>
          {name}
          {href === "/hiring/review" && !!waiting && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] text-white">{waiting}<span className="sr-only"> waiting</span></span>}
        </Link>
      ))}
    </nav>
  );
}
