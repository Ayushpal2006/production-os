// The 23 content angles an idea can carry, by funnel stage. The share is the mix we aim for (MASTER_CONTEXT, section 5). Pure: also run by `node --test lib/angles.test.mjs`.
export const STAGES = [
  { key: "TOFU", name: "Reach new people", share: 60, angles: ["Hot take", "Myth", "Mistake", "Beginner tip", "Industry secret", "Meme", "Story time", "Untold truth"] },
  { key: "MOFU", name: "Build trust", share: 25, angles: ["Case study", "Transformation", "Comparison", "Behind the scenes", "Tutorial", "Testimonial", "Result"] },
  { key: "BOFU", name: "Sell", share: 15, angles: ["Offer", "Demo", "Review", "Objection", "Urgency", "Pricing", "Guarantee", "Why us"] },
] as const;

export type Stage = (typeof STAGES)[number];

/** The stage an angle belongs to. Missing for no angle or one we do not know. */
export const stageOf = (angle?: string | null) => STAGES.find((s) => (s.angles as readonly string[]).includes(angle ?? ""));

/** How many ideas sit in each stage, as a share of the ideas that have an angle. */
export function mix(angles: (string | null | undefined)[]) {
  const known = angles.map(stageOf).filter(Boolean) as Stage[];
  return STAGES.map((s) => {
    const n = known.filter((k) => k.key === s.key).length;
    return { ...s, n, got: known.length ? Math.round((n / known.length) * 100) : 0 };
  });
}
