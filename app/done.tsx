"use client";

import { useOptimistic } from "react";
import { doneTask } from "./actions";
import { Go } from "./go";

/** Finishes a task. Its row hides at once (`has-data-gone`) and comes back if the save is refused. */
export function Done({ id }: { id: string }) {
  const [gone, go] = useOptimistic(false);
  return (
    <form action={async (f) => { go(true); await doneTask(f); }} data-gone={gone || undefined}>
      <input type="hidden" name="id" value={id} /><Go className="btn-plain min-h-10 px-4 py-2 text-sm">Done</Go>
    </form>
  );
}
