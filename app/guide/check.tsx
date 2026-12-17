"use client";

import Link from "next/link";
import { useState } from "react";
import type { Check } from "@/lib/guide";
import { guideDone, guideStep } from "../actions";
import { Icon } from "./line-icon";

const colours = ["#00d579", "#012816", "#f5cd6e", "#00b868", "#f08a5d"];
const Confetti = () => (
  <div aria-hidden className="confetti pointer-events-none fixed inset-0 z-50 overflow-hidden">
    {Array.from({ length: 44 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colours[i % 5], animationDelay: `${((i * 29) % 13) * 50}ms`, "--x": `${((i * 53) % 160) - 80}px`, "--r": `${(i * 97) % 720}deg` } as React.CSSProperties} />
    ))}
  </div>
);

/** The quick check under a module. A wrong answer can be tried again; the right one saves the module (own role only) and shows the way on. */
export function QuickCheck({ guide, module, n, check, save, last, done, next }: {
  guide: string; module: string; n: string; check: Check; save: boolean; last: boolean; done: boolean; next: { href: string; label: string };
}) {
  const [wrong, setWrong] = useState<number[]>([]);
  const [state, setState] = useState<"open" | "saving" | "failed" | "right">("open");
  const [party, setParty] = useState(false);
  const right = state === "right";

  const pick = async (i: number) => {
    if (right || state === "saving" || wrong.includes(i)) return;
    if (i !== check.right) return setWrong([...wrong, i]);
    if (save) {
      setState("saving");
      if (!(await guideStep(guide, module, wrong.length).catch(() => false))) return setState("failed");
      if (last) await guideDone().catch(() => {});
    }
    setState("right");
    setParty(true);
    setTimeout(() => setParty(false), 3500);
  };

  return (
    <section className="card" aria-labelledby="quick-check">
      <p className="text-xs font-bold text-indigo-700">Quick check</p>
      <h2 id="quick-check" className="mt-1">{check.q}</h2>
      <div className="mt-4 grid gap-2.5">
        {check.options.map((o, i) => {
          const good = right && i === check.right, bad = wrong.includes(i);
          return (
            <button key={o} type="button" aria-disabled={right || bad || state === "saving"} onClick={() => pick(i)}
              className={`flex min-h-12 items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left text-sm font-semibold transition-colors ${good ? "border-emerald-600 bg-emerald-50" : bad ? "border-red-300 bg-red-50 text-slate-600" : right ? "border-slate-200 text-slate-500" : "cursor-pointer border-slate-200 bg-white hover:border-indigo-500 hover:bg-indigo-50"}`}>
              <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs">{"ABCD"[i]}</span>
              <span className="flex-1">{o}</span>
              {good && <Icon name="check" size={20} />}{bad && <span className="text-xs text-red-700">Not this one</span>}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="text-sm">
        {right ? <p className="mt-4 rounded-2xl bg-indigo-50 px-4 py-3"><b>Right.</b> {check.why}</p>
          : state === "saving" ? <p className="mt-4">Saving…</p>
          : state === "failed" ? <p className="mt-4 font-semibold text-red-700">That is right, but it was not saved. Check your connection and press it again.</p>
          : !!wrong.length && <p className="mt-4">Not quite. Look at the cards above and try again.</p>}
      </div>
      {(right || done || !save) && <Link href={next.href} className="btn mt-5 w-full sm:w-auto">{next.label}</Link>}
      {party && <><Confetti /><div role="status" className="toast toast-ok"><Icon name="check" size={18} />{save ? `Module ${n} complete` : "Right answer"}</div></>}
    </section>
  );
}
