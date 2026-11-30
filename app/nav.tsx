"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/", "My work"],
  ["/board", "Board"],
  ["/calendar", "Calendar"],
  ["/rejections", "Sent back"],
  ["/team", "Team"],
] as const;

/** Top links on a laptop, a thumb-reach bar at the bottom on a phone. */
export function Nav() {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <div className="hidden gap-1 sm:flex">
        {links.map(([href, label]) => (
          <Link key={href} href={href} data-tour={`nav-${href}`} aria-current={on(href) ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-bold ${on(href) ? "bg-indigo-100 text-indigo-800" : "text-slate-600 hover:bg-slate-100"}`}>
            {label}
          </Link>
        ))}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {links.map(([href, label]) => (
          <Link key={href} href={href} data-tour={`nav-${href}`} aria-current={on(href) ? "page" : undefined}
            className={`py-3 text-center text-xs font-semibold ${on(href) ? "text-indigo-700" : "text-slate-500"}`}>
            {label}
          </Link>
        ))}
      </div>
    </>
  );
}
