import type { IconName } from "@/lib/guide";

// Line icons on a 24-unit grid, drawn like the ones in app/nav.tsx.
const draw: Record<IconName, React.ReactNode> = {
  flag: <path d="M5 21V4h11l-2 4 2 4H5" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  play: <><rect x="3" y="5" width="18" height="14" rx="4" /><path d="m10.5 9.5 4 2.5-4 2.5z" /></>,
  text: <path d="M5 7V5h14v2M12 5v14M9 19h6" />,
  shield: <><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  send: <path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />,
  back: <path d="M9 14 4 9l5-5M4 9h10.500a5.5 5.5 0 0 1 0 11H11" />,
  camera: <><rect x="2.5" y="6" width="13" height="12" rx="3" /><path d="m15.5 11 6-3v8l-6-3" /></>,
  sound: <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3" />,
  folder: <path d="M3 8a3 3 0 0 1 3-3h3l2.5 3H18a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" />,
  note: <path d="M4 20l1-4L16 5l3 3L8 19zM13.5 7.500l3 3" />,
  film: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M8 4v16M16 4v16M3 12h18" /></>,
  music: <><path d="M9 18V6l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>,
  export: <path d="M12 15V3M8 7l4-4 4 4M4 14v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4" />,
  image: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="m4 18 5.5-4.5 3 2.5 3.5-3.5 5 4.5" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  check: <path d="m5 12.5 4.5 4.500L19 7.5" />,
  star: <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.100L12 16.800l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" />,
};

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className ?? ""}`}>{draw[name]}</svg>;
}
