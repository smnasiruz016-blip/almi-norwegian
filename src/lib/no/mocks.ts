// RR-443 · AlmiNorwegian mocks: Statsborgerprøven-style A and B, Norskprøven B1–B2-style written, Muntlig B1 practice.
// RR-458 A1 · a mock for EVERY exam the site offers: Norskprøven A1–A2 and A2–B1 written mocks, a Bergenstesten mock and a
// Samfunnskunnskapsprøven mock, built ONLY from items already in the practice bank (src/data/items/*.json, verified
// content; no new learner content). Each follows the official structure and timing (OFFICIAL below: URL + date read for
// every number). Where the bank is smaller than the real test the form says so plainly ("short mock").
//
// The pack items come VERBATIM from src/data/mocks.json (built from the owner's pack by scripts/seed/build-mocks.mjs).
// Their shape differs from the practice bank (several questions per item, options {id, text}, the key inside the payload,
// model answers), so this module ADAPTS to them instead of changing them:
//   - toSeed(): the NorwegianItemSeed view the existing AI grader (/api/no/grade) needs for a writing/speaking task. The
//     task text becomes `prompt`, the stored marking points become `criteria`. The model answer is never sent to the model.
//   - toClientItem(): what a mock page may send to the browser. No answer, explanation, transcript or model answer.
//   - gradeMockObjective(): marks the objective questions of one form against the server-held keys, and returns the
//     review material (answers, explanations, transcripts, model answers) only after the mock is finished.
// A bank item is adapted the same way (fromBank): a MATCHING item becomes one question per left-hand line, a CLOZE item
// one question per gap; the key is the bank's own key. A bank objective item gets a mock-only id ("mock:<form>:<id>"),
// so the practice submit route cannot mark it mid-mock; a bank writing task keeps its bank id, so the existing AI grader
// finds it. Bank listening items play their existing pre-rendered practice clip (no new audio was needed).
// The pack's exam "MUNTLIG_B1" is not a NorwegianExam: the oral part belongs to Norskprøven, so its 16 tasks sit under
// track CITIZENSHIP, exam NORSKPROVE_B1B2, skill SPEAKING, level B1 (the citizenship oral requirement). The report flags it.
import mocksJson from "@/data/mocks.json";
import a1a2Reading from "@/data/items/norskprove-a1a2-reading.json";
import a1a2Listening from "@/data/items/norskprove-a1a2-listening.json";
import a1a2Productive from "@/data/items/norskprove-a1a2-productive.json";
import a1a2Productive2 from "@/data/items/norskprove-a1a2-productive-2.json";
import a2b1Reading from "@/data/items/norskprove-a2b1-reading.json";
import a2b1Listening from "@/data/items/norskprove-a2b1-listening.json";
import a2b1Productive from "@/data/items/norskprove-a2b1-productive.json";
import a2b1Productive2 from "@/data/items/norskprove-a2b1-productive-2.json";
import bergenReading from "@/data/items/bergenstesten-reading.json";
import bergenListening from "@/data/items/bergenstesten-listening.json";
import bergenProductive from "@/data/items/bergenstesten-productive.json";
import bergenProductive2 from "@/data/items/bergenstesten-productive-2.json";
import samfunnJson from "@/data/items/samfunnskunnskapsproven.json";
import { stableItemId } from "./item-id";
import { sectionItems, type WordRange } from "./mock-sections";
import type { NorwegianItemSeed } from "./items";
import type { NorwegianExam, NorwegianSkill, ProductivePayload } from "./types";

export type MockExam = "STATSBORGERPROVEN" | "NORSKPROVE_B1B2" | "MUNTLIG_B1" | "NORSKPROVE_A1A2" | "NORSKPROVE_A2B1" | "BERGENSTEST" | "SAMFUNNSKUNNSKAP";
export type MockSkill = "KNOWLEDGE" | "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export interface MockOption { id: string; text: string }
export interface MockQuestion { id: string; stem: string; options: MockOption[]; answer: string; explanation: string }
export interface MockItem {
  /** RR-458: set on a bank-built item only (a pack item's id is its stable hash, mockId()). */
  id?: string;
  /** RR-458: a bank listening item plays its existing practice clip. */
  audioUrl?: string;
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
    wordRange?: WordRange;
    prepSeconds?: number;
    speakSeconds?: number;
    modelAnswer?: { text: string; markingPoints: string[]; comingSoon?: boolean };
  };
}

/** RR-463 · the official HK-dir word targets for the two Norskprøven B1–B2 mock writing tasks (owner decision 18 Dec 2026),
 *  read 2026-12-18 at https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-writing-test:
 *  B1–B2 "Task 1: Write an e-mail where you give reasons for opinions (around 80 words or more)", "Task 2: Argue your point
 *  of view (choose between two tasks, write around 250 - 350 words)". The pack (src/data/mocks.json) is left as written:
 *  these replace the band and the target in the task text for the mock only. NO-SK-MA-01/02 are mock-only items (no
 *  practice bundle holds them). Each keeps the id it had (pinned below), so saved attempts and the AI grader keep finding
 *  it; getItemById() looks a mock task up by that id (mockSeedById), not by re-hashing the edited text. */
export const B1B2_OFFICIAL_WORDS: Record<string, { from: string; to: string; wordRange: WordRange; point: [string, string] }> = {
  "NO-SK-MA-01": { from: "(60–90 ord)", to: "(rundt 80 ord eller mer)", wordRange: [80, null], point: ["60–90 words", "around 80 words or more"] },
  "NO-SK-MA-02": { from: "(120–180 ord)", to: "(rundt 250–350 ord)", wordRange: [250, 350], point: ["120–180 words", "around 250–350 words"] },
};

/** RR-465 · owner decision 18 Dec 2026: the pack's model answers for these two tasks were written for the old lengths
 *  (60–90 and 120–180 words). Until verified model answers for the official lengths exist, the mock does not show them:
 *  the review says "Model answer coming soon" (comingSoon) and keeps the marking points, with the length point brought
 *  to the official target. Every other model answer is shown as before. The runner prints "Model answer coming soon". */

function withOfficialWords(raw: MockItem): MockItem {
  const o = raw.exam === "NORSKPROVE_B1B2" ? B1B2_OFFICIAL_WORDS[raw.title] : undefined;
  if (!o) return raw;
  const task = raw.payload.task ?? "";
  if (!task.includes(o.from)) throw new Error(`RR-463: ${raw.title} no longer says "${o.from}"; update B1B2_OFFICIAL_WORDS`);
  const ma = raw.payload.modelAnswer;
  if (ma && !ma.markingPoints.includes(o.point[0])) throw new Error(`RR-465: ${raw.title} marking points no longer say "${o.point[0]}"`);
  const modelAnswer = ma && { text: "", comingSoon: true, markingPoints: ma.markingPoints.map((p) => (p === o.point[0] ? o.point[1] : p)) };
  return { ...raw, id: stableItemId(toSeed(raw)), payload: { ...raw.payload, task: task.replace(o.from, o.to), wordRange: o.wordRange, modelAnswer } };
}


export interface MockSectionMeta {
  skill: MockSkill;
  /** RR-458: further skills timed on the same clock (Bergenstesten part 1 = reading and listening). */
  also?: MockSkill[];
  labelNo: string;
  label: string;
  minutes: number;
  /** RR-458: how many tasks the real section has (for the honest "short mock" label); null = not published. */
  officialTasks?: number | null;
  /** RR-458: the official timing in words, e.g. "75 minutes" or "30–60 minutes". */
  officialTime?: string;
}
export interface OfficialSource { url: string; read: string; facts: string }
export interface MockFormMeta {
  slug: string;
  exam: MockExam;
  form: "A" | "B";
  name: string;
  kind: string;
  /** The real exam's pass mark, stated as information only (never as a pass/fail verdict on a practice result). */
  passMark: number | null;
  /** RR-458: the real test's size: questions in all and how many of them are scored (the rest are trial questions). */
  realTest?: { name: string; total: number; scored: number };
  /** The bank exam page this mock belongs to. */
  examSlug: string;
  /** "section": one clock per section (auto-ends at 0). "task": one clock per task (Muntlig, the speaking seconds). */
  clock: "section" | "task";
  sections: MockSectionMeta[];
  /** RR-458: "pack" = the owner's mock pack (mocks.json); "bank" = built from practice-bank items. */
  source?: "pack" | "bank";
  /** RR-458: parts of the real written test this mock does not have (the bank has none): makes it a "short mock". */
  missing?: string[];
  /** RR-458: parts of the real exam left out by design (not a gap in the mock itself), said plainly. */
  notIncluded?: string[];
  /** RR-458: where each official number comes from. */
  official?: OfficialSource[];
  /** RR-463: pack items (by title) this form leaves out, so the form matches the official structure (the pack keeps them). */
  omitTitles?: string[];
}

const READ = "2026-12-18";
const HKDIR = "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2";
export const OFFICIAL = {
  reading: { url: `${HKDIR}/about-the-reading-test`, read: READ, facts: "75 minutes for the whole reading test; two pre-tests of 7–8 tasks, then a main test of about 20 tasks at A1–A2, A2–B1 or B1–B2" },
  // RR-463 (read again 2026-12-18): "The listening test lasts between 30 and 60 minutes. The length of the test depends on
  // which pre-tests and which main test you get." The page gives no separate time per level.
  listening: { url: `${HKDIR}/about-the-listening-test`, read: READ, facts: "30–60 minutes (the length depends on the pre-tests and main test you get; no time per level); two pre-tests of 7–8 tasks, then a main test of about 20 tasks" },
  // RR-463 (read again 2026-12-18): B1–B2 "Task 1: Write an e-mail where you give reasons for opinions (around 80 words or
  // more)", "Task 2: Argue your point of view (choose between two tasks, write around 250 - 350 words)", "You have two hours
  // for these two tasks." / "The B1-B2 test lasts 2 hours".
  writing: { url: `${HKDIR}/about-the-writing-test`, read: READ, facts: "A1–A2 and A2–B1: 3 tasks in 90 minutes; B1–B2: 2 tasks in 120 minutes (an e-mail giving reasons for opinions, about 80 words or more; arguing a point of view, about 250–350 words); lengths in words" },
  oral: { url: `${HKDIR}/about-the-oral-communication-test`, read: READ, facts: "about 20–25 minutes, normally in pairs with examiners" },
  samfunn: { url: "https://prove.hkdir.no/en/social-studies-test/read-about-the-test-social-studies", read: READ, facts: "38 questions, 34 of them scored; at most 60 minutes; 26 correct to pass; three options, one correct" },
  statsborger: { url: "https://prove.hkdir.no/en/norwegian-citizenship-test/read-about-the-test-citizenship-test", read: READ, facts: "36 questions, 32 of them scored; at most 60 minutes; 24 correct to pass; three options, one correct" },
  bergen: { url: "https://www.folkeuniversitetet.no/en/bergenstesten", read: READ, facts: "written test in two parts of 2.5 hours each: part 1 reading, listening and a summary; part 2 grammar/words/expressions and written production" },
  bergenMore: { url: "https://www.folkeuniversitetet.no/en/mer-informasjon-om-test-i-norsk-hoyere-niva", read: READ, facts: "each part lasts 2.5 hours; no task counts or lengths published" },
} as const satisfies Record<string, OfficialSource>;

const NORSKPROVE_WRITTEN = (level: "A1–A2" | "A2–B1", exam: "NORSKPROVE_A1A2" | "NORSKPROVE_A2B1", slug: string): MockFormMeta => ({
  slug, exam, form: "A", name: `Norskprøven ${level}-style written mock`, kind: "Reading, Listening, Writing",
  passMark: null, examSlug: slug, clock: "section", source: "bank",
  sections: [
    { skill: "READING", labelNo: "Leseforståelse", label: "Reading", minutes: 75, officialTasks: 20, officialTime: "75 minutes" },
    // official 30–60 minutes (the length depends on the pre-test route); 45 sits inside that range, as the B1–B2 mock
    { skill: "LISTENING", labelNo: "Lytteforståelse", label: "Listening", minutes: 45, officialTasks: 20, officialTime: "30–60 minutes" },
    { skill: "WRITING", labelNo: "Skriftlig framstilling", label: "Writing", minutes: 90, officialTasks: 3, officialTime: "90 minutes" },
  ],
  notIncluded: ["the two short pre-tests that route you to a level (this mock is the main test at your chosen level)", "the oral test (taken in pairs with examiners)"],
  official: [OFFICIAL.reading, OFFICIAL.listening, OFFICIAL.writing, OFFICIAL.oral],
});

/** RR-463 · the Norskprøven B1–B2 mock on the official HK-dir structure and times (owner decision 18 Dec 2026; it used the
 *  RR-443 command's 60 / 45 / 75 minutes and 3 writing tasks). Sources, read 2026-12-18:
 *    Reading 75 minutes      https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-reading-test
 *    Listening 30–60 minutes https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-listening-test
 *      (no time per level; the mock gives the official maximum, 60, the longest the real test can last)
 *    Writing 2 tasks, 120 minutes (2 hours) https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-writing-test
 *  The two writing tasks are the pack's e-mail giving reasons (NO-SK-MA-01, official task 1) and its opinion piece with
 *  arguments (NO-SK-MA-02, official task 2); the pack's third task (NO-SK-MA-03, a description) is left out of the form. */
export const B1B2_MINUTES = { reading: 75, listening: 60, writing: 120 } as const;
export const B1B2_WRITING_TASKS = 2;

// Section times from the RR-443 command (Statsborgerprøven pack forms) and the official pages (RR-458 bank forms; RR-463
// Norskprøven B1–B2).
export const MOCK_FORMS: MockFormMeta[] = [
  {
    slug: "statsborgerproven-a", exam: "STATSBORGERPROVEN", form: "A", name: "Statsborgerprøven-style mock A", kind: "Knowledge test",
    passMark: 24, realTest: { name: "Statsborgerprøven", total: 36, scored: 32 }, examSlug: "statsborgerproven", clock: "section", source: "pack",
    sections: [{ skill: "KNOWLEDGE", labelNo: "Statsborgerprøven", label: "Knowledge", minutes: 60, officialTasks: 32, officialTime: "60 minutes" }],
    official: [OFFICIAL.statsborger],
  },
  {
    slug: "statsborgerproven-b", exam: "STATSBORGERPROVEN", form: "B", name: "Statsborgerprøven-style mock B", kind: "Knowledge test",
    passMark: 24, realTest: { name: "Statsborgerprøven", total: 36, scored: 32 }, examSlug: "statsborgerproven", clock: "section", source: "pack",
    sections: [{ skill: "KNOWLEDGE", labelNo: "Statsborgerprøven", label: "Knowledge", minutes: 60, officialTasks: 32, officialTime: "60 minutes" }],
    official: [OFFICIAL.statsborger],
  },
  {
    slug: "norskprove-b1b2", exam: "NORSKPROVE_B1B2", form: "A", name: "Norskprøven B1–B2-style written mock", kind: "Reading, Listening, Writing",
    passMark: null, examSlug: "norskprove-b1b2", clock: "section", source: "pack",
    sections: [
      { skill: "READING", labelNo: "Leseforståelse", label: "Reading", minutes: B1B2_MINUTES.reading, officialTasks: 20, officialTime: "75 minutes" },
      { skill: "LISTENING", labelNo: "Lytteforståelse", label: "Listening", minutes: B1B2_MINUTES.listening, officialTasks: 20, officialTime: "30–60 minutes" },
      { skill: "WRITING", labelNo: "Skriftlig framstilling", label: "Writing", minutes: B1B2_MINUTES.writing, officialTasks: B1B2_WRITING_TASKS, officialTime: "2 hours" },
    ],
    omitTitles: ["NO-SK-MA-03"],
    notIncluded: ["the two short pre-tests that route you to a level (this mock is the main test at B1–B2)", "the oral test (practise it in the Muntlig B1 mock)"],
    official: [OFFICIAL.reading, OFFICIAL.listening, OFFICIAL.writing, OFFICIAL.oral],
  },
  {
    slug: "muntlig-b1", exam: "MUNTLIG_B1", form: "A", name: "Muntlig B1 practice mock", kind: "Speaking (typed)",
    passMark: null, examSlug: "norskprove-b1b2", clock: "task", source: "pack",
    // minutes = the sum of the 16 tasks' speaking seconds, rounded up (shown as information; each task has its own clock)
    sections: [{ skill: "SPEAKING", labelNo: "Muntlig", label: "Speaking", minutes: 16 }],
  },
  NORSKPROVE_WRITTEN("A1–A2", "NORSKPROVE_A1A2", "norskprove-a1a2"),
  NORSKPROVE_WRITTEN("A2–B1", "NORSKPROVE_A2B1", "norskprove-a2b1"),
  {
    slug: "bergenstesten", exam: "BERGENSTEST", form: "A", name: "Bergenstesten-style written mock", kind: "Reading, Listening, Writing",
    passMark: null, examSlug: "bergenstesten", clock: "section", source: "bank",
    sections: [
      { skill: "READING", also: ["LISTENING"], labelNo: "Del 1", label: "Reading and Listening", minutes: 150, officialTasks: null, officialTime: "2.5 hours" },
      { skill: "WRITING", labelNo: "Del 2", label: "Writing", minutes: 150, officialTasks: null, officialTime: "2.5 hours" },
    ],
    missing: ["summary task (part 1)", "grammar, words and expressions section (part 2)"],
    notIncluded: ["the oral test"],
    official: [OFFICIAL.bergen, OFFICIAL.bergenMore],
  },
  {
    slug: "samfunnskunnskapsproven", exam: "SAMFUNNSKUNNSKAP", form: "A", name: "Samfunnskunnskapsprøven-style mock", kind: "Knowledge test",
    passMark: 26, realTest: { name: "Samfunnskunnskapsprøven", total: 38, scored: 34 }, examSlug: "samfunnskunnskapsproven", clock: "section", source: "bank",
    sections: [{ skill: "KNOWLEDGE", labelNo: "Samfunnskunnskapsprøven", label: "Knowledge", minutes: 60, officialTasks: 34, officialTime: "60 minutes" }],
    official: [OFFICIAL.samfunn],
  },
];

/** Seconds of reading time before each listening fragment plays. */
export const LISTEN_READ_SECONDS = 25;

export const mockFormBySlug = (slug: string) => MOCK_FORMS.find((f) => f.slug === slug);
export const isObjectiveMock = (it: MockItem) => it.taskType === "MCQ_SINGLE";
export { sectionItems };

/** Where a mock item sits in the app's own enums (the MUNTLIG_B1 mapping is explained at the top). */
export function placement(it: Pick<MockItem, "exam">): { track: "CITIZENSHIP"; exam: NorwegianExam } {
  return { track: "CITIZENSHIP", exam: it.exam === "MUNTLIG_B1" ? "NORSKPROVE_B1B2" : (it.exam as NorwegianExam) };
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

// RR-463: built here, after isObjectiveMock (toSeed, used to pin the ids, needs it at load)
export const MOCK_ITEMS: MockItem[] = (mocksJson as MockItem[]).map(withOfficialWords);
export const MOCK_SEEDS: NorwegianItemSeed[] = MOCK_ITEMS.map(toSeed);
export const mockId = (it: MockItem) => it.id ?? stableItemId(toSeed(it));

// ── RR-458 · forms built from the practice bank ──────────────────────────────────────────────────────────────────────
type BankSeed = NorwegianItemSeed & { area?: string };
const LETTERS = "abcdefgh";
const DIFFICULTY = ["FOUNDATION", "CORE", "STRETCH"];
const CEFR = ["A1", "A2", "B1", "B2", "C1"];
const bankList = (...files: unknown[]) => files.flatMap((f) => f as BankSeed[]);

const PART: Record<MockSkill, string> = {
  READING: "Leseforståelse", LISTENING: "Lytteforståelse", WRITING: "Skriftlig framstilling", SPEAKING: "Muntlig", KNOWLEDGE: "Samfunnskunnskap",
};
const fillGaps = (passage: string) => passage.replace(/\{\{(\d+)\}\}/g, "($1) ____");

/** One bank item as a mock item: the bank's own text and key, adapted to the mock shape. */
export function fromBank(seed: BankSeed, f: Pick<MockFormMeta, "slug" | "exam" | "form">): MockItem {
  const bankId = stableItemId(seed);
  const p = (seed.payload ?? {}) as Record<string, unknown>;
  const base = { title: seed.title, exam: f.exam, skill: seed.skill as MockSkill, part: PART[seed.skill as MockSkill], mockForm: f.form };
  if (seed.taskType === "WRITING_PROMPT" || seed.taskType === "SPEAKING_PROMPT") {
    const pp = p as unknown as ProductivePayload;
    return {
      ...base,
      id: bankId, // the AI grader loads the bank item by this id
      taskType: seed.taskType,
      payload: {
        task: [seed.prompt, pp.stimulus].filter(Boolean).join("\n\n"),
        wordRange: pp.charBand ? [pp.charBand.min, pp.charBand.max] : undefined, // a WORD target (word-count.ts)
        // the bank has no model answer: the review shows the task's own criteria as marking points
        modelAnswer: { text: "", markingPoints: pp.criteria ?? [] },
      },
    };
  }
  const answer = seed.answer;
  const opts = (xs: unknown) => ((xs as string[]) ?? []).map((text, i) => ({ id: LETTERS[i], text }));
  let questions: MockQuestion[] = [];
  if (seed.taskType === "MCQ_SINGLE" || seed.taskType === "TRUE_FALSE") {
    const k = answer && "correctIndex" in answer ? answer.correctIndex : -1;
    questions = [{ id: "q1", stem: String(p.question ?? ""), options: opts(p.options), answer: LETTERS[k] ?? "", explanation: "" }];
  } else if (seed.taskType === "MATCHING") {
    const pairs = answer && answer.type === "MATCHING" ? answer.pairs : [];
    questions = ((p.left as string[]) ?? []).map((stem, i) => ({
      id: `q${i + 1}`, stem, options: opts(p.right), answer: LETTERS[pairs.find(([l]) => l === i)?.[1] ?? -1] ?? "", explanation: "",
    }));
  } else if (seed.taskType === "CLOZE") {
    const correct = answer && answer.type === "CLOZE" ? answer.correct : [];
    questions = ((p.gaps as { id: number; options: string[] }[]) ?? []).map((g) => ({
      id: `q${g.id}`, stem: `(${g.id}) ____`, options: opts(g.options), answer: LETTERS[correct.find((c) => c.id === g.id)?.index ?? -1] ?? "", explanation: "",
    }));
  }
  const body = [
    typeof p.passage === "string" ? (seed.taskType === "CLOZE" ? fillGaps(p.passage) : p.passage) : "",
    typeof p.instructions === "string" ? p.instructions : "",
  ].filter(Boolean).join("\n\n");
  return {
    ...base,
    id: `mock:${f.slug}:${bankId}`, // mock-only: the practice submit route cannot mark it mid-mock
    taskType: "MCQ_SINGLE",
    audioUrl: seed.skill === "LISTENING" ? `/audio/no/practice/${bankId}.mp3` : undefined,
    payload: {
      questions,
      passages: body ? [{ id: "p1", body }] : undefined,
      audioScript: typeof p.transcript === "string" ? p.transcript : undefined,
    },
  };
}

/** n writing tasks spread from the easiest to the hardest (by level, then difficulty), distinct titles. */
function spreadWriting(pool: BankSeed[], n: number): BankSeed[] {
  const seen = new Set<string>();
  const xs = pool
    .filter((s) => s.taskType === "WRITING_PROMPT" && !seen.has(s.title) && seen.add(s.title))
    .sort((a, b) => CEFR.indexOf(a.cefr ?? "") - CEFR.indexOf(b.cefr ?? "") || DIFFICULTY.indexOf(a.difficulty) - DIFFICULTY.indexOf(b.difficulty));
  if (n === 1) return xs.slice(0, 1);
  return Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]);
}

/** n knowledge questions taken in turn from each syllabus area, so every area is in the mock. */
function acrossAreas(pool: BankSeed[], n: number): BankSeed[] {
  const byArea = new Map<string, BankSeed[]>();
  for (const s of pool) byArea.set(s.area ?? "", [...(byArea.get(s.area ?? "") ?? []), s]);
  const out: BankSeed[] = [];
  for (let round = 0; out.length < n && round < pool.length; round++)
    for (const list of byArea.values()) if (list[round] && out.length < n) out.push(list[round]);
  return out;
}

function bankForm(slug: string): BankSeed[] {
  switch (slug) {
    case "norskprove-a1a2":
      return [...bankList(a1a2Reading), ...bankList(a1a2Listening), ...spreadWriting(bankList(a1a2Productive, a1a2Productive2), 3)];
    case "norskprove-a2b1":
      return [...bankList(a2b1Reading), ...bankList(a2b1Listening), ...spreadWriting(bankList(a2b1Productive, a2b1Productive2), 3)];
    case "bergenstesten": {
      // the official pages give no task count for written production; this mock sets one argumentative essay (the bank's
      // summary tasks are not the official part-1 summary, which is written from a given text)
      const essays = bankList(bergenProductive, bergenProductive2).filter((s) => s.title.startsWith("Essay"));
      return [...bankList(bergenReading), ...bankList(bergenListening), ...spreadWriting(essays, 1)];
    }
    case "samfunnskunnskapsproven":
      return acrossAreas(bankList(samfunnJson), 34);
    default:
      return [];
  }
}

export const BANK_MOCK_ITEMS: MockItem[] = MOCK_FORMS.filter((f) => f.source === "bank").flatMap((f) => bankForm(f.slug).map((s) => fromBank(s, f)));

export const mockItemsOf = (f: Pick<MockFormMeta, "exam" | "form"> & { source?: MockFormMeta["source"]; omitTitles?: string[] }) =>
  f.source === "bank"
    ? BANK_MOCK_ITEMS.filter((i) => i.exam === f.exam && i.mockForm === f.form)
    : MOCK_ITEMS.filter((i) => i.exam === f.exam && i.mockForm === f.form && !(f.omitTitles ?? []).includes(i.title));

const MOCK_IDS = new Map(MOCK_ITEMS.map((it) => [mockId(it), it]));
// a bank objective item in a mock is marked only with its whole form (its id exists nowhere else)
const BANK_OBJECTIVE_IDS = new Set(BANK_MOCK_ITEMS.filter(isObjectiveMock).map(mockId));
export const mockItemById = (id: string) => MOCK_IDS.get(id);
/** RR-463 · the grader's view of a pack mock task, found by its mock id (a pinned id survives an edited task text). */
export const mockSeedById = (id: string) => { const it = MOCK_IDS.get(id); return it ? toSeed(it) : undefined; };
export const isMockItemId = (id: string) => MOCK_IDS.has(id) || BANK_OBJECTIVE_IDS.has(id);

/** Questions and tasks of one section, for the honest labels. */
export function sectionCounts(f: MockFormMeta, s: MockSectionMeta) {
  const its = sectionItems(mockItemsOf(f), s);
  return {
    tasks: its.length,
    questions: its.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0),
    objective: its.some(isObjectiveMock),
  };
}

/** RR-458 · "short mock" when a section has fewer tasks than the real one, or a part of the real test is missing. */
export function shortMockNotes(f: MockFormMeta): string[] {
  const notes: string[] = [];
  for (const s of f.sections) {
    if (!s.officialTasks) continue;
    const c = sectionCounts(f, s);
    const have = s.skill === "KNOWLEDGE" ? c.questions : c.tasks;
    if (have < s.officialTasks) notes.push(`${s.label}: ${have} of about ${s.officialTasks} ${s.skill === "KNOWLEDGE" ? "questions" : "tasks"}`);
  }
  for (const m of f.missing ?? []) notes.push(`no ${m} (not in our bank)`);
  return notes;
}
export const isShortMock = (f: MockFormMeta) => shortMockNotes(f).length > 0;

/** RR-458 A4 · ONE line naming every mock that exists, for the home page, pricing and the mock list. */
export function mockListLine(): string {
  return MOCK_FORMS.map((f) => (isShortMock(f) ? `${f.name} (short mock)` : f.name)).join(", ");
}

/** The real test's size and pass mark, as information only. */
export function realTestLine(f: MockFormMeta): string | null {
  if (!f.realTest || !f.passMark) return null;
  return `The real ${f.realTest.name} has ${f.realTest.total} questions, ${f.realTest.scored} of them scored, and needs ${f.passMark} correct; this is practice, not an official result.`;
}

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
  wordRange?: WordRange;
  prepSeconds?: number;
  speakSeconds?: number;
}

export function mockClipUrl(it: Pick<MockItem, "title" | "audioUrl">): string {
  return it.audioUrl ?? `/audio/no/mock/${it.title}.mp3`;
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
  modelAnswer?: { text: string; markingPoints: string[]; comingSoon?: boolean };
}

/** Mark every objective question of one form against the server-held keys. `answers` is {itemId: {questionId:
 *  optionId}} from the browser; nothing else from the request is used. A question left blank is wrong. */
export function gradeMockObjective(f: Pick<MockFormMeta, "exam" | "form" | "source" | "omitTitles">,answers: Record<string, Record<string, string>>) {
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
