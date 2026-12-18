// RR-458 · which items one timed mock section holds: its skill, and any `also` skills on the same clock (Bergenstesten
// part 1 = reading and listening). On its own, with no imports, so the browser runner can use it without pulling in
// lib/no/mocks.ts (which holds the answer keys).
type Skill = "KNOWLEDGE" | "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export const sectionItems = <T extends { skill: Skill }>(items: T[], s: { skill: Skill; also?: Skill[] }) =>
  items.filter((i) => i.skill === s.skill || (s.also ?? []).includes(i.skill));
