// RR-487 · what the browser and the server share about the 2026 mocks (knowledge tests, oral papers, Norskprøven C1).
// Imports nothing from the packs: no key, reason, transcript, partner answer or model answer can reach the page through
// this file. The packs themselves are read only by pack-2026.ts (server).

export interface PackOption { id: string; text: string; picture: string | null }
export interface PackQuestion { id: string; stem: string; audio: string | null; options: PackOption[] }

export type PackPart =
  /** multiple-choice questions; a clip (if any) reads one question aloud and can be played as often as the learner wants */
  | { kind: "quiz"; id: string; title: string; note: string | null; items: PackQuestion[] }
  /** a long conversation, played twice in a row with a fixed pause, no controls */
  | { kind: "listen"; id: string; title: string; instruction: string; audio: string; pause: number }
  /** texts to read; with `plan` the learner sees the tasks to prepare and can write notes */
  | { kind: "texts"; id: string; texts: { id: string; title: string; body: string }[]; plan: string[] }
  | { kind: "write"; id: string; title: string; prompt: string; choices: { id: string; text: string }[] | null; min: number | null; max: number }
  | { kind: "speak"; id: string; tasks: PackSpeakTask[] };

/** One turn: an optional recorded partner line, then the learner speaks. */
export interface PackTurn { audio: string | null; prep: number; seconds: number }
export interface PackSpeakTask {
  id: string; title: string; note: string | null; prompt: string; promptAudio: string | null;
  picture: string | null; pictureText: string | null;
  /** hidden until these tasks are finished (the C1 examiner gives the claim only after tasks 1 and 2) */
  after: string[]; turns: PackTurn[];
}
export interface PackSection { code: string; name: string; minutes: number; notes: string[]; parts: PackPart[] }
export type PackGroup = "statsborger" | "samfunn" | "oral" | "c1";
export interface PackMockClient {
  slug: string; group: PackGroup; title: string; lead: string; sections: PackSection[];
  /** knowledge tests: the real test's numbers, stated as information */
  real: { name: string; total: number; scored: number; need: number } | null;
  /** set when the form is not an exam paper: shown as a label */
  label: string | null;
  /** how many questions are trial questions that do not count; which ones never leaves the server */
  trial: number;
}

/* ── what comes back after Finish ─────────────────────────────────────────────────────────────────────────────────── */
export interface PackMark { id: string; ok: boolean; answer: string; reason: string; evidence: string | null; source: { title: string; url: string; checked: string } | null }
export interface PackModel { text: string; lines: { who: string; text: string; audio: string | null }[]; audio: string | null; note: string | null; points: string[] }
export interface PackReveal {
  marks: PackMark[];
  /** knowledge tests: right answers among the scored questions. The real test never says which ones are trial questions; neither do we. */
  score: { right: number; of: number } | null;
  transcripts: Record<string, { who: string; text: string }[]>;
  models: Record<string, PackModel>;
}

export const PLAYS_IN_A_ROW = 2;
export const sectionMinutes = (m: Pick<PackMockClient, "sections">) => m.sections.reduce((n, s) => n + s.minutes, 0);
