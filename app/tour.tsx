"use client";

import { useCallback, useEffect, useState } from "react";
import type { Role } from "@/lib/supabase";

const KEY = "tsb-tour-done";
type Stop = { at: string; title: string; text: string };
type Box = { x: number; y: number; w: number; h: number };

const work: Record<Role, string> = {
  pm: "Videos waiting for your check show here. Open one, tick the points, approve or send back.",
  writer: "Videos waiting for your script show here. Open one, paste the link, press Done.",
  presenter: "Videos ready to shoot show here. After the shoot, paste the footage link and press Done.",
  editor: "Videos ready to edit show here. Paste your edit link and press Done.",
  senior_editor: "Videos ready to edit show here. Paste your edit link and press Done.",
  designer: "You get a reminder one day before a video publishes. Open it and paste the thumbnail link.",
  hr: "Tasks for you show here. Open Hiring for roles, candidates and their assignments.",
  lead: "Anything waiting for you shows here. The Board shows the rest.",
};
const stops = (role: Role): Stop[] => [
  { at: "work", title: "Your work", text: work[role] },
  { at: "new", title: "Start a video", text: "Only a title is needed. People and the date can come later." },
  { at: "nav-/board", title: "Board", text: "Where every video is right now, step by step." },
  { at: "nav-/calendar", title: "Calendar", text: "What publishes on which day." },
  { at: "nav-/rejections", title: "Sent back", text: "Work returned with a note on what to fix." },
  { at: "guide", title: "Learn your role", text: "A three-minute game that shows how we want your step done." },
  { at: "settings", title: "Turn on alerts", text: "Phone notifications and calendar invites are switched on here." },
];
// The same control exists twice (top links on a laptop, bottom bar on a phone): take the one that is shown.
const find = (at: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${at}"]`)].find((e) => e.getClientRects().length);

const shade = "fixed z-40 bg-slate-950/60 backdrop-blur-[3px] transition-all duration-300 ease-out motion-reduce:transition-none";

/** First-visit tour: points at one real control at a time and blurs everything else. Skip and Esc always close it. */
export function Tour({ role, force }: { role: Role; force: boolean }) {
  const [list, setList] = useState<Stop[]>([]);
  const [i, setI] = useState(-1);
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    // shortcut: "seen" is remembered per device, so a new phone shows the tour once more; move it to the member row if that annoys people.
    let seen = false;
    try { seen = localStorage.getItem(KEY) === "1"; } catch {}
    Promise.resolve(force || !seen).then((show) => {
      if (!show) return;
      setList(stops(role).filter((s) => find(s.at)));
      setI(0);
    });
  }, [force, role]);

  const close = useCallback(() => { try { localStorage.setItem(KEY, "1"); } catch {} setI(-1); setBox(null); }, []);
  const measure = useCallback(() => {
    const el = list[i] && find(list[i].at);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setBox({ x: Math.max(0, r.left - 6), y: Math.max(0, r.top - 6), w: r.width + 12, h: r.height + 12 });
  }, [i, list]);

  useEffect(() => {
    if (i < 0 || !list[i]) return;
    find(list[i].at)?.scrollIntoView({ block: "center" });
    const frame = requestAnimationFrame(measure);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [i, list, measure, close]);

  if (i < 0 || !box || !list[i]) return null;
  const last = i === list.length - 1;
  const vw = window.innerWidth, vh = window.innerHeight;
  const width = Math.min(340, vw - 24);
  const left = Math.min(Math.max(12, box.x + box.w / 2 - width / 2), vw - width - 12);
  const below = box.y + box.h / 2 < vh / 2;
  const arrow = Math.min(Math.max(18, box.x + box.w / 2 - left - 7), width - 32);

  return (
    <>
      <div className={shade} style={{ top: 0, left: 0, right: 0, height: box.y }} />
      <div className={shade} style={{ top: box.y + box.h, left: 0, right: 0, bottom: 0 }} />
      <div className={shade} style={{ top: box.y, left: 0, width: box.x, height: box.h }} />
      <div className={shade} style={{ top: box.y, left: box.x + box.w, right: 0, height: box.h }} />
      {/* The frame also stops clicks on the control while it is being explained. */}
      <div className="fixed z-40 rounded-2xl ring-2 ring-white transition-all duration-300 ease-out motion-reduce:transition-none" style={{ top: box.y, left: box.x, width: box.w, height: box.h }} />

      <div role="dialog" aria-modal="true" aria-labelledby="tour-title"
        className="fixed z-50 rounded-2xl bg-white p-4 shadow-2xl transition-all duration-300 ease-out motion-reduce:transition-none"
        style={{ left, width, ...(below ? { top: box.y + box.h + 14 } : { bottom: vh - box.y + 14 }) }}>
        <span aria-hidden className="absolute h-3.5 w-3.5 rotate-45 bg-white" style={{ left: arrow, ...(below ? { top: -6 } : { bottom: -6 }) }} />
        <div className="flex items-center justify-between gap-3">
          <h2 id="tour-title" className="text-base">{list[i].title}</h2>
          <p className="text-xs font-bold text-slate-400" aria-label={`Step ${i + 1} of ${list.length}`}>{i + 1}/{list.length}</p>
        </div>
        <p className="mt-1 text-sm text-slate-700" aria-live="polite">{list[i].text}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" onClick={close} className="py-2 text-sm font-semibold text-slate-500 underline">Skip</button>
          <div className="flex gap-2">
            {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="btn-plain min-h-10 px-4 py-2 text-sm">Back</button>}
            <button key={i} type="button" onClick={() => (last ? close() : setI(i + 1))} className="btn min-h-10 px-5 py-2 text-sm" autoFocus>{last ? "Done" : "Next"}</button>
          </div>
        </div>
      </div>
    </>
  );
}
