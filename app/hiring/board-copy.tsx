"use client";
import { useState } from "react";

/** A full address and a button that copies it. */
export function CopyLink({ url, what }: { url: string; what: string }) {
  const [said, setSaid] = useState("Copy link");
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 pl-3.5 text-sm">
      {/* One tap selects the whole address, for a browser that refuses to copy. */}
      <span className="min-w-0 flex-1 truncate select-all">{url}</span>
      <button type="button" aria-label={`${said}: ${what}`} className="btn min-h-10 shrink-0 px-4 py-2 text-sm"
        onClick={() => navigator.clipboard.writeText(url).then(() => setSaid("Copied"), () => setSaid("Select and copy"))}>
        <span aria-live="polite">{said}</span>
      </button>
    </div>
  );
}
