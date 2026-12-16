// RR-443 · AlmiNorwegian mocks: Statsborgerprøven-style A and B, Norskprøven B1–B2-style written, Muntlig B1 practice.
//
// The items come VERBATIM from src/data/mocks.json (built from the owner's pack by scripts/seed/build-mocks.mjs). Their
// shape differs from the practice bank (several questions per item, options {id, text}, the key inside the payload, model
// answers), so this module ADAPTS to them instead of changing them:
//   - toSeed(): the NorwegianItemSeed view the existing AI grader (/api/no/grade) needs for a writing/speaking task. The
//     task text becomes `prompt`, the stored marking points become `criteria`. The model answer is never sent to the model.
//   - toClientItem(): what a mock page may send to the browser. No answer, explanation, transcript or model answer.
//   - gradeMockObjective(): marks the objective questions of one form against the server-held keys, and returns the
//     review material (answers, explanations, transcripts, model answers) only after the mock is finished.
// The pack's exam "MUNTLIG_B1" is not a NorwegianExam: the oral part belongs to Norskprøven, so its 16 tasks sit under
// track CITIZENSHIP, exam NORSKPROVE_B1B2, skill SPEAKING, level B1 (the citizenship oral requirement). The report flags it.
import mocksJson from "@/data/mocks.json";
import { stableItemId } from "./item-id";
import type { NorwegianItemSeed } from "./items";
import type { NorwegianExam, NorwegianSkill } from "./types";

export type MockExam = "STATSBORGERPROVEN" | "NORSKPROVE_B1B2" | "MUNTLIG_B1";
export type MockSkill = "KNOWLEDGE" | "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export interface MockOption { id: string; text: string }
export interface MockQuestion { id: string; stem: string; options: MockOption[]; answer: string; explanation: string }
export interface MockItem {
  title: string;
  exam: MockExam;
  skill: MockSkill;
  taskType: "MCQ_SINGLE" | "WRITING_PROMPT" | "SPEAKING_PROMPT";
  part: string;
  mockForm: "A" | "B";
  payload: {
    questions?: MockQuestion[];
    passages?: { id: string; title?: string; body: string }[];
    audioScript?: string;
    speakers?: { role: string; voice: string }[];
    playCount?: number;
    task?: string;
    kind?: string;
    wordRange?: [number, number];
    prepSeconds?: number;
    speakSeconds?: number;
    modelAnswer?: { text: string; markingPoints: string[] };
  };
}

export const MOCK_ITEMS: MockItem[] = mocksJson as MockItem[];

export interface MockSectionMeta { skill: MockSkill; labelNo: string; label: string; minutes: number }
export interface MockFormMeta {
  slug: string;
  exam: MockExam;
  form: "A" | "B";
  name: string;
  kind: string;
  /** The real exam's pass mark, stated as information only (never as a pass/fail verdict on a practice result). */
  passMark: number | null;
  /** The bank exam page this mock belongs to. */
  examSlug: string;
  /** "section": one clock per section (auto-ends at 0). "task": one clock per task (Muntlig, the speaking seconds). */
  clock: "section" | "task";
  sections: MockSectionMeta[];
}

// Section times from the RR-443 command. Statsborgerprøven: 32 questions, 24 correct to pass (public UDI/HK-dir facts).
export const MOCK_FORMS: MockFormMeta[] = [
  {
    slug: "statsborgerproven-a", exam: "STATSBORGERPROVEN", form: "A", name: "Statsborgerprøven-style mock A", kind: "Knowledge test",
    passMark: 24, examSlug: "statsborgerproven", clock: "section",
    sections: [{ skill: "KNOWLEDGE", labelNo: "Statsborgerprøven", label: "Knowledge", minutes: 60 }],
  },
  {
    slug: "statsborgerproven-b", exam: "STATSBORGERPROVEN", form: "B", name: "Statsborgerprøven-style mock B", kind: "Knowledge test",
    passMark: 24, examSlug: "statsborgerproven", clock: "section",
    sections: [{ skill: "KNOWLEDGE", labelNo: "Statsborgerprøven", label: "Knowledge", minutes: 60 }],
  },
  {
    slug: "norskprove-b1b2", exam: "NORSKPROVE_B1B2", form: "A", name: "Norskprøven B1–B2-style written mock", kind: "Reading, Listening, Writing",
    passMark: null, examSlug: "norskprove-b1b2", clock: "section",
    sections: [
      { skill: "READING", labelNo: "Leseforståelse", label: "Reading", minutes: 60 },
      { skill: "LISTENING", labelNo: "Lytteforståelse", label: "Listening", minutes: 45 },
      { skill: "WRITING", labelNo: "Skriftlig framstilling", label: "Writing", minutes: 75 },
    ],
  },
  {
    slug: "muntlig-b1", exam: "MUNTLIG_B1", form: "A", name: "Muntlig B1 practice mock", kind: "Speaking (typed)",
    passMark: null, examSlug: "norskprove-b1b2", clock: "task",
    // minutes = the sum of the 16 tasks' speaking seconds, rounded up (shown as information; each task has its own clock)
    sections: [{ skill: "SPEAKING", labelNo: "Muntlig", label: "Speaking", minutes: 16 }],
  },
];

/** Seconds of reading time before each listening fragment plays. */
export const LISTEN_READ_SECONDS = 25;

export const mockFormBySlug = (slug: string) => MOCK_FORMS.find((f) => f.slug === slug);
export const mockItemsOf = (f: Pick<MockFormMeta, "exam" | "form">) => MOCK_ITEMS.filter((i) => i.exam === f.exam && i.mockForm === f.form);
export const isObjectiveMock = (it: MockItem) => it.taskType === "MCQ_SINGLE";

/** Where a mock item sits in the app's own enums (the MUNTLIG_B1 mapping is explained at the top). */
export function placement(it: Pick<MockItem, "exam">): { track: "CITIZENSHIP"; exam: NorwegianExam } {
  return { track: "CITIZENSHIP", exam: it.exam === "MUNTLIG_B1" ? "NORSKPROVE_B1B2" : it.exam };
}

/** The NorwegianItemSeed view: the shape getItemById() and the existing AI grader read. */
export function toSeed(it: MockItem): NorwegianItemSeed {
  const { track, exam } = placement(it);
  const objective = isObjectiveMock(it);
  return {
    track,
    exam,
    skill: it.skill as NorwegianSkill,
    taskType: it.taskType,
    difficulty: "CORE",
    cefr: it.exam === "MUNTLIG_B1" ? "B1" : undefined,
    title: it.title,
    prompt: objective ? it.part : (it.payload.task ?? it.part),
    // productive: the grader reads payload.criteria, here the stored marking points. The model answer stays out of it.
    payload: objective
      ? it.payload
      : { stimulus: it.payload.task, criteria: it.payload.modelAnswer?.markingPoints ?? [], wordRange: it.payload.wordRange },
    answer: null,
    maxPoints: objective ? (it.payload.questions?.length ?? 0) : 0,
  };
}

export const MOCK_SEEDS: NorwegianItemSeed[] = MOCK_ITEMS.map(toSeed);
export const mockId = (it: MockItem) => stableItemId(toSeed(it));
const MOCK_IDS = new Map(MOCK_ITEMS.map((it) => [mockId(it), it]));
export const mockItemById = (id: string) => MOCK_IDS.get(id);
export const isMockItemId = (id: string) => MOCK_IDS.has(id);

/** What a mock page may send to the browser: no key, explanation, transcript or model answer. */
export interface MockClientItem {
  id: string;
  title: string;
  skill: MockSkill;
  part: string;
  objective: boolean;
  passages?: { id: string; title?: string; body: string }[];
  questions?: { id: string; stem: string; options: MockOption[] }[];
  audioUrl?: string;
  task?: string;
  kind?: string;
  wordRange?: [number, number];
  prepSeconds?: number;
  speakSeconds?: number;
}

export function mockClipUrl(it: Pick<MockItem, "title">): string {
  return `/audio/no/mock/${it.title}.mp3`;
}

export function toClientItem(it: MockItem): MockClientItem {
  const p = it.payload;
  return {
    id: mockId(it),
    title: it.title,
    skill: it.skill,
    part: it.part,
    objective: isObjectiveMock(it),
    passages: p.passages,
    questions: p.questions?.map((q) => ({ id: q.id, stem: q.stem, options: q.options })),
    audioUrl: it.skill === "LISTENING" ? mockClipUrl(it) : undefined,
    task: p.task,
    kind: p.kind,
    wordRange: p.wordRange,
    prepSeconds: p.prepSeconds,
    speakSeconds: p.speakSeconds,
  };
}

export interface MockMark { itemId: string; questionId: string; chosen: string | null; correct: boolean; answer: string }
export interface MockReveal {
  itemId: string;
  questions?: { id: string; answer: string; explanation: string }[];
  audioScript?: string;
  modelAnswer?: { text: string; markingPoints: string[] };
}

/** Mark every objective question of one form against the server-held keys. `answers` is {itemId: {questionId:
 *  optionId}} from the browser; nothing else from the request is used. A question left blank is wrong. */
export function gradeMockObjective(f: Pick<MockFormMeta, "exam" | "form">, answers: Record<string, Record<string, string>>) {
  const marks: MockMark[] = [];
  const reveal: MockReveal[] = [];
  for (const it of mockItemsOf(f)) {
    const id = mockId(it);
    if (isObjectiveMock(it)) {
      for (const q of it.payload.questions ?? []) {
        const chosen = answers?.[id]?.[q.id];
        const valid = typeof chosen === "string" && q.options.some((o) => o.id === chosen) ? chosen : null;
        marks.push({ itemId: id, questionId: q.id, chosen: valid, correct: valid === q.answer, answer: q.answer });
      }
    }
    reveal.push({
      itemId: id,
      questions: it.payload.questions?.map((q) => ({ id: q.id, answer: q.answer, explanation: q.explanation })),
      audioScript: it.payload.audioScript,
      modelAnswer: it.payload.modelAnswer,
    });
  }
  return { marks, reveal };
}
