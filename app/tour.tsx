"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Role } from "@/lib/supabase";

const KEY = "tsb-tour-done";
const yourStep: Record<Role, string> = {
  pm: "Open a video to check it. Tick the points, then press Approve. If something is wrong, write what is wrong and send it back.",
  writer: "Open the video, paste your script link and press Done. It goes to the project manager for a check.",
  presenter: "After the shoot, open the video, paste the footage folder link and press Done. The editor gets it straight away.",
  editor: "Open the video, paste the link of your edit and press Done. It goes for the final review.",
  senior_editor: "Open the video, paste the link of your edit and press Done. It goes for the final review.",
  designer: "You get a reminder one day before a video publishes. Open the video and paste the thumbnail link.",
  lead: "The Board shows where every video is. The Scorecard shows where the process is slow.",
};

/** First-visit walkthrough: four short cards, Skip on every one. Settings can show it again. */
export function Tour({ role, force }: { role: Role; force: boolean }) {
  const [step, setStep] = useState(-1);
  useEffect(() => {
    // shortcut: "seen" is remembered per device, so a new phone shows the tour once more; move it to the member row if that annoys people.
    let seen = false;
    try { seen = localStorage.getItem(KEY) === "1"; } catch {}
    Promise.resolve(force || !seen).then((show) => show && setStep(0));
  }, [force]);
  if (step < 0) return null;

  const cards = [
    ["Welcome to TSB Studio", "Every video moves through a few steps, from script to published. This page, My work, shows only what is waiting for you."],
    ["Your step", yourStep[role]],
    ["If work comes back", "Sometimes a video is sent back with a note saying what to fix. It shows here in red. Fix it, then press Done again."],
    ["Do not miss your turn", "Turn on phone notifications in Settings, and add TSB Studio to your Home screen so it opens like an app."],
  ];
  const close = () => { try { localStorage.setItem(KEY, "1"); } catch {} setStep(-1); };
  const last = step === cards.length - 1;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="tour-title" className="fixed inset-0 z-30 grid place-items-end bg-black/50 p-4 sm:place-items-center">
      <div className="card w-full max-w-md">
        <p className="text-xs font-bold text-slate-500">{step + 1} of {cards.length}</p>
        <h2 id="tour-title" className="mt-1">{cards[step][0]}</h2>
        <p className="mt-2 text-sm text-slate-700">{cards[step][1]}</p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button type="button" onClick={close} className="py-3 text-sm font-semibold text-slate-500 underline">{last ? "Close" : "Skip"}</button>
          {last
            ? <Link href="/settings" onClick={close} className="btn">Open Settings</Link>
            : <button type="button" onClick={() => setStep(step + 1)} className="btn" autoFocus>Next</button>}
        </div>
      </div>
    </div>
  );
}
