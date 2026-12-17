"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Line icons drawn on a 24-unit grid; they take the colour of the text around them.
const links = [
  ["/", "My work", <><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 4.5-5.5" /></>],
  ["/board", "Board", <><path d="M6 5v11" /><path d="M12 5v6" /><path d="M18 5v14" /></>],
  ["/calendar", "Calendar", <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M8 2v4M16 2v4M3 10h18" /></>],
  ["/rejections", "Sent back", <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>],
  ["/team", "Team", <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></>],
] as const;

/** Top links on a laptop. With `bar`, the thumb-reach tab bar at the bottom of a phone. */
export function Nav({ bar }: { bar?: boolean }) {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  if (!bar) return (
    <div className="hidden gap-1 sm:flex">
      {[...links, ["/leaderboard", "Leaderboard"] as const].map(([href, label]) => (
        <Link key={href} href={href} prefetch data-tour={`nav-${href}`} aria-current={on(href) ? "page" : undefined}
          className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${on(href) ? "bg-indigo-100 text-indigo-800" : "text-slate-600 hover:bg-slate-100"}`}>
          {label}
        </Link>
      ))}
    </div>
  );
  return (
    <nav aria-label="Tabs" className="glass fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 pb-[env(safe-area-inset-bottom)] sm:hidden">
      {links.map(([href, label, icon]) => (
        <Link key={href} href={href} prefetch data-tour={`nav-${href}`} aria-current={on(href) ? "page" : undefined}
          className={`flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-semibold transition-transform active:scale-90 ${on(href) ? "text-indigo-700" : "text-slate-500"}`}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={on(href) ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icon}</svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
