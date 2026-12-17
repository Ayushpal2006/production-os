"use client";

import Link from "next/link";
import { useState } from "react";

/** A link that loads its page as soon as the pointer or finger reaches it, so the page is there when the click lands. */
export function Fast(props: React.ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false);
  const go = () => setNear(true);
  return <Link {...props} prefetch={near ? true : null} onPointerEnter={go} onFocus={go} />;
}
