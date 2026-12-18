// RR-443 · AlmiNorwegian mocks gate. Reads what production consumes: src/data/mocks.json (through MOCK_ITEMS), the
// practice bundles, public/audio/no/mock, the mock page modules, lib/no/mocks.ts and lib/no/play-once.ts.
//
//   npx tsx scripts/gates/rr443-mock.mts             GREEN on the real sources, or exit 1
//   npx tsx scripts/gates/rr443-mock.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is caught
//                                                    by ITS OWN rule
//
//  D1 COUNTS    questions (Knowledge, Reading, Listening) and tasks (Writing, Speaking) per exam equal the pack's
//               summary; Statsborgerprøven forms A and B have 32 questions each
//  D2 OPTIONS   Reading 4 options, Listening and Knowledge 3; every answer is one of its options
//  D3 BALANCE   answer positions per exam × option count differ by at most 1
//  D4 AUDIO     every mock listening item has a non-empty public/audio/no/mock/<title>.mp3, and the page points at it
//  D5 ONCE      a fragment plays once, after the reading time (the state machine driven through every event); the live
//               view uses PlayOnceFragment and no <audio>; the player has no controls, loop or seek and asks mayPlay();
//               no transcript in the live view, transcripts in the review; reading time ≈ 25 s
//  D6 MODEL     every writing/speaking task has a model answer and marking points, and the review shows them
//  D7 UNIQUE    no two mock items share a title, no mock title is a practice title, no stable-id collision
//  D8 NO TTS    no module reachable from the mock pages uses the browser speech API, TtsAudio, or a TTS/AI SDK
//  D9 NO LEAK   what a mock page sends holds no answer, explanation, transcript, model answer or marking point
//  D10 ACCESS   the mock page and its marking route check hasPaidAccess; practice /api/no/submit refuses mock items
//  D11 TIMES    Statsborgerprøven 60 min; Norskprøven B1–B2 Reading 75, Listening 60, Writing 120 (RR-463: the official
//               HK-dir times, was the RR-443 command's 60/45/75); Muntlig one clock per task
//               on the task's own speaking seconds
//  D12 CLOCK    the runner shows a countdown (role="timer"), ends a step when it reaches 0, and the last step's end
//               submits the mock; the mock route is posted once, with the whole form
//  D13 RESULT   raw results only: Statsborgerprøven says "x of 32 (the real test needs 24)" (RR-458: Samfunnskunnskapsprøven
//               26); no pass/fail verdict
//  D14 AI       writing/speaking answers go to the existing AI grader (gradeProductive → /api/no/grade); no self-rating
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LISTEN_READ_SECONDS, MOCK_FORMS, MOCK_ITEMS, mockId, mockItemsOf, toClientItem, type MockFormMeta, type MockItem } from "../../src/lib/no/mocks";
import { nextPlayState, type PlayEvent, type PlayState } from "../../src/lib/no/play-once";
import { assertNoIdCollisions } from "../../src/lib/no/items";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE_ENTRIES = ["src/app/mock/page.tsx", "src/app/mock/[form]/page.tsx"];
const RUNNER = "src/components/no/MockFormRunner.tsx";
const PLAYER = "src/components/no/PlayOnceFragment.tsx";
const LIVE_IMPORT = /^(@anthropic-ai\/sdk|openai|@ai-sdk\/|ai$|edge-tts|microsoft-cognitiveservices-speech-sdk|@google-cloud\/text-to-speech|elevenlabs)/;
const SPEECH_API = /\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b/;
const OPTIONS: Record<string, number> = { READING: 4, LISTENING: 3, KNOWLEDGE: 3 };
const MINUTES: Record<string, number[]> = { "statsborgerproven-a": [60], "statsborgerproven-b": [60], "norskprove-b1b2": [75, 60, 120] };
const FORM_QUESTIONS: Record<string, number> = { "statsborgerproven-a": 32, "statsborgerproven-b": 32 };

type Summary = Record<string, { counts: Record<string, number> }>;
const summary: Summary = JSON.parse(readFileSync(join(ROOT, "scripts", "seed", "raw", "mocks", "alminorwegian_mocks_content.json"), "utf8")).summary;
const practiceTitles = new Set<string>();
for (const f of readdirSync(join(ROOT, "src", "data", "items")).filter((f) => f.endsWith(".json")))
  for (const it of JSON.parse(readFileSync(join(ROOT, "src", "data", "items", f), "utf8"))) practiceTitles.add(it.title);

function pageSources(): Map<string, string> {
  const out = new Map<string, string>();
  const queue = PAGE_ENTRIES.map((p) => join(ROOT, p));
  while (queue.length) {
    const file = queue.shift()!;
    if (out.has(file)) continue;
    const src = readFileSync(file, "utf8");
    out.set(file, src);
    for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      const spec = m[1] ?? m[2];
      let base: string | null = null;
      if (spec.startsWith("@/")) base = join(ROOT, "src", spec.slice(2));
      else if (spec.startsWith(".")) base = resolve(dirname(file), spec);
      if (!base) { out.set(`${file}::${spec}`, `__PACKAGE__ ${spec}`); continue; }
      for (const cand of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
        if (existsSync(cand) && statSync(cand).isFile() && /\.(ts|tsx)$/.test(cand)) { queue.push(cand); break; }
      }
    }
  }
  return out;
}

type World = {
  mock: MockItem[];
  forms: MockFormMeta[];
  missingAudio: Set<string>;
  sources: Map<string, string>;
  next: (s: PlayState, e: PlayEvent) => PlayState;
  readSeconds: number;
  project: (it: MockItem) => unknown;
  files: Map<string, string>;
  ids: () => void;
};

const EVENTS: PlayEvent[] = ["press", "readDone", "started", "ended", "failed"];
function reach(next: World["next"], from: PlayState): Set<PlayState> {
  const seen = new Set<PlayState>([from]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of EVENTS) { const t = next(cur, e); if (!seen.has(t)) { seen.add(t); queue.push(t); } }
  }
  return seen;
}
const norm = (p: string) => p.replace(/\\/g, "/");
const fileOf = (w: World, tail: string) => [...w.sources.entries()].find(([p]) => norm(p).endsWith(tail));
const between = (src: string, a: string, b: string) => { const i = src.indexOf(a); if (i < 0) return ""; const j = src.indexOf(b, i + 1); return src.slice(i, j < 0 ? undefined : j); };
const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

function check(w: World): string[] {
  const f: string[] = [];
  // D1
  for (const [exam, s] of Object.entries(summary)) {
    const its = w.mock.filter((i) => i.exam === exam);
    for (const [skill, want] of Object.entries(s.counts)) {
      const xs = its.filter((i) => i.skill === skill);
      const got = OPTIONS[skill] ? xs.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0) : xs.length;
      if (got !== want) f.push(`D1 COUNTS    ${exam} ${skill}: ${got}, summary says ${want}`);
    }
  }
  for (const form of w.forms) {
    const want = FORM_QUESTIONS[form.slug];
    if (want === undefined) continue;
    const got = w.mock.filter((i) => i.exam === form.exam && i.mockForm === form.form).reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0);
    if (got !== want) f.push(`D1 COUNTS    ${form.slug}: ${got} questions, expected ${want}`);
  }
  // D2 + D3
  const pos = new Map<string, number[]>();
  for (const it of w.mock) for (const q of it.payload.questions ?? []) {
    const want = OPTIONS[it.skill];
    if (q.options.length !== want) f.push(`D2 OPTIONS   ${it.title} ${q.id} has ${q.options.length} options, expected ${want}`);
    const p = q.options.findIndex((o) => o.id === q.answer);
    if (p < 0) { f.push(`D2 OPTIONS   ${it.title} ${q.id} answer "${q.answer}" is not an option`); continue; }
    const k = `${it.exam}/${q.options.length}`;
    const arr = pos.get(k) ?? Array(q.options.length).fill(0);
    arr[p]++;
    pos.set(k, arr);
  }
  for (const [k, arr] of pos) if (Math.max(...arr) - Math.min(...arr) > 1) f.push(`D3 BALANCE   ${k}-option answer positions ${arr.join("/")} differ by more than 1`);
  // D4
  for (const it of w.mock.filter((i) => i.skill === "LISTENING")) {
    const p = join(ROOT, "public", "audio", "no", "mock", `${it.title}.mp3`);
    if (w.missingAudio.has(it.title) || !existsSync(p) || statSync(p).size === 0) f.push(`D4 AUDIO     ${it.title} has no clip at public/audio/no/mock/${it.title}.mp3`);
    const url = (w.project(it) as { audioUrl?: string }).audioUrl;
    if (url !== `/audio/no/mock/${it.title}.mp3`) f.push(`D4 AUDIO     ${it.title}: the page points at ${url}`);
  }
  // D5 (a) the state machine
  const canStartAudio = (s: PlayState) => w.next(s, "readDone") === "starting" && s !== "starting";
  for (const st of ["playing", "played"] as PlayState[])
    for (const r of reach(w.next, st)) if (r === "ready" || r === "reading" || r === "starting" || canStartAudio(r)) f.push(`D5 ONCE      after "${st}" the fragment can reach "${r}" and play again (a replay)`);
  for (const e of EVENTS) if (e !== "readDone" && w.next("ready", e) === "starting") f.push(`D5 ONCE      "${e}" starts the audio with no reading time`);
  const path: PlayState[] = ["ready"];
  for (const e of ["press", "readDone", "started", "ended"] as PlayEvent[]) path.push(w.next(path[path.length - 1], e));
  if (path.join(">") !== "ready>reading>starting>playing>played") f.push(`D5 ONCE      a fragment runs ${path.join(">")}, expected ready>reading>starting>playing>played`);
  if (w.readSeconds < 20 || w.readSeconds > 30) f.push(`D5 ONCE      reading time is ${w.readSeconds} s, expected about 25`);
  // D5 (b) the sources
  const runner = fileOf(w, RUNNER)?.[1] ?? "";
  const live = between(runner, "export function MockFormRunner", "function countOf") + between(runner, "function ProductiveTask", "function Review");
  const review = between(runner, "function Review", "function AiLine");
  if (!runner) f.push("D5 ONCE      MockFormRunner.tsx is not reachable from the mock page");
  if (/<audio\b/.test(live)) f.push("D5 ONCE      the live mock view renders an <audio> element (it can be replayed)");
  if (!/<PlayOnceFragment\b/.test(live)) f.push("D5 ONCE      the live mock view does not use PlayOnceFragment");
  if (/audioScript|\.transcript\b|\btranscript\s*=|<TtsAudio/.test(code(live))) f.push("D5 ONCE      the live mock view refers to a transcript");
  if (!/audioScript/.test(review)) f.push("D5 ONCE      the review no longer shows transcripts");
  const player = code(fileOf(w, PLAYER)?.[1] ?? "");
  if (!player) f.push("D5 ONCE      PlayOnceFragment.tsx is not reachable from the mock page");
  if (/<audio\b|\bcontrols\b|\bloop\b|currentTime\s*=(?!=)|playbackRate/.test(player)) f.push("D5 ONCE      PlayOnceFragment has a control, loop, seek or speed change");
  if (!/mayPlay\(/.test(player)) f.push("D5 ONCE      PlayOnceFragment does not ask mayPlay() before playing");
  // D6
  // RR-465 (owner, 18 Dec 2026): only these two tasks, whose pack answers were written for the old lengths, may show
  // "Model answer coming soon" instead of a model answer; any other task without one is still a failure
  const COMING_SOON = new Set(["NO-SK-MA-01", "NO-SK-MA-02"]);
  for (const it of w.mock.filter((i) => i.skill === "WRITING" || i.skill === "SPEAKING")) {
    const m = it.payload.modelAnswer;
    if (m?.comingSoon && !COMING_SOON.has(it.title)) f.push(`D6 MODEL     ${it.title} says "coming soon" but only ${[...COMING_SOON].join("/")} may`);
    if (!m?.text?.trim() && !(m?.comingSoon && COMING_SOON.has(it.title))) f.push(`D6 MODEL     ${it.title} has no model answer`);
    if (!(m?.markingPoints ?? []).length) f.push(`D6 MODEL     ${it.title} has no marking points`);
  }
  if (!/modelAnswer/.test(review) || !/markingPoints/.test(review)) f.push("D6 MODEL     the review does not show the model answer and marking points");
  // D7
  const seen = new Set<string>();
  for (const it of w.mock) {
    if (seen.has(it.title)) f.push(`D7 UNIQUE    duplicate mock title ${it.title}`);
    if (practiceTitles.has(it.title)) f.push(`D7 UNIQUE    mock title ${it.title} is also a practice title`);
    seen.add(it.title);
  }
  try { w.ids(); } catch (e) { f.push(`D7 UNIQUE    ${(e as Error).message.split("\n")[0]}`); }
  // D8
  for (const [file, src] of w.sources) {
    if (src.startsWith("__PACKAGE__ ")) {
      const spec = src.slice(12);
      if (LIVE_IMPORT.test(spec)) f.push(`D8 NO TTS    ${file.split("::")[0].replace(ROOT, ".")} imports ${spec}`);
      continue;
    }
    if (SPEECH_API.test(src)) f.push(`D8 NO TTS    ${file.replace(ROOT, ".")} uses the browser speech API`);
    if (/TtsAudio/.test(code(src))) f.push(`D8 NO TTS    ${file.replace(ROOT, ".")} uses the TtsAudio player`);
  }
  // D9
  for (const it of w.mock) {
    const sent = JSON.stringify(w.project(it));
    for (const key of ['"answer"', '"explanation"', '"audioScript"', '"modelAnswer"', '"markingPoints"'])
      if (sent.includes(key)) f.push(`D9 NO LEAK   ${it.title}: the mock page would send ${key}`);
  }
  // D10
  const page = fileOf(w, "src/app/mock/[form]/page.tsx")?.[1] ?? "";
  if (!/hasPaidAccess\(user\)/.test(page)) f.push("D10 ACCESS   the mock page does not check hasPaidAccess");
  const route = w.files.get("src/app/api/no/mock/submit/route.ts") ?? "";
  if (!/hasPaidAccess\(user\)/.test(route)) f.push("D10 ACCESS   /api/no/mock/submit does not check hasPaidAccess");
  const ga = w.files.get("src/lib/no/grade-attempt.ts") ?? "";
  if (!/if \(isMockItemId\(itemId\)\) return \{ ok: false/.test(ga)) f.push("D10 ACCESS   practice /api/no/submit does not refuse mock items");
  // D11
  for (const form of w.forms) {
    if (form.exam === "MUNTLIG_B1") {
      if (form.clock !== "task") f.push(`D11 TIMES    ${form.slug} is not clocked per task`);
      const its = w.mock.filter((i) => i.exam === "MUNTLIG_B1");
      for (const it of its) if (!(Number(it.payload.speakSeconds) > 0)) f.push(`D11 TIMES    ${it.title} has no speaking seconds`);
      const mins = Math.ceil(its.reduce((n, i) => n + (i.payload.speakSeconds ?? 0), 0) / 60);
      if (form.sections[0]?.minutes !== mins) f.push(`D11 TIMES    ${form.slug} says ${form.sections[0]?.minutes} min, its tasks add up to ${mins}`);
      continue;
    }
    if (form.clock !== "section") f.push(`D11 TIMES    ${form.slug} is not clocked per section`);
    if (!(form.slug in MINUTES)) continue; // RR-458: the bank-built mocks are timed by the official table in rr458-mocks.mts
    const got = form.sections.map((s) => s.minutes).join("/");
    if (got !== (MINUTES[form.slug] ?? []).join("/")) f.push(`D11 TIMES    ${form.slug} minutes ${got}, expected ${(MINUTES[form.slug] ?? []).join("/")}`);
  }
  const rc = code(runner);
  if (!/seconds:\s*it\.speakSeconds\b/.test(rc)) f.push("D11 TIMES    a Muntlig task's clock is not its own speaking seconds");
  if (!/seconds:\s*s\.minutes\s*\*\s*60\b/.test(rc)) f.push("D11 TIMES    a section's clock is not its minutes");
  // D12
  if (!/role="timer"/.test(rc)) f.push("D12 CLOCK    the runner shows no countdown (role=\"timer\")");
  if (!/now\s*>=\s*endsAt\)\s*endStep\(\)/.test(rc)) f.push("D12 CLOCK    the step does not end on its own when the clock reaches 0");
  if (!/if \(last\) \{\s*void finish\(\);/.test(rc)) f.push("D12 CLOCK    ending the last step does not submit the mock");
  if ((rc.match(/fetch\("\/api\/no\/mock\/submit"/g) ?? []).length !== 1 || !/form:\s*form\.slug,\s*answers:\s*answersRef\.current/.test(rc)) f.push("D12 CLOCK    the mock is not posted once with the whole form");
  // D13
  for (const form of w.forms) {
    const want = form.exam === "STATSBORGERPROVEN" ? 24 : form.exam === "SAMFUNNSKUNNSKAP" ? 26 : null; // RR-458: HK-dir 26 of 34
    if (form.passMark !== want) f.push(`D13 RESULT   ${form.slug} pass mark ${form.passMark}, expected ${want}`);
  }
  if (!/\{right\} of \{ms\.length\}/.test(review) || !/the real test needs \$\{form\.passMark\}/.test(review)) f.push("D13 RESULT   the review does not show \"x of N (the real test needs 24)\"");
  const verdict = /\b(you (have )?passed|you (have )?failed|bestått|ikke bestått|pass(ed)? the (mock|test)|official (score|result) for)\b/i;
  for (const [file, src] of w.sources) if (!src.startsWith("__PACKAGE__ ") && verdict.test(code(src).replace(/not (an official result|a pass or fail)/gi, ""))) f.push(`D13 RESULT   ${file.replace(ROOT, ".")} gives a pass/fail verdict`);
  // D14
  if (!/gradeProductive\(/.test(rc)) f.push("D14 AI       writing/speaking answers are not sent to the AI grader");
  if (/self-rat|selfScore|RATINGS\b/i.test(rc)) f.push("D14 AI       the mock still asks for a self-rating");
  const shared = w.files.get("src/components/no/shared.ts") ?? "";
  if (!/fetch\("\/api\/no\/grade"/.test(shared)) f.push("D14 AI       gradeProductive does not call the existing /api/no/grade route");
  return f;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const world = (): World => ({
  mock: clone(MOCK_ITEMS),
  forms: clone(MOCK_FORMS),
  missingAudio: new Set(),
  sources: pageSources(),
  next: nextPlayState,
  readSeconds: LISTEN_READ_SECONDS,
  project: toClientItem,
  files: new Map(["src/app/api/no/mock/submit/route.ts", "src/lib/no/grade-attempt.ts", "src/components/no/shared.ts"].map((p) => [p, readFileSync(join(ROOT, p), "utf8")])),
  ids: assertNoIdCollisions,
});
const patch = (w: World, tail: string, fn: (s: string) => string) => {
  const hit = fileOf(w, tail);
  if (!hit) throw new Error(`${tail} is not among the page sources`);
  const out = fn(hit[1]);
  if (out === hit[1]) throw new Error(`the fault did not change ${tail}`);
  w.sources.set(hit[0], out);
};
const firstOf = (w: World, skill: string, exam?: string) => w.mock.find((i) => i.skill === skill && (!exam || i.exam === exam))!;

const FAULTS: Record<string, [string, (w: World) => void]> = {
  count: ["D1", (w) => { w.mock.splice(w.mock.findIndex((i) => i.skill === "LISTENING"), 1); }],
  "form-count": ["D1", (w) => { firstOf(w, "KNOWLEDGE").mockForm = "B"; }],
  options: ["D2", (w) => { firstOf(w, "LISTENING").payload.questions![0].options.push({ id: "d", text: "extra" }); }],
  answer: ["D2", (w) => { firstOf(w, "READING").payload.questions![0].answer = "z"; }],
  balance: ["D3", (w) => { for (const i of w.mock.filter((x) => x.exam === "STATSBORGERPROVEN").slice(0, 8)) for (const q of i.payload.questions!) q.answer = q.options[0].id; }],
  audio: ["D4", (w) => { w.missingAudio.add(firstOf(w, "LISTENING").title); }],
  replay: ["D5", (w) => { w.next = (s, e) => (e === "press" && s === "played" ? "reading" : nextPlayState(s, e)); }],
  "no-reading": ["D5", (w) => { w.next = (s, e) => (e === "press" && s === "ready" ? "starting" : nextPlayState(s, e)); }],
  "read-time": ["D5", (w) => { w.readSeconds = 0; }],
  controls: ["D5", (w) => patch(w, RUNNER, (s) => s.replace("<PlayOnceFragment", "<audio controls src={it.audioUrl} /><PlayOnceFragment"))],
  "live-transcript": ["D5", (w) => patch(w, RUNNER, (s) => s.replace("{it.passages?.map(", "{(it as any).audioScript}{it.passages?.map("))],
  seek: ["D5", (w) => patch(w, PLAYER, (s) => s.replace("a.play()", "a.currentTime = 0; a.play()"))],
  model: ["D6", (w) => { delete firstOf(w, "SPEAKING").payload.modelAnswer; }],
  "model-coming-soon-other": ["D6", (w) => { const m = firstOf(w, "SPEAKING").payload.modelAnswer!; m.text = ""; m.comingSoon = true; }],
  "review-model": ["D6", (w) => patch(w, RUNNER, (s) => s.replace(/markingPoints/g, "points"))],
  duplicate: ["D7", (w) => { w.mock.push(clone(w.mock[0])); }],
  "practice-title": ["D7", (w) => { w.mock[0].title = [...practiceTitles][0]; }],
  "id-collision": ["D7", (w) => { w.ids = () => { throw new Error("stableItemId collision: injected"); }; }],
  tts: ["D8", (w) => patch(w, RUNNER, (s) => s + "\nwindow.speechSynthesis.speak(u);")],
  "tts-player": ["D8", (w) => patch(w, RUNNER, (s) => s.replace('import { PlayOnceFragment } from "./PlayOnceFragment";', 'import { PlayOnceFragment } from "./PlayOnceFragment";\nimport { TtsAudio } from "./TtsAudio";'))],
  leak: ["D9", (w) => { w.project = (it) => ({ ...(toClientItem(it) as object), questions: it.payload.questions, modelAnswer: it.payload.modelAnswer }); }],
  access: ["D10", (w) => { w.files.set("src/app/api/no/mock/submit/route.ts", (w.files.get("src/app/api/no/mock/submit/route.ts") ?? "").replace("hasPaidAccess(user)", "true")); }],
  "practice-door": ["D10", (w) => { w.files.set("src/lib/no/grade-attempt.ts", (w.files.get("src/lib/no/grade-attempt.ts") ?? "").replace("if (isMockItemId(itemId)) return", "if (false) return")); }],
  minutes: ["D11", (w) => { w.forms.find((f) => f.slug === "norskprove-b1b2")!.sections[1].minutes = 30; }],
  "task-clock": ["D11", (w) => patch(w, RUNNER, (s) => s.replace("seconds: it.speakSeconds ?? 60", "seconds: 120"))],
  "no-timer": ["D12", (w) => patch(w, RUNNER, (s) => s.replace('role="timer"', 'role="status"'))],
  "no-auto-end": ["D12", (w) => patch(w, RUNNER, (s) => s.replace("now >= endsAt) endStep()", "now >= endsAt) setNow(0)"))],
  "no-auto-submit": ["D12", (w) => patch(w, RUNNER, (s) => s.replace("if (last) {\n      void finish();", "if (last) {\n      setPhase(\"intro\");"))],
  "pass-mark": ["D13", (w) => { w.forms[0].passMark = 22; }],
  verdict: ["D13", (w) => patch(w, RUNNER, (s) => s.replace("your raw results</p>", "your raw results</p><p>{right >= 24 ? \"You passed\" : \"You failed\"}</p>"))],
  "self-rating": ["D14", (w) => patch(w, RUNNER, (s) => s.replace("const r = await gradeProductive({", "const r = await selfRate({ selfScore: 1,"))],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (!red) {
  const fails = check(world());
  const listening = MOCK_ITEMS.filter((i) => i.skill === "LISTENING").length;
  const perForm = MOCK_FORMS.map((f) => `${f.slug} ${mockItemsOf(f).length}`).join(" · ");
  console.log(`\n=== RR-443 mock gate — ${MOCK_ITEMS.length} mock items (${perForm}) · ${listening} mock clips · ${pageSources().size} page modules · ids ${new Set(MOCK_ITEMS.map(mockId)).size} ===`);
  if (fails.length) { for (const x of fails.slice(0, 40)) console.error(`  ✗ ${x}`); console.error(`\n✗ ${fails.length} failure(s)`); process.exit(1); }
  console.log("✓ D1 counts · D2 options · D3 balance · D4 audio · D5 plays once · D6 model answers · D7 unique · D8 no TTS · D9 no leak · D10 access · D11 times · D12 countdown + auto-submit · D13 raw result · D14 AI grading");
  process.exit(0);
}
const names = red === "all" ? Object.keys(FAULTS) : [red];
let missed = 0;
for (const n of names) {
  if (!FAULTS[n]) { console.error(`unknown fault ${n}; known: ${Object.keys(FAULTS).join(", ")}`); process.exit(2); }
  const [rule, inject] = FAULTS[n];
  const w = world();
  inject(w);
  const hit = check(w).filter((x) => x.startsWith(rule + " "));
  if (hit.length) console.log(`RED   --red=${n.padEnd(15)} → ${hit[0]}`);
  else { missed++; console.error(`GREEN --red=${n} — NOT caught by ${rule} (the gate is blind to this fault)`); }
}
if (missed) { console.error(`\n✗ ${missed} injected fault(s) were not caught`); process.exit(1); }
console.log(`\n✓ all ${names.length} injected fault(s) turned the gate RED by their own rule`);
