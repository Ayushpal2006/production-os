"use client";
import { useEffect, useRef } from "react";
import { applyJob } from "../../actions";

/** The answers last sent. An error loads the page anew with an empty form, and nobody should have to type it all again. */
let sent: FormData | undefined;

const field = (form: HTMLFormElement, name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
/** One of the two links is needed; "required" cannot say that. */
const check = (form: HTMLFormElement) => field(form, "cv_url")!.setCustomValidity(field(form, "cv_url")!.value || field(form, "work_url")!.value ? "" : "Add a link to your CV or to your work.");

export function ApplyForm({ failed, children, className }: { failed: boolean; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = ref.current!;
    if (failed) for (const name of ["name", "email", "phone", "cv_url", "work_url", "note"]) field(form, name)!.value ||= String(sent?.get(name) ?? "");
    check(form);
  }, [failed]);
  return <form ref={ref} action={applyJob} onInput={(e) => check(e.currentTarget)} onSubmit={(e) => { sent = new FormData(e.currentTarget); }} className={className}>{children}</form>;
}
