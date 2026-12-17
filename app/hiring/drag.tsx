"use client";

import { startTransition, useOptimistic, useRef } from "react";
import { stageName, type HireStage } from "@/lib/hiring";
import { movePerson } from "../actions";

const dot: Record<HireStage, string> = { applied: "bg-slate-400", screen: "bg-sky-500", assignment: "bg-amber-500", interview: "bg-violet-500", offer: "bg-pink-500", hired: "bg-indigo-500", rejected: "bg-red-400" };
const still: Record<string, HireStage> = {}; // nobody is on the way

type Props = { back: string; short?: boolean; stages: { s: HireStage; total: number }[]; cards: { id: string; stage: HireStage; open: boolean; card: React.ReactNode }[] };

/**
 * The board. A card moves the moment it is dropped, or a stage is pressed in its details; the save follows behind it.
 * When the save is refused, the card goes back and the page says why.
 */
export function Board({ back, short, stages, cards }: Props) {
  const held = useRef<string>(undefined);
  const [moved, show] = useOptimistic(still, (m, to: Record<string, HireStage>) => ({ ...m, ...to }));
  const now = cards.map((c) => ({ ...c, at: moved[c.id] ?? c.stage }));
  const stageAt = (e: React.DragEvent) => (e.target as HTMLElement).closest<HTMLElement>("[data-stage]");
  const mark = (on?: HTMLElement | null) => document.querySelectorAll<HTMLElement>("[data-stage]").forEach((s) => s.toggleAttribute("data-over", s === on));

  const move = (id: string, to: HireStage) => {
    const c = now.find((x) => x.id === id);
    if (!c || c.at === to) return;
    if (c.open && (to === "hired" || to === "rejected") && !confirm("Their assignment is still open. This move closes it. Continue?")) return;
    const f = new FormData();
    for (const [k, v] of Object.entries({ id, stage: to, back })) f.set(k, v);
    startTransition(async () => { show({ [id]: to }); await movePerson(f); });
  };

  return (
    // Below a wide screen the columns slide sideways; on a wide one they fill the window and each scrolls by itself.
    <div className={`flex snap-x items-start gap-3 overflow-x-auto pb-3 max-xl:-mx-4 max-xl:scroll-px-4 max-xl:px-4 max-xl:lg:-mx-8 max-xl:lg:scroll-px-8 max-xl:lg:px-8 xl:grid xl:min-h-96 xl:grid-cols-7 xl:items-stretch xl:pb-0 ${short ? "xl:h-[calc(100dvh-14rem)]" : "xl:h-[calc(100dvh-10.5rem)]"}`}
      onDragStart={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
        if (!el) return e.preventDefault();
        held.current = el.dataset.card;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", ""); // Firefox drags nothing without data
      }}
      onDragOver={(e) => { const s = stageAt(e); if (held.current && s) { e.preventDefault(); mark(s); } }}
      onDragEnd={() => { mark(); held.current = undefined; }}
      onDrop={(e) => {
        const to = stageAt(e)?.dataset.stage as HireStage | undefined;
        mark();
        if (!held.current || !to) return;
        e.preventDefault();
        move(held.current, to);
      }}
      onSubmitCapture={(e) => {
        const form = e.target as HTMLFormElement;
        if (form.dataset.move === undefined) return;
        e.preventDefault();
        form.closest<HTMLElement>("[popover]")?.hidePopover();
        move(form.dataset.move, ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value as HireStage);
      }}>
      {stages.map(({ s, total }) => {
        const here = now.filter((c) => c.at === s);
        const count = total + here.length - cards.filter((c) => c.stage === s).length; // the total also counts the other pages
        return (
          <section key={s} aria-label={stageName[s]} data-stage={s} className="flex w-64 shrink-0 snap-start flex-col rounded-2xl bg-slate-100 outline-2 -outline-offset-2 outline-transparent transition-colors data-over:bg-indigo-50 data-over:outline-indigo-400 xl:w-auto xl:min-w-0">
            <h2 className="flex items-center gap-2 px-3.5 py-3 font-sans text-sm! font-bold"><span aria-hidden className={`h-2 w-2 rounded-full ${dot[s]}`} />{stageName[s]}<span className="ml-auto font-medium text-slate-500">{count}</span></h2>
            <ul className="min-h-0 flex-1 space-y-2 px-2 pb-2 xl:overflow-y-auto">
              {here.map((c) => <li key={c.id} className="min-w-0">{c.card}</li>)}
              {!count && <li className="py-6 text-center text-xs text-slate-500">Nobody here</li>}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
