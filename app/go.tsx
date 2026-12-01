"use client";
import { useFormStatus } from "react-dom";

/** Submit button that locks while its form is being saved, so a second click cannot save twice. */
export function Go({ children, className = "", ...rest }: React.ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} disabled={pending || rest.disabled} aria-busy={pending} className={`${className} disabled:cursor-wait disabled:opacity-50`}>
      {pending ? "Please wait…" : children}
    </button>
  );
}
