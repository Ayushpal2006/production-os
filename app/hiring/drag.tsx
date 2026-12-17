"use client";

import { useEffect, useRef, useTransition } from "react";
import { movePerson } from "../actions";

/** The board with cards you can drag to another stage. With a keyboard or on a phone, the same move is in the candidate's sheet. */
export function Drag({ job, back, className, children }: { job: string; back?: string; className?: string; children: React.ReactNode }) {
  const card = useRef<HTMLElement | null>(null);
  const [busy, start] = useTransition();
  const stageAt = (e: React.DragEvent) => (e.target as HTMLElement).closest<HTMLElement>("[data-stage]");
  const mark = (on?: HTMLElement | null) => document.querySelectorAll<HTMLElement>("[data-stage]").forEach((s) => s.toggleAttribute("data-over", s === on));
  const done = () => { mark(); if (card.current) card.current.style.opacity = ""; card.current = null; };
  // The move is saved or refused: a card that stayed where it was looks normal again.
  useEffect(() => { if (!busy) done(); }, [busy]);

  return (
    <div className={className} aria-busy={busy}
      onDragStart={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
        if (!el || busy) return e.preventDefault();
        card.current = el;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", ""); // Firefox drags nothing without data
      }}
      onDragOver={(e) => { const s = stageAt(e); if (card.current && s) { e.preventDefault(); mark(s); } }}
      onDragEnd={() => { if (!busy) done(); }}
      onDrop={(e) => {
        const el = card.current, to = stageAt(e)?.dataset.stage;
        mark();
        if (!el || !to) return;
        e.preventDefault();
        if (to === el.dataset.from) return;
        if (el.dataset.open && (to === "hired" || to === "rejected") && !confirm("Their assignment is still open. This move closes it. Continue?")) return;
        const f = new FormData();
        for (const [k, v] of Object.entries({ job, id: el.dataset.card!, stage: to, back: back ?? "" })) f.set(k, v);
        el.style.opacity = "0.35";
        start(() => movePerson(f));
      }}>
      {children}
    </div>
  );
}
