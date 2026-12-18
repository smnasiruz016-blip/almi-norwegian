// RR-458 A2 · the mock countdown standard, as pure functions (no React), so the gate can drive them directly.
//
//  - Each timed section (a "step": one section, or one Muntlig task) has a DEADLINE. It is stored in localStorage keyed by
//    mock and section (the mocks keep no state on the server), so it survives a reload: a reload cannot reset the clock.
//  - The answers given so far are stored with it, keyed by mock.
//  - Back on the page (reload or a new visit):
//      · the deadline is still ahead → "running": the start page offers "Resume mock" and "Start a new mock";
//      · the deadline has passed     → "expired": NEVER submitted silently. The learner sees "Time ran out for this
//        section while you were away" and chooses "Submit what I had" or "Start this section again" (resolveAway).
//  - At zero while the learner is on the page, the section ends by itself (the runner): inputs lock, "Time is up for this
//    section", and the mock moves on; answers already given count.
// Gate: scripts/gates/rr458-mocks.mts.

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SavedMock {
  v: 1;
  idx: number;
  answers: Record<string, Record<string, string>>;
  texts: Record<string, string>;
  plays: Record<string, string>;
}

export const stateKey = (slug: string) => `alminorwegian.mock.${slug}`;
export const deadlineKey = (slug: string, step: string) => `alminorwegian.mock.${slug}.${step}.deadline`;

export type ResumeView =
  | { kind: "none" }
  | { kind: "running"; saved: SavedMock; endsAt: number }
  | { kind: "expired"; saved: SavedMock; endedAt: number | null };

export function readSaved(kv: KV, slug: string, steps: number): SavedMock | null {
  try {
    const raw = kv.getItem(stateKey(slug));
    if (!raw) return null;
    const s = JSON.parse(raw) as SavedMock;
    if (s?.v !== 1 || !Number.isInteger(s.idx) || s.idx < 0 || s.idx >= steps) return null;
    return { v: 1, idx: s.idx, answers: s.answers ?? {}, texts: s.texts ?? {}, plays: s.plays ?? {} };
  } catch {
    return null;
  }
}

export function readDeadline(kv: KV, slug: string, step: string): number | null {
  const n = Number(kv.getItem(deadlineKey(slug, step)));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** What the start page shows for a saved, unfinished mock. A step with no readable deadline is treated as expired, so it
 *  also needs the learner's choice (never a silent submit, never a free reset of the clock). */
export function resumeView(kv: KV, slug: string, stepKeys: string[], now: number): ResumeView {
  const saved = readSaved(kv, slug, stepKeys.length);
  if (!saved) return { kind: "none" };
  const endsAt = readDeadline(kv, slug, stepKeys[saved.idx]);
  if (endsAt !== null && now < endsAt) return { kind: "running", saved, endsAt };
  return { kind: "expired", saved, endedAt: endsAt };
}

export type AwayChoice = "submit" | "restart";
export type AwayOutcome = { next: "finish" } | { next: "step"; idx: number; endsAt: number };

/** The learner's explicit choice for a section that ran out while they were away. "submit": the section counts as it
 *  was, and the next one starts now (or, after the last, the mock is marked). "restart": the same section, a new clock. */
export function resolveAway(choice: AwayChoice, idx: number, stepSeconds: number[], now: number): AwayOutcome {
  if (choice === "restart") return { next: "step", idx, endsAt: now + stepSeconds[idx] * 1000 };
  if (idx >= stepSeconds.length - 1) return { next: "finish" };
  return { next: "step", idx: idx + 1, endsAt: now + stepSeconds[idx + 1] * 1000 };
}

export function saveState(kv: KV, slug: string, s: Omit<SavedMock, "v">): void {
  try {
    kv.setItem(stateKey(slug), JSON.stringify({ v: 1, ...s }));
  } catch {
    /* storage full or blocked: the mock still runs, it just cannot be resumed */
  }
}

export function saveDeadline(kv: KV, slug: string, step: string, endsAt: number): void {
  try {
    kv.setItem(deadlineKey(slug, step), String(endsAt));
  } catch {
    /* as above */
  }
}

export function clearMock(kv: KV, slug: string, stepKeys: string[]): void {
  try {
    kv.removeItem(stateKey(slug));
    for (const k of stepKeys) kv.removeItem(deadlineKey(slug, k));
  } catch {
    /* as above */
  }
}
