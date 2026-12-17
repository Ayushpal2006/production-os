"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Asks the server for fresh numbers every 20 minutes, so a TV left on stays right. Shows nothing. */
export function Live() {
  const router = useRouter();
  useEffect(() => {
    // Offline, a refresh would swap the board for the browser's error page.
    const read = setInterval(() => { if (navigator.onLine) router.refresh(); }, 20 * 60_000);
    return () => clearInterval(read);
  }, [router]);
  return null;
}
