"use client";

/** The + on a day. It opens the month's one "Plan a video" window and puts this day in it, so the page does not carry a form for every day. */
export function PlanDay({ day, label }: { day: string; label: string }) {
  const fill = () => {
    const box = document.getElementById("new-day");
    box!.querySelector<HTMLInputElement>("input[name=planned]")!.value = day;
    box!.querySelector("#new-day-name")!.textContent = label;
  };
  return <button type="button" popoverTarget="new-day" onClick={fill} aria-label={`Plan a video on ${label}`} className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full text-base leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-900">+</button>;
}
