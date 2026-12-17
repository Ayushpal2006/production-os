"use client";
import { useState } from "react";

/** Copies a candidate's private link. */
export function Copy({ text, label, className }: { text: string; label: string; className?: string }) {
  const [said, setSaid] = useState("Copy link");
  return (
    <button type="button" aria-label={`${said}: ${label}`} className={className}
      onClick={() => navigator.clipboard.writeText(text).then(() => setSaid("Copied"), () => setSaid("Could not copy"))}>
      <span aria-live="polite">{said}</span>
    </button>
  );
}
