// RR-458 / RR-458b gate · AlmiNorwegian: a mock for every exam, the countdown standard, and the writing counters.
//
//   npx tsx scripts/gates/rr458-mocks.mts             GREEN on the real sources, or exit 1 with the rule that failed
//   npx tsx scripts/gates/rr458-mocks.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is caught by
//                                                     ITS OWN rule
//
//  M1 EVERY EXAM  every exam the site offers (registry ALL_EXAMS) has a timed mock, and every section of it has items
//  M2 MINUTES     every section has minutes (a task clock: every task has seconds); the bank-built mocks use the official
//                 times (OFFICIAL_MINUTES below, URL + date read); a knowledge mock has the real test's scored questions
//                 and pass mark
//  M3 COUNTDOWN   the runner shows a countdown (role="timer"), stores each section's deadline (saveDeadline, keyed by mock
//                 and section) so a reload keeps it, ends the section at zero by itself ("Time is up for this section")
//                 and locks the inputs at zero
//  M4 AWAY        a section whose deadline passed while the learner was away is NEVER submitted silently: resumeView says
//                 "expired" (also when the deadline is unreadable), the runner shows "Time ran out for this section while
//                 you were away" with "Submit what I had" and "Start this section again", and only a click resolves it
//  M5 RESUME      an unfinished mock with time left: the start page offers "Resume mock" and "Start a new mock"
//  M6 HONEST      every page that lists mocks names what exists (mockListLine names every form; home, pricing and /mock
//                 use it); a smaller-than-real mock is labelled "short mock"; no page says the real Statsborgerprøven has
//                 32 questions; every exam's old /practice/<exam>/mock URL points at its own mock
//  M7 BANK        a bank-built mock: every key is one of its options; nothing a page sends holds a key, explanation,
//                 transcript or model answer; a mock objective id is unknown to the practice route; a writing task id is
//                 the bank id the AI grader loads; the browser runner imports no value from lib/no/mocks (the keys)
//  M8 AUDIO       every bank-built listening task plays an existing, non-empty pre-rendered clip
//  W1 UNIT        RR-458b D1: Norskprøven writing lengths are words (HK-dir); the practice composer and the mock runner count
//                 words with countWords() and show the target in words; every writing exam has an official-unit record
//  W2 FLOOR       RR-458b D2: a real-words minimum before AI feedback, on the server (/api/no/grade, before any AI call)
//                 and on screen (composer and mock runner): a row of dashes is not gradable
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNNER = "src/components/no/MockFormRunner.tsx";
const COMPOSER = "src/components/no/ProductiveComposer.tsx";
const ROUTE = "src/app/api/no/grade/route.ts";
const REDIRECT = "src/app/(app)/practice/[exam]/mock/page.tsx";
const LIST_PAGES = ["src/app/page.tsx", "src/app/pricing/page.tsx", "src/app/mock/page.tsx"];
const FILES = [RUNNER, COMPOSER, ROUTE, REDIRECT, ...LIST_PAGES, "src/app/mock/[form]/page.tsx", "src/lib/no/registry.ts"];

// the official times, read 18 Dec 2026 (also recorded in src/lib/no/mocks.ts OFFICIAL)
//  reading 75 min:   https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-reading-test
//  listening 30–60:  …/about-the-listening-test (45 sits inside the range; RR-463 B1–B2: 60, the official maximum)
//  writing 90 min (A1–A2, A2–B1, 3 tasks); 120 min (B1–B2, 2 tasks, RR-463): …/about-the-writing-test
//  Bergenstesten two parts of 2.5 hours: https://www.folkeuniversitetet.no/en/bergenstesten
//  Samfunnskunnskapsprøven 60 min, 34 scored of 38, 26 to pass: https://prove.hkdir.no/en/social-studies-test/read-about-the-test-social-studies
//  Statsborgerprøven 60 min, 32 scored of 36, 24 to pass: https://prove.hkdir.no/en/norwegian-citizenship-test/read-about-the-test-citizenship-test
const OFFICIAL_MINUTES: Record<string, number[]> = {
  "norskprove-a1a2": [75, 45, 90],
  "norskprove-a2b1": [75, 45, 90],
  "norskprove-b1b2": [75, 60, 120],
  bergenstesten: [150, 150],
  samfunnskunnskapsproven: [60],
  "statsborgerproven-a": [60],
  "statsborgerproven-b": [60],
};
const OFFICIAL_KNOWLEDGE: Record<string, { scored: number; pass: number }> = {
  STATSBORGERPROVEN: { scored: 32, pass: 24 },
  SAMFUNNSKUNNSKAP: { scored: 34, pass: 26 },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
async function load<T = Any>(spec: string): Promise<T | null> {
  try {
    return (await import(spec)) as T;
  } catch {
    return null;
  }
}
const mocksMod = await load("../../src/lib/no/mocks");
const clockMod = await load("../../src/lib/no/mock-clock");
const wordMod = await load("../../src/lib/no/word-count");
const itemsMod = await load("../../src/lib/no/items");
const registry = await load("../../src/lib/no/registry");

type Kv = { m: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const memKv = (): Kv => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

type World = {
  exams: { slug: string; exam: string }[];
  forms: Any[];
  itemsOf: (f: Any) => Any[];
  project: (it: Any) => unknown;
  mockId: (it: Any) => string;
  listLine: () => string;
  shortNotes: (f: Any) => string[];
  clock: Any | null;
  countWords: ((s: string) => number) | null;
  gradable: ((s: string) => number) | null;
  minChars: number | null;
  units: Record<string, { unit: string | null; source: string; read: string }> | null;
  getItemById: (id: string) => Any;
  isMockItemId: ((id: string) => boolean) | null;
  files: Map<string, string>;
  missingAudio: Set<string>;
};

const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const between = (src: string, a: string, b: string) => { const i = src.indexOf(a); if (i < 0) return ""; const j = src.indexOf(b, i + 1); return src.slice(i, j < 0 ? undefined : j); };
const sectionOf = (items: Any[], s: Any) => items.filter((i) => i.skill === s.skill || (s.also ?? []).includes(i.skill));

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  const add = (r: string, m: string) => bad.push([r, m]);
  // M1
  for (const e of w.exams) {
    const forms = w.forms.filter((f) => f.examSlug === e.slug);
    if (!forms.length) { add("M1", `${e.slug} is offered but has no mock`); continue; }
    for (const f of forms) for (const s of f.sections) if (!sectionOf(w.itemsOf(f), s).length) add("M1", `${f.slug} section ${s.label} has no items`);
  }
  // M2
  for (const f of w.forms) {
    for (const s of f.sections) if (!(Number(s.minutes) > 0)) add("M2", `${f.slug} section ${s.label} has no minutes`);
    if (f.clock === "task") for (const it of w.itemsOf(f)) if (!(Number(it.payload?.speakSeconds) > 0)) add("M2", `${f.slug} task ${it.title} has no seconds`);
    const want = OFFICIAL_MINUTES[f.slug];
    if (f.source === "bank" && !want) add("M2", `${f.slug} is built from the bank but has no official time in this gate`);
    if (want && f.sections.map((s: Any) => s.minutes).join("/") !== want.join("/")) add("M2", `${f.slug} minutes ${f.sections.map((s: Any) => s.minutes).join("/")}, official ${want.join("/")}`);
    const k = OFFICIAL_KNOWLEDGE[f.exam];
    if (k) {
      const q = w.itemsOf(f).reduce((n: number, i: Any) => n + (i.payload?.questions?.length ?? 0), 0);
      if (q !== k.scored) add("M2", `${f.slug} has ${q} questions, the real test scores ${k.scored}`);
      if (f.passMark !== k.pass) add("M2", `${f.slug} pass mark ${f.passMark}, the real test needs ${k.pass}`);
    }
  }
  const runner = w.files.get(RUNNER) ?? "";
  const rc = code(runner);
  // M3
  if (!/role="timer"/.test(rc)) add("M3", "the runner shows no countdown (role=\"timer\")");
  if (!/saveDeadline\(window\.localStorage, form\.slug, steps\[i\]\.key/.test(rc)) add("M3", "the runner does not store each section's deadline (saveDeadline keyed by mock and section)");
  if (!/phase === "running" && endsAt > 0 && now >= endsAt\) endStep\(\)/.test(rc)) add("M3", "a section does not end by itself at zero");
  if (!rc.includes("Time is up for this section")) add("M3", "no \"Time is up for this section\" notice");
  if (!/const locked = phase !== "running" \|\| remaining === 0/.test(rc) || (rc.match(/disabled=\{locked\}/g) ?? []).length < 2) add("M3", "the inputs do not lock at zero");
  if (!w.clock) add("M3", "src/lib/no/mock-clock.ts is missing: no deadline survives a reload");
  else {
    const kv = memKv();
    const t0 = 1_000_000;
    w.clock.saveState(kv, "x", { idx: 1, answers: { a: { q1: "b" } }, texts: {}, plays: {} });
    w.clock.saveDeadline(kv, "x", "LISTENING", t0 + 60_000);
    const v = w.clock.resumeView(kv, "x", ["READING", "LISTENING", "WRITING"], t0 + 1_000);
    if (v.kind !== "running" || v.endsAt !== t0 + 60_000 || v.saved?.answers?.a?.q1 !== "b") add("M3", `a reload with time left gives ${JSON.stringify(v).slice(0, 80)}, expected running to the same deadline with the answers`);
  }
  // M4
  if (!w.clock) add("M4", "src/lib/no/mock-clock.ts is missing: an expired section cannot be told apart");
  else {
    const kv = memKv();
    w.clock.saveState(kv, "x", { idx: 0, answers: {}, texts: {}, plays: {} });
    w.clock.saveDeadline(kv, "x", "READING", 5_000);
    const v = w.clock.resumeView(kv, "x", ["READING", "WRITING"], 9_000);
    if (v.kind !== "expired") add("M4", `a section past its deadline resumes as "${v.kind}", expected "expired" (the learner's choice)`);
    const kv2 = memKv();
    w.clock.saveState(kv2, "x", { idx: 0, answers: {}, texts: {}, plays: {} });
    const v2 = w.clock.resumeView(kv2, "x", ["READING", "WRITING"], 9_000);
    if (v2.kind !== "expired") add("M4", `a section with no readable deadline resumes as "${v2.kind}", expected "expired"`);
    const r1 = w.clock.resolveAway("restart", 0, [600, 300], 10_000);
    if (r1.next !== "step" || r1.idx !== 0 || r1.endsAt !== 610_000) add("M4", `"Start this section again" gives ${JSON.stringify(r1)}`);
    const r2 = w.clock.resolveAway("submit", 1, [600, 300], 10_000);
    if (r2.next !== "finish") add("M4", `"Submit what I had" on the last section gives ${JSON.stringify(r2)}, expected finish`);
  }
  const mount = between(rc, "const v = resumeView(", "function restore");
  if (!/if \(v\.kind === "expired"\) \{\s*restore\(v\.saved\);\s*setPhase\("away"\);\s*\}/.test(mount) || /finish\(|endStep\(|chooseAway\(/.test(mount)) add("M4", "an expired section is not sent to the away choice (or is resolved without the learner)");
  const away = between(rc, `if (phase === "away")`, `if (phase === "done")`);
  for (const t of ["Time ran out for this section while you were away", "Submit what I had", "Start this section again"]) if (!away.includes(t)) add("M4", `the away view lacks "${t}"`);
  const calls = [...rc.matchAll(/chooseAway\(/g)].length;
  const clicks = [...rc.matchAll(/onClick=\{\(\) => chooseAway\("(submit|restart)"\)\}/g)].length;
  if (clicks !== 2 || calls !== clicks + 1) add("M4", `chooseAway is called ${calls - 1} time(s), only ${clicks} from a click`);
  // M5
  const intro = between(rc, `if (phase === "intro")`, `if (phase === "away")`);
  if (!/saved\.kind === "running"/.test(intro) || !intro.includes("Resume mock") || !intro.includes("Start a new mock")) add("M5", "an unfinished mock does not offer \"Resume mock\" and \"Start a new mock\"");
  // M6
  const line = w.listLine();
  for (const f of w.forms) if (!line.includes(f.name)) add("M6", `mockListLine() does not name ${f.name}`);
  for (const f of w.forms) if (w.shortNotes(f).length && !line.includes(`${f.name} (short mock)`)) add("M6", `${f.slug} is smaller than the real test but not labelled a short mock`);
  for (const p of LIST_PAGES) if (!/mockListLine\(\)/.test(code(w.files.get(p) ?? ""))) add("M6", `${p} does not list the mocks from mockListLine()`);
  for (const [p, s] of w.files) if (/Statsborgerprøven has 32 questions/.test(s)) add("M6", `${p} says the real Statsborgerprøven has 32 questions (it has 36, 32 scored)`);
  const redirect = w.files.get(REDIRECT) ?? "";
  for (const e of w.exams) {
    const target = w.forms.find((f) => f.examSlug === e.slug)?.slug;
    if (target && !new RegExp(`["']?${e.slug}["']?:\\s*"/mock/${target}"`).test(redirect)) add("M6", `/practice/${e.slug}/mock does not point at /mock/${target}`);
  }
  if (/mockMinutes/.test(w.files.get("src/lib/no/registry.ts") ?? "")) add("M6", "the registry still carries unused mockMinutes (30 min for the 60-minute knowledge tests)");
  // M7 + M8
  const bank = w.forms.filter((f) => f.source === "bank");
  if (!bank.length) add("M7", "no mock is built from the bank");
  for (const f of bank) for (const it of w.itemsOf(f)) {
    for (const q of it.payload?.questions ?? []) if (!q.answer || !q.options.some((o: Any) => o.id === q.answer)) add("M7", `${f.slug} ${it.title} ${q.id}: key "${q.answer}" is not an option`);
    const sent = JSON.stringify(w.project(it));
    for (const key of ['"answer"', '"explanation"', '"audioScript"', '"modelAnswer"', '"markingPoints"']) if (sent.includes(key)) add("M7", `${f.slug} ${it.title}: the page would send ${key}`);
    const id = w.mockId(it);
    if (it.taskType === "MCQ_SINGLE") {
      if (w.getItemById(id)) add("M7", `${f.slug} ${it.title}: the practice route can mark mock item ${id}`);
      if (w.isMockItemId && !w.isMockItemId(id)) add("M7", `${f.slug} ${it.title}: isMockItemId does not know ${id}`);
    } else if (w.getItemById(id)?.taskType !== it.taskType) add("M7", `${f.slug} ${it.title}: the AI grader cannot load ${id}`);
    if (it.skill === "LISTENING") {
      const url = (w.project(it) as Any).audioUrl as string | undefined;
      const p = url ? join(ROOT, "public", url) : "";
      if (!url || w.missingAudio.has(url) || !existsSync(p) || statSync(p).size === 0) add("M8", `${f.slug} ${it.title}: no clip at ${url}`);
    }
  }
  if (/import\s+\{[^}]*\}\s+from\s+"@\/lib\/no\/mocks"/.test(runner.replace(/import type \{[^}]*\} from "@\/lib\/no\/mocks";/g, ""))) add("M7", "the browser runner imports a value from lib/no/mocks (the answer keys would ship in the bundle)");
  // W1
  const comp = code(w.files.get(COMPOSER) ?? "");
  if (!w.countWords || w.countWords("Jeg bor i Oslo — det er fint.") !== 7) add("W1", "countWords() is missing or counts a dash as a word");
  if (!/const wordCount = countWords\(text\)/.test(comp) || /text\.trim\(\)\.length/.test(comp)) add("W1", "the practice composer does not count words with countWords()");
  if (!/\{wordCount\} words · target \{d\.charBand\.min\}–\{d\.charBand\.max\} \{BAND_UNIT\}/.test(comp)) add("W1", "the practice composer does not show its target in words");
  if (!/aim for \$\{it\.wordRange\[0\]\}–\$\{it\.wordRange\[1\]\} words/.test(rc)) add("W1", "the mock runner does not show its target in words");
  for (const ex of ["NORSKPROVE_A1A2", "NORSKPROVE_A2B1", "NORSKPROVE_B1B2", "BERGENSTEST"]) {
    const u = w.units?.[ex];
    if (!u || !u.source.startsWith("https://") || !/^\d{4}-\d{2}-\d{2}$/.test(u.read)) add("W1", `${ex} has no official writing-unit record (URL + date)`);
    else if (u.unit === "characters") add("W1", `${ex} is officially in characters, but the composer counts words`);
  }
  // W2
  const dashes = "— — — — — — — — — — — — — — — — — —";
  if (!w.gradable || w.minChars === null) add("W2", "gradableLength / MIN_GRADE_CHARS are missing");
  else {
    if (w.gradable(dashes) >= w.minChars) add("W2", `a row of dashes measures ${w.gradable(dashes)}, at or over the floor ${w.minChars}`);
    if (w.gradable("Jeg bor i Oslo og liker det godt") < w.minChars) add("W2", "a real sentence is under the floor");
  }
  const route = code(w.files.get(ROUTE) ?? "");
  const floorAt = route.search(/if \(gradableLength\(response\) < MIN_GRADE_CHARS\)/);
  const aiAt = route.search(/getAnthropicClient\(\)/);
  if (floorAt < 0 || (aiAt >= 0 && floorAt > aiAt)) add("W2", "/api/no/grade does not check the real-words floor before the AI call");
  if (/response\.length < 20/.test(route)) add("W2", "/api/no/grade still measures raw characters");
  if (!/const canGrade = gradableLength\(text\) >= MIN_GRADE_CHARS/.test(comp)) add("W2", "the composer does not check the real-words floor on screen");
  if (!/if \(gradableLength\(text\) < MIN_GRADE_CHARS\) \{ setAi/.test(rc) || /text\.length < 20/.test(rc)) add("W2", "the mock runner does not check the real-words floor before the AI grader");
  return bad;
}

function world(): World {
  const files = new Map(FILES.map((p) => [p, existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n") : ""] as [string, string]));
  const m = mocksMod ?? ({} as Any);
  return {
    exams: (registry?.ALL_EXAMS ?? []).map((e: Any) => ({ slug: e.slug, exam: e.exam })),
    forms: JSON.parse(JSON.stringify(m.MOCK_FORMS ?? [])),
    itemsOf: (f) => m.mockItemsOf?.(f) ?? [],
    project: (it) => m.toClientItem?.(it) ?? {},
    mockId: (it) => m.mockId?.(it) ?? "",
    listLine: () => m.mockListLine?.() ?? "",
    shortNotes: (f) => m.shortMockNotes?.(f) ?? [],
    clock: clockMod,
    countWords: wordMod?.countWords ?? null,
    gradable: wordMod?.gradableLength ?? null,
    minChars: typeof wordMod?.MIN_GRADE_CHARS === "number" ? wordMod.MIN_GRADE_CHARS : null,
    units: wordMod?.OFFICIAL_WRITING_UNIT ?? null,
    getItemById: (id) => itemsMod?.getItemById?.(id),
    isMockItemId: m.isMockItemId ?? null,
    files,
    missingAudio: new Set(),
  };
}

const swap = (w: World, p: string, a: string | RegExp, b: string) => {
  const s = w.files.get(p) ?? "";
  const out = s.replace(a, b);
  if (out === s) throw new Error(`fault did not change ${p}: ${a}`);
  w.files.set(p, out);
};
const firstBank = (w: World, skill: string) => { for (const f of w.forms.filter((x) => x.source === "bank")) { const it = w.itemsOf(f).find((i) => i.skill === skill); if (it) return { f, it }; } throw new Error("no bank item"); };

const FAULTS: Record<string, [string, (w: World) => void]> = {
  "m1-no-mock": ["M1", (w) => { w.forms = w.forms.filter((f) => f.examSlug !== "samfunnskunnskapsproven"); }],
  "m2-no-minutes": ["M2", (w) => { w.forms.find((f) => f.slug === "norskprove-a1a2").sections[1].minutes = 0; }],
  "m2-not-official": ["M2", (w) => { w.forms.find((f) => f.slug === "norskprove-a2b1").sections[0].minutes = 60; }],
  "m2-pass-mark": ["M2", (w) => { w.forms.find((f) => f.slug === "samfunnskunnskapsproven").passMark = 24; }],
  "m3-no-timer": ["M3", (w) => swap(w, RUNNER, 'role="timer"', 'role="status"')],
  "m3-no-store": ["M3", (w) => swap(w, RUNNER, "saveDeadline(window.localStorage, form.slug, steps[i].key, deadline);", "")],
  "m3-reload-resets": ["M3", (w) => { const c = w.clock; w.clock = { ...c, resumeView: () => ({ kind: "none" }) }; }],
  "m3-no-lock": ["M3", (w) => swap(w, RUNNER, 'const locked = phase !== "running" || remaining === 0;', 'const locked = phase !== "running";')],
  "m4-silent": ["M4", (w) => { const c = w.clock; w.clock = { ...c, resumeView: (kv: Any, s: string, k: string[], now: number) => { const v = c.resumeView(kv, s, k, now); return v.kind === "expired" ? { kind: "running", saved: v.saved, endsAt: now - 1 } : v; } }; }],
  "m4-auto-submit": ["M4", (w) => swap(w, RUNNER, 'restore(v.saved);\n      setPhase("away");', 'restore(v.saved);\n      void finish();')],
  "m4-one-choice": ["M4", (w) => swap(w, RUNNER, /Start this section again/g, "Continue")],
  "m4-auto-choice": ["M4", (w) => swap(w, RUNNER, "  if (phase === \"done\")", "  if (phase === \"away\") chooseAway(\"submit\");\n  if (phase === \"done\")")],
  "m5-no-resume": ["M5", (w) => swap(w, RUNNER, /Resume mock/g, "Continue")],
  "m6-old-copy": ["M6", (w) => swap(w, "src/app/pricing/page.tsx", /`A timed mock for every exam, with a countdown: \$\{mockListLine\(\)\}`/, '"Timed mocks: Statsborgerprøven-style A and B and a Norskprøven B1–B2-style written mock"')],
  "m6-unnamed": ["M6", (w) => { const f = w.listLine; w.listLine = () => f().replace("Bergenstesten-style written mock", "Bergenstesten"); }],
  "m6-false-claim": ["M6", (w) => swap(w, "src/app/mock/[form]/page.tsx", "{realTestLine(form)", "{\" The real Statsborgerprøven has 32 questions.\"}{realTestLine(form)")],
  "m6-redirect": ["M6", (w) => swap(w, REDIRECT, '  bergenstesten: "/mock/bergenstesten",\n', "")],
  "m7-key": ["M7", (w) => { const { f, it } = firstBank(w, "READING"); const its = w.itemsOf(f).map((x) => (x === it ? { ...x, payload: { ...x.payload, questions: [{ ...x.payload.questions[0], answer: "z" }] } } : x)); const o = w.itemsOf; w.itemsOf = (g) => (g.slug === f.slug ? its : o(g)); }],
  "m7-leak": ["M7", (w) => { const p = w.project; w.project = (it) => ({ ...(p(it) as object), questions: it.payload.questions }); }],
  "m7-practice-door": ["M7", (w) => { const g = w.getItemById; w.getItemById = (id) => (id.startsWith("mock:") ? { taskType: "MCQ_SINGLE" } : g(id)); }],
  "m7-bundle": ["M7", (w) => swap(w, RUNNER, 'import type { MockClientItem, MockFormMeta, MockMark, MockReveal } from "@/lib/no/mocks";', 'import { MOCK_FORMS, type MockClientItem, type MockFormMeta, type MockMark, type MockReveal } from "@/lib/no/mocks";')],
  "m8-audio": ["M8", (w) => { const { f, it } = firstBank(w, "LISTENING"); w.missingAudio.add((w.project(it) as Any).audioUrl); void f; }],
  "w1-chars": ["W1", (w) => swap(w, COMPOSER, "const wordCount = countWords(text);", "const wordCount = text.trim().length;")],
  "w1-label": ["W1", (w) => swap(w, COMPOSER, "{d.charBand.max} {BAND_UNIT}", "{d.charBand.max}")],
  "w1-runner-label": ["W1", (w) => swap(w, RUNNER, "${it.wordRange[1]} words", "${it.wordRange[1]}")],
  "w1-dash": ["W1", (w) => { w.countWords = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0); }],
  "w1-no-source": ["W1", (w) => { w.units = { ...(w.units ?? {}) }; delete w.units.BERGENSTEST; }],
  "w2-route": ["W2", (w) => swap(w, ROUTE, "if (gradableLength(response) < MIN_GRADE_CHARS) {", "if (response.length < 20) {")],
  "w2-floor": ["W2", (w) => { w.gradable = (s) => s.trim().length; }],
  "w2-composer": ["W2", (w) => swap(w, COMPOSER, "const canGrade = gradableLength(text) >= MIN_GRADE_CHARS;", "const canGrade = text.trim().length >= 20;")],
  "w2-runner": ["W2", (w) => swap(w, RUNNER, "if (gradableLength(text) < MIN_GRADE_CHARS) { setAi", "if (text.length < 20) { setAi")],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (!red) {
  const w = world();
  const bank = w.forms.filter((f) => f.source === "bank");
  console.log(`\n=== RR-458 mocks gate — ${w.exams.length} exams · ${w.forms.length} mocks (${bank.length} from the bank: ${bank.map((f) => `${f.slug} ${w.itemsOf(f).length}`).join(" · ")}) ===`);
  const bad = check(w);
  if (bad.length) {
    for (const [r, m] of bad.slice(0, 60)) console.error(`  ✗ ${r.padEnd(3)} ${m}`);
    const by = bad.reduce<Record<string, number>>((a, [r]) => ({ ...a, [r]: (a[r] ?? 0) + 1 }), {});
    console.error(`\nRED — ${bad.length} problem(s): ${Object.entries(by).map(([r, n]) => `${r}×${n}`).join(" ")}`);
    process.exit(1);
  }
  console.log("✓ M1 every exam has a mock · M2 official minutes · M3 countdown survives a reload, ends at zero · M4 never submitted silently while away · M5 resume or start new · M6 pages name what exists · M7 bank keys, no leak · M8 clips · W1 words, as official · W2 real-words floor, server and screen");
  process.exit(0);
}
const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
let missed = 0;
for (const n of names) {
  if (!FAULTS[n]) { console.error(`unknown fault ${n}; known: ${Object.keys(FAULTS).join(", ")}`); process.exit(2); }
  const [rule, inject] = FAULTS[n];
  const w = world();
  inject(w);
  const hit = check(w).filter(([r]) => r === rule);
  if (hit.length) console.log(`RED   --red=${n.padEnd(17)} → ${rule}  ${hit[0][1]}`);
  else { missed++; console.error(`GREEN --red=${n} — NOT caught by ${rule} (the gate is blind to this fault)`); }
}
if (missed) { console.error(`\n✗ ${missed} injected fault(s) were not caught`); process.exit(1); }
console.log(`\n✓ all ${names.length} injected fault(s) turned the gate RED by their own rule`);
