// RR-458 · which items one timed mock section holds: its skill, and any `also` skills on the same clock (Bergenstesten
// part 1 = reading and listening). On its own, with no imports, so the browser runner can use it without pulling in
// lib/no/mocks.ts (which holds the answer keys).
type Skill = "KNOWLEDGE" | "READING" | "LISTENING" | "WRITING" | "SPEAKING";

/** RR-463 · a mock writing target in words: [min, max], or [min, null] for an open-ended official target ("around 80 words
 *  or more", HK-dir B1–B2 task 1). */
export type WordRange = [number, number | null];
export const wordTargetLabel = (r: WordRange) => (r[1] === null ? `aim for around ${r[0]} words or more` : `aim for ${r[0]}–${r[1]} words`);

export const sectionItems = <T extends { skill: Skill }>(items: T[], s: { skill: Skill; also?: Skill[] }) =>
  items.filter((i) => i.skill === s.skill || (s.also ?? []).includes(i.skill));
