"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** The clock in India time. It also asks the server for fresh numbers every 20 minutes, so a TV left on stays right. */
export function Live() {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000);
    // Offline, a refresh would swap the board for the browser's error page.
    const read = setInterval(() => { if (navigator.onLine) router.refresh(); }, 20 * 60_000);
    return () => { clearInterval(tick); clearInterval(read); };
  }, [router]);
  return (
    <p className="flex items-center gap-2 text-xs font-bold text-white/60">
      <span aria-hidden className="h-2 w-2 rounded-full bg-[#00d579]" />India time
      <time suppressHydrationWarning className="min-w-[4.6em] text-xl text-white tabular-nums">{now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" })}</time>
    </p>
  );
}
