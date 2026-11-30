"use client";

import Link from "next/link";
import { useState } from "react";
import { worked, type Guide } from "@/lib/guide";

const List = ({ items, mark }: { items: string[]; mark: string }) => (
  <ul className="mt-3 space-y-2">
    {items.map((t) => <li key={t} className="flex gap-2 text-sm"><span aria-hidden className="font-bold">{mark}</span><span>{t}</span></li>)}
  </ul>
);

/** One role's guide as a short game: four levels to read, then a quiz. Skip is always there. */
export function Game({ role, g }: { role: string; g: Guide }) {
  const key = `tsb-guide-${role}`;
  const [level, setLevel] = useState(0);
  const [q, setQ] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const levels = ["Your job", "How we want it", "Videos that worked", "How we decide", "Quick check"];
  const done = level >= levels.length;
  const quiz = g.quiz[q];

  const pick = (i: number) => { if (picked === null) { setPicked(i); if (i === quiz.right) setScore(score + 1); } };
  const nextQuestion = () => {
    setPicked(null);
    if (q + 1 < g.quiz.length) return setQ(q + 1);
    // shortcut: "finished" is remembered per device only; move it to the member row when the project manager needs to see who finished.
    try { localStorage.setItem(key, "1"); } catch {}
    setLevel(levels.length);
  };

  if (done) return (
    <section className="card mt-6 text-center">
      <p aria-hidden className="text-4xl">{"★".repeat(score)}{"☆".repeat(g.quiz.length - score)}</p>
      <h2 className="mt-2">You are ready</h2>
      <p className="mt-1 text-sm text-slate-700">{score} of {g.quiz.length} right. {score === g.quiz.length ? "Perfect." : "Play again any time to get them all."}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn">Open My work</Link>
        <button type="button" className="btn-plain" onClick={() => { setLevel(0); setQ(0); setScore(0); }}>Play again</button>
      </div>
    </section>
  );

  return (
    <section className="card mt-6">
      <div className="flex items-center gap-1.5" role="img" aria-label={`Level ${level + 1} of ${levels.length}`}>
        {levels.map((l, i) => <span key={l} className={`h-2 flex-1 rounded-full ${i <= level ? "bg-indigo-600" : "bg-slate-200"}`} />)}
      </div>
      <p className="mt-3 text-xs font-bold text-slate-500">Level {level + 1} of {levels.length}</p>
      <h2 className="mt-1">{levels[level]}</h2>

      {level === 0 && (
        <>
          <p className="mt-2 text-base font-semibold">{g.job}</p>
          <dl className="mt-3 space-y-2 text-sm">
            {[["You get", g.get], ["You hand over", g.give], ["Finished by", g.due]].map(([k, v]) => (
              <div key={k}><dt className="text-xs font-bold text-slate-500">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </>
      )}
      {level === 1 && <List items={g.rules} mark="→" />}
      {level === 2 && (
        <>
          <p className="muted mt-2">Three of our long videos that did well. Watch the first 30 seconds of each.</p>
          <ul className="mt-3 space-y-3">
            {worked.map((w) => (
              <li key={w.url} className="rounded-2xl border border-slate-200 p-3 text-sm">
                <a className="font-bold text-indigo-700 underline" href={w.url} target="_blank" rel="noreferrer">{w.title}</a>
                <p className="text-xs font-semibold text-slate-500">About {w.views} views (4 Nov 2026)</p>
                <p className="mt-1">{w.notice}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      {level === 3 && (
        <>
          <p className="mt-3 text-sm font-bold">It passes when</p>
          <List items={g.passes} mark="✓" />
          <p className="mt-4 text-sm font-bold">It is sent back for</p>
          <List items={g.sentBack} mark="✕" />
          <p className="muted mt-3">Sent back is not a punishment. The note says what to fix.</p>
        </>
      )}
      {level === 4 && (
        <div aria-live="polite">
          <p className="mt-2 text-xs font-bold text-slate-500">Question {q + 1} of {g.quiz.length}</p>
          <p className="mt-1 text-base font-semibold">{quiz.q}</p>
          <div className="mt-3 grid gap-2">
            {quiz.options.map((o, i) => {
              const state = picked === null ? "border-slate-300 bg-white" : i === quiz.right ? "border-emerald-600 bg-emerald-50" : i === picked ? "border-red-500 bg-red-50" : "border-slate-200 bg-white opacity-60";
              return <button key={o} type="button" disabled={picked !== null} onClick={() => pick(i)} className={`min-h-12 rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold ${state}`}>{o}</button>;
            })}
          </div>
          {picked !== null && <p className="mt-3 text-sm"><b>{picked === quiz.right ? "Right. " : "Not quite. "}</b>{quiz.why}</p>}
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-3">
        <Link href="/" className="py-3 text-sm font-semibold text-slate-500 underline">Skip</Link>
        <div className="flex gap-2">
          {level > 0 && level < 4 && <button type="button" className="btn-plain" onClick={() => setLevel(level - 1)}>Back</button>}
          {level < 4 && <button type="button" className="btn" onClick={() => setLevel(level + 1)}>{level === 3 ? "Start the quiz" : "Next"}</button>}
          {level === 4 && picked !== null && <button type="button" className="btn" onClick={nextQuestion}>{q + 1 < g.quiz.length ? "Next question" : "Finish"}</button>}
        </div>
      </div>
    </section>
  );
}
