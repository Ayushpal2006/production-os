"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

type Option = { value: string; name: string };

/** Search, role and where from. The board follows at once; there is no button to press. */
export function Filters({ find, role, from, roles, origins }: { find: string; role: string; from: string; roles: Option[]; origins: Option[][] }) {
  const form = useRef<HTMLFormElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), router = useRouter();
  const [busy, start] = useTransition();
  const show = (wait = 0) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!form.current) return;
      const q = new URLSearchParams([...new FormData(form.current)].flatMap(([k, v]) => (String(v).trim() ? [[k, String(v)]] : [])));
      start(() => router.replace(`/hiring${q.size ? `?${q}` : ""}`, { scroll: false }));
    }, wait);
  };
  const set = (v: Record<string, string>) => {
    for (const el of form.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]") ?? []) if (el !== document.activeElement || !v[el.name]) el.value = v[el.name];
  };
  // The address can change without this form, for example with the Candidates tab.
  useEffect(() => { if (!timer.current || !busy) set({ find, role, from }); }, [find, role, from]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);
  const list = (o: Option[]) => o.map((x) => <option key={x.value} value={x.value}>{x.name}</option>);
  const look = "min-h-11 py-2 text-sm";

  return (
    <form ref={form} role="search" aria-busy={busy} onSubmit={(e) => { e.preventDefault(); show(); }} className="grid min-w-0 flex-1 grid-cols-2 gap-2 max-sm:basis-full sm:flex sm:items-center">
      <input name="find" type="search" aria-label="Search by name, phone or email" placeholder="Search a name" defaultValue={find} onChange={() => show(300)} className={`${look} max-sm:col-span-2 sm:max-w-60`} />
      <select name="role" aria-label="Role" defaultValue={role} onChange={() => show()} className={`${look} sm:w-auto sm:max-w-56`}><option value="">All roles</option>{list(roles)}</select>
      <select name="from" aria-label="Came from" defaultValue={from} onChange={() => show()} className={`${look} sm:w-auto sm:max-w-56`}>
        <option value="">Came from: all</option>
        {["Place", "Came through", "First contacted by"].map((name, i) => !!origins[i].length && <optgroup key={name} label={name}>{list(origins[i])}</optgroup>)}
      </select>
      {!!(find || role || from) && <button type="button" onClick={() => { set({ find: "", role: "", from: "" }); show(); }} className="min-h-11 cursor-pointer px-3 text-sm font-bold underline max-sm:col-span-2">Clear</button>}
    </form>
  );
}
