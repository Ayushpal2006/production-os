"use client";
import { useEffect, useState } from "react";

/** Red banner for an action that failed. It stays until closed: an error must be read. */
export function Alert({ error }: { error?: string }) {
  const [shut, setShut] = useState<string>();
  if (!error || shut === error) return null;
  return (
    <div role="alert" className="toast toast-bad">
      <span>{error}</span>
      <button type="button" aria-label="Close" onClick={() => setShut(error)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/20 text-base leading-none">×</button>
    </div>
  );
}

/** Green banner after a save. `flash` is "<time>|<text>" from the cookie that run() in actions.ts sets; it leaves after 3 seconds. */
export function Saved({ flash }: { flash?: string }) {
  const [seen, setSeen] = useState<string>();
  useEffect(() => {
    if (!flash) return;
    document.cookie = "tsb_ok=; Max-Age=0; path=/";
    const t = setTimeout(() => setSeen(flash), 3000);
    return () => clearTimeout(t);
  }, [flash]);
  if (!flash || seen === flash) return null;
  return <div role="status" className="toast toast-ok">✓ {flash.slice(flash.indexOf("|") + 1)}</div>;
}
