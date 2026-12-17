import type { Upload } from "@/lib/youtube";

/** The cover of a post. Without one, a plain tile with its title in the same place. `className` sets the shape. */
export const Picture = ({ u, title = u.title, className }: { u: Upload; title?: string; className: string }) =>
  u.pic ? <img src={u.pic} alt="" loading="lazy" className={`block bg-slate-200 object-cover ${className}`} />
    : <span aria-hidden className={`flex items-end bg-indigo-600 p-3 font-display text-sm leading-tight font-semibold text-white ${className}`}><span className="line-clamp-4">{title}</span></span>;
