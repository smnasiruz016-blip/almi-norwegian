// RR-463 · THE LEARNER'S SWEEP (the same functions as AlmiOET RR-460 src/lib/oet/sweep.ts, AlmiGoethe RR-452).
// Before: pickPracticeFor() walked the learner's own order in windows moved by the DAY NUMBER plus "Next set". The day did
// not know what the learner had already done, so the set from "Next set" on one day came back as the first set the next
// day, and a day away skipped a window (those items were not served until the whole order came round again).
// Now every learner has their own order of each pool (a seeded shuffle keyed by learner + exam + skill: varied between
// learners, stable for one); a set is the first items of that order NOT YET DONE in the learner's current round (their
// submitted attempts). A round ends when every item of the pool has been done, then a new round starts. "Next set" moves on
// through the items not yet done, so it never shows the same set again while others are waiting. Pure functions, so the
// gate (scripts/gates/rr463-norwegian.mts) proves the code that ships.

/** FNV-1a 32-bit. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The learner's own order of a pool: sorted ids, then a seeded Fisher–Yates shuffle (mulberry32). */
export function learnerOrder(ids: readonly string[], seedKey: string): string[] {
  const out = [...ids].sort();
  let a = hashSeed(seedKey);
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The pool ids done in the learner's CURRENT round, from their earlier attempts (oldest first). A round ends when every
 *  pool id has been done; ids no longer in the pool are ignored. */
export function seenThisRound(pool: readonly string[], history: readonly string[]): Set<string> {
  const inPool = new Set(pool);
  let seen = new Set<string>();
  for (const id of history) {
    if (!inPool.has(id)) continue;
    seen.add(id);
    if (seen.size === inPool.size) seen = new Set();
  }
  return seen;
}

export const sweepKey = (userId: string, ...pool: string[]) => [userId, ...pool].join("|");

/** One practice set of up to n ids: the learner's order, items not done this round first. `skip` ("Next set" presses)
 *  moves on by whole sets through the items not done, wrapping within them, so a pressed "Next set" never repeats a set
 *  while other undone items wait. When fewer than n are undone, the set is filled from the start of the order (the next
 *  round). Deterministic: no Math.random. */
export function sweepSet(input: { ids: readonly string[]; history: readonly string[]; seedKey: string; n: number; skip?: number }): string[] {
  const order = learnerOrder(input.ids, input.seedKey);
  const size = Math.min(Math.max(0, Math.floor(input.n)), order.length);
  if (!size) return [];
  const seen = seenThisRound(input.ids, input.history);
  const fresh = order.filter((id) => !seen.has(id));
  const skip = Math.max(0, Math.floor(input.skip ?? 0));
  if (fresh.length >= size) {
    const start = (skip * size) % fresh.length;
    return Array.from({ length: size }, (_, i) => fresh[(start + i) % fresh.length]);
  }
  const fill = order.filter((id) => seen.has(id)).slice(0, size - fresh.length);
  return [...fresh, ...fill];
}
