// RR-487 gate. Reads what production serves: the packs through lib/no/pack-2026.ts, public/audio/no/pack2026,
// public/pictures/no, lib/no/pack-clock.ts, lib/no/exam-facts.ts and the page sources.
//
//   npx tsx scripts/gates/rr487-world-class.mts             GREEN on the real sources, or exit 1
//   npx tsx scripts/gates/rr487-world-class.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is
//                                                           caught by ITS OWN rule
//
//  G1  SHAPE     4 + 4 knowledge tests (36/32/24 and 38/34/26 in 60 min), 9 oral papers, 2 C1 mocks; every pack task is used once
//  G2  KEYS      the key is an option; every reason and official source is there; study-aid evidence stands in its text
//  G3  AUDIO     every sound is a real mp3 (over 3 KB); only the two Norwegian voices
//  G4  PICTURES  every picture exists, differs from the others, holds no script or link
//  G5  NO LEAK   what the page receives holds no key, reason, transcript, partner line, model or "this one is a trial question"
//  G6  MARKS     all right = full score, blank = 0, trial questions never count
//  G7  MODELS    every open task has a model answer inside the official word limits and can be marked by the AI grader
//  G8  CLOCK     the countdown standard; the C1 conversation plays twice in a row with no controls
//  G9  CLAIMS    the retired claims are nowhere in src; the approved sentences are on their pages
//  G10 FACTS     every fact has an official link; the planned rule change is called a proposal
//  G11 ROWS      one database row per question and task, unique ids, none equal to a served item
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import * as pack from "../../src/lib/no/pack-2026";
import * as clock from "../../src/lib/no/pack-clock";
import * as facts from "../../src/lib/no/exam-facts";
import { getItemById, getItems } from "../../src/lib/no/items";

import { countWords } from "../../src/lib/no/word-count";
import type { PackMockClient } from "../../src/lib/no/pack-shared";

const ROOT = join(import.meta.dirname, "..", "..");
const J = (f: string) => JSON.parse(readFileSync(join(ROOT, "src/data/pack2026", f), "utf8"));
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(relative(ROOT, p).replace(/\\/g, "/"));
  }
  return out;
}

const BANNED: [RegExp, string][] = [
  [/≈\s?C1/, "Bergenstesten has no stated level"],
  [/sits? under (the )?HK-dir|administered under (the )?HK-dir/i, "HK-dir does not run every test"],
  [/citizenship (commonly |normally )?requires Norskprøven|required for (Norwegian )?citizenship in addition|citizenship language exam|commonly required for (Norwegian )?citizenship/i, "citizenship needs no B1–B2 paper"],
  [/Permanent residence (commonly )?requires Norskprøven|permanent[- ]residence (exam|baseline)|commonly required for permanent residence/i, "permanent residence needs no A2–B1 paper"],
  [/(King|Kong)\s+Harald/i, "King Harald is no longer the King"],
  [/Prøve i\s+Dansk/, "a Danish test on a Norwegian page"],
  [/official (HK-dir )?(mock|paper) (by|from) AlmiNorwegian/i, "our mocks are not official"],
];
const MUST: [string, RegExp, string][] = [
  ["src/app/page.tsx", /\$\{WHO_RUNS\}[\s\S]*\$\{CITIZENSHIP_RULE\}[\s\S]*\$\{RESIDENCE_RULE\}[\s\S]*\{WHO_RUNS\}[\s\S]*\{CITIZENSHIP_RULE\}/, "the three approved sentences on the home page"],
  ["src/app/page.tsx", /\$\{PACK_LINE\}/, "the true mock counts on the home page"],
  ["src/app/page.tsx", /<HeroAccountLink \/>/, "the link that follows sign-in"],
  ["src/app/pricing/page.tsx", /\$\{PACK_LINE\}/, "the true mock counts on the pricing page"],
  ["src/app/exams/page.tsx", /\{WHO_RUNS\}[\s\S]*\{CITIZENSHIP_HEDGE\}[\s\S]*\{RESIDENCE_HEDGE\}[\s\S]*\/exams\/norskprove-c1/, "who runs what, both rules and C1 on the exam hub"],
  ["src/app/requirements/norway/which-test/page.tsx", /<WhichTest \/>[\s\S]*CITIZENSHIP_RULE[\s\S]*RESIDENCE_RULE[\s\S]*PROPOSAL/, "the checker, both rules and the proposal"],
  ["src/app/exams/norskprove-c1/page.tsx", /the real test has no multiple choice/, "that the C1 questions are study aids"],
  ["src/app/sitemap.ts", /which-test[\s\S]*\/exams\/facts[\s\S]*\/exams\/norskprove-c1[\s\S]*PACK_MOCKS/, "the new pages in the sitemap"],
  ["src/app/api/no/pack/submit/route.ts", /if \(!hasPaidAccess\(user\)\)[\s\S]*gradePack\(/, "the paid check before any marking"],
  ["src/app/mock/full/[slug]/page.tsx", /!hasPaidAccess\(user\) \?[\s\S]*<PackMockRunner mock=\{m\}/, "the paid check on the mock page"],
  ["src/lib/no/grade-attempt.ts", /if \(isPackId\(itemId\)\) return \{ ok: false/, "that practice cannot reveal a mock key"],
  ["src/components/no/PackMockRunner.tsx", /Practice estimate · not an official result/, "the estimate label on the result"],
  ["src/components/no/PackMockRunner.tsx", /the recording stays on this device/, "where the recording goes"],
  ["src/components/no/PackMockRunner.tsx", /sends the sound to its own speech service/, "where dictation sends the sound"],
];

interface World { pack: typeof pack; clock: typeof clock; facts: typeof facts; files: Map<string, string>; size: (p: string) => number; read: (p: string) => string }
const real = (): World => ({
  pack, clock, facts,
  files: new Map(walk(join(ROOT, "src")).map((p) => [p, readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n")])),
  size: (p) => { try { return statSync(join(ROOT, p)).size; } catch { return 0; } },
  read: (p) => { try { return readFileSync(join(ROOT, p), "utf8"); } catch { return ""; } },
});
const flat = (s: string) => s.toLowerCase().replace(/[«»"“”'’.,;:!?…()\s–—-]+/g, " ").trim();
const served: string[] = getItems().map((i) => flat(`${i.prompt} ${JSON.stringify(i.payload)}`));

function check(w: World): string[] {
  const out: string[] = [], bad = (s: string) => out.push(s), P = w.pack;
  const full = P.PACK_MOCKS.filter((m) => !m.page.label), by = (g: string) => full.filter((m) => m.page.group === g);
  /* G1 */
  const counts = [by("statsborger").length, by("samfunn").length, by("oral").length, by("c1").length].join();
  if (counts !== "4,4,9,2") bad(`G1 SHAPE ${counts} full mocks, not 4,4,9,2`);
  for (const [g, total, scored, need] of [["statsborger", 36, 32, 24], ["samfunn", 38, 34, 26]] as const) for (const m of by(g)) {
    const s = m.page.sections[0], part = s.parts[0], n = part.kind === "quiz" ? part.items.length : 0;
    if (n !== total || s.minutes !== 60 || [...m.keys.values()].filter((k) => k.counts).length !== scored || m.page.real?.need !== need || m.page.real.scored !== scored) bad(`G1 SHAPE ${m.page.slug}: ${n} questions in ${s.minutes} minutes, ${m.page.real?.need} of ${m.page.real?.scored}`);
    if (part.kind === "quiz" && part.items.some((q) => q.options.length !== 3)) bad(`G1 SHAPE ${m.page.slug}: a question without three options`);
  }
  for (const m of by("c1")) if (m.page.sections.map((s) => s.minutes).join() !== "150,30,20") bad(`G1 SHAPE ${m.page.slug}: the parts last ${m.page.sections.map((s) => s.minutes).join()} minutes, not 150,30,20`);
  const tasks = P.PACK_MOCKS.flatMap((m) => m.page.sections.flatMap((s) => s.parts.flatMap((p) => (p.kind === "speak" ? p.tasks.map((t) => t.id) : []))));
  const raw: string[] = J("oral.json").levels?.flatMap((l: { tasks: { id: string }[] }) => l.tasks.map((t) => t.id)) ?? [];
  for (const id of raw) if (tasks.filter((t) => t === id).length !== 1) bad(`G1 SHAPE ${id} is used ${tasks.filter((t) => t === id).length} times`);
  if (raw.length !== 60) bad(`G1 SHAPE the oral pack has ${raw.length} tasks, not 60`);

  const pictures = new Set<string>(), letters: Record<string, number> = {};
  const texts = new Map<string, string>();
  for (const s of J("c1.json").sets ?? []) { texts.set(`${s.set_id}-L`, s.part1_listening_writing.task1_listening_summary.transcript_turns.map((t: { text: string }) => t.text).join(" ")); texts.set(`${s.set_id}-R`, s.part2_reading_oral.texts.map((t: { text_nb: string }) => t.text_nb).join(" ")); }
  for (const m of P.PACK_MOCKS) {
    const page = P.toClientPack(m), json = JSON.stringify(page), slug = page.slug, blank = P.gradePack(m, {});
    for (const u of json.match(/\/pictures\/[^"\\]+/g) ?? []) pictures.add(u);
    /* G2 */
    for (const [id, k] of m.keys) {
      if (!k.options.some((o) => o.id === k.answer)) bad(`G2 KEYS ${id}: the key ${k.answer} is not an option`);
      if (new Set(k.options.map((o) => flat(o.text))).size !== k.options.length) bad(`G2 KEYS ${id}: two options are the same`);
      if (!k.reason.trim()) bad(`G2 KEYS ${id}: no reason`);
      if (page.real && !/^https:\/\//.test(k.source?.url ?? "")) bad(`G2 KEYS ${id}: no official source`);
      if (page.real) letters[k.answer] = (letters[k.answer] ?? 0) + 1;
      if (k.evidence) { const src = flat([...texts].filter(([t]) => id.startsWith(t.slice(0, -2))).map(([, v]) => v).join(" ")); if (!k.evidence.split(/\s*(?:…|\.\.\.|\[…\]|\/)\s*/).every((x) => src.includes(flat(x)))) bad(`G2 KEYS ${id}: the evidence is not in its text`); }
    }
    /* G5 */
    const secrets = [...blank.marks.flatMap((x) => [x.reason, x.evidence ?? ""]), ...Object.values(blank.transcripts).flat().map((l) => l.text), ...Object.values(blank.models).flatMap((x) => [x.text, ...x.lines.map((l) => l.text)])].filter((s) => s.length > 24);
    const readable = flat(page.sections.flatMap((s) => s.parts.flatMap((p) => (p.kind === "texts" ? p.texts.map((t) => t.body) : p.kind === "quiz" ? p.items.map((q) => `${q.stem} ${q.options.map((o) => o.text).join(" ")}`) : []))).join(" "));
    for (const s of secrets) if (json.includes(JSON.stringify(s).slice(1, -1)) && !readable.includes(flat(s))) { bad(`G5 NO LEAK ${slug}: the page holds "${s.slice(0, 50)}"`); break; }
    if (/"(key|answer|reason|evidence|counts|scored_item|transcript|transcripts|models|model)"/.test(json)) bad(`G5 NO LEAK ${slug}: the page holds a key field`);
    if (JSON.stringify(blank.marks).match(/"counts"|"scored"/)) bad(`G5 NO LEAK ${slug}: the result names the trial questions`);
    /* G6 */
    if (m.keys.size) {
      const all = P.gradePack(m, Object.fromEntries([...m.keys].map(([id, k]) => [id, k.answer]))), want = [...m.keys.values()].filter((k) => k.counts).length;
      if (all.score?.right !== want || all.score.of !== want || all.marks.some((x) => !x.ok)) bad(`G6 MARKS ${slug}: all right gives ${all.score?.right} of ${all.score?.of}, not ${want}`);
      if (blank.score?.right !== 0 || blank.marks.some((x) => x.ok)) bad(`G6 MARKS ${slug}: a blank mock gets points`);
      const trials = P.gradePack(m, Object.fromEntries([...m.keys].filter(([, k]) => !k.counts).map(([id, k]) => [id, k.answer])));
      if (trials.score?.right !== 0) bad(`G6 MARKS ${slug}: trial questions count`);
    }
    /* G7 */
    for (const p of page.sections.flatMap((s) => s.parts)) {
      const open = p.kind === "write" ? (p.choices ? p.choices.map((c) => c.id) : [p.id]) : p.kind === "speak" ? p.tasks.map((t) => t.id) : [];
      for (const id of open) {
        const md = blank.models[id];
        if (!md || (!md.text && !md.lines.some((l) => l.who === "Deg") && !/no model answer/.test(md.note ?? ""))) bad(`G7 MODELS ${id}: no model answer`);
        if (!md?.points.length) bad(`G7 MODELS ${id}: no marking points`);
        const it = getItemById(id); if (!it) bad(`G7 MODELS ${id}: the grader does not know this task`);
        if (p.kind === "write" && md) { const n = countWords(md.text); if (n > p.max || (p.min && n < p.min)) bad(`G7 MODELS ${id}: the model has ${n} words, the limit is ${p.min ?? 0}–${p.max}`); }
      }
      if (p.kind === "write" && `${p.min}-${p.max}` !== (p.choices ? "300-400" : "null-350")) bad(`G7 MODELS ${p.id}: the limit is ${p.min}–${p.max}, not HK-dir's`);
    }
    if (/study-aid/.test(slug) && !/real C1 test has no multiple-choice/.test(page.label ?? "")) bad(`G9 CLAIMS ${slug}: not labelled a study aid`);
    if (/muntlig-c1/.test(slug) && !/Practice towards C1, not an official/.test(page.label ?? "")) bad(`G9 CLAIMS ${slug}: not labelled practice towards C1`);
  }
  const all = Object.values(letters).reduce((a, b) => a + b, 0);
  for (const [l, n] of Object.entries(letters)) if (n / all > 0.45) bad(`G2 KEYS ${l} is the key of ${n} of ${all} questions`);
  /* G3 */
  const clips = P.packClips() as unknown as Map<string, { voice: string; text: string }[]>;
  for (const [id, ls] of clips) {
    if (w.size(`public/audio/no/pack2026/${id}.mp3`) < 3072) bad(`G3 AUDIO ${id}.mp3 is missing or empty`);
    if (ls.some((l) => l.voice !== pack.FEMALE && l.voice !== pack.MALE)) bad(`G3 AUDIO ${id} has another voice`);
  }
  const linked = new Set(JSON.stringify(P.PACK_MOCKS.map((m) => [m.page, m.models])).match(/\/audio\/no\/pack2026\/[^"\\]+/g) ?? []);
  for (const u of linked) if (!clips.has(u.replace(/^.*\/|\.mp3$/g, ""))) bad(`G3 AUDIO ${u} is not in the audio list`);
  /* G4 */
  const seen = new Map<string, string>();
  for (const u of pictures) {
    const s = w.read(`public${u}`);
    if (!s.startsWith("<svg")) { bad(`G4 PICTURES ${u} is missing`); continue; }
    if (/<script|href=|onload=|undefined|\bNaN\b/.test(s)) bad(`G4 PICTURES ${u} holds a script, a link or a broken number`);
    if (seen.has(s)) bad(`G4 PICTURES ${u} is the same picture as ${seen.get(s)}`);
    seen.set(s, u);
  }
  if (pictures.size !== 40) bad(`G4 PICTURES ${pictures.size} pictures, not 40`);
  /* G8 */
  const C = w.clock, t0 = 1_760_000_000_000, d = C.newDeadline(t0, 60), st = C.parseStored(JSON.stringify({ deadline: d, answers: { a: "1" } }));
  if (d !== t0 + 3_600_000 || st?.deadline !== d || st.answers.a !== "1" || C.phaseOnLoad(st, t0 + 1) !== "running") bad("G8 CLOCK the deadline does not survive a reload");
  if (C.phaseOnLoad(st, d) !== "expired-away") bad("G8 CLOCK a part that ran out during an absence is not asked about");
  if (!C.hasUnfinished([st, null])) bad("G8 CLOCK an unfinished attempt is not asked about");
  const run = w.files.get("src/components/no/PackMockRunner.tsx") ?? "";
  for (const x of ["{RESUME_MOCK}", "{START_NEW_MOCK}", "{SUBMIT_WHAT_I_HAD}", "{START_AGAIN}", "{TIME_UP_COPY}", "{AWAY_COPY}", "phaseOnLoad(", "hasUnfinished(", `ph === "expired-away" ? "away"`]) if (!run.includes(x)) bad(`G8 CLOCK the runner does not use ${x}`);
  const twice = run.slice(run.indexOf("function TwiceInARow"), run.indexOf("/* ── speaking"));
  if (!/round\.current >= PLAYS_IN_A_ROW/.test(twice) || !/PLAYS_IN_A_ROW = 2;/.test(w.files.get("src/lib/no/pack-shared.ts") ?? "") || /controls/.test(twice.replace(/no controls/g, ""))) bad("G8 CLOCK the C1 conversation does not play twice in a row, or it can be steered");
  /* G9 */
  for (const [p, s] of w.files) for (const [re, what] of BANNED) { const m = re.exec(s); if (m) bad(`G9 CLAIMS ${p}: ${what} ("${m[0]}")`); }
  for (const [p, re, what] of MUST) if (!re.test(w.files.get(p) ?? "")) bad(`G9 CLAIMS ${p}: missing ${what}`);
  const data = ["src/data/mocks.json", "src/data/items/statsborgerproven.json", "src/data/pack2026/civics.json"].map((f) => [f, w.read(f)] as const);
  if (data.some(([, s]) => !s)) bad("G9 CLAIMS a question file cannot be read");
  for (const [f, s] of data) if (/King of Norway since 1991|king since 1991|Crown Prince Haakon|Kronprins Haakon/i.test(s)) bad(`G9 CLAIMS ${f}: King Harald is still the King`);
  for (const q of JSON.stringify(JSON.parse(data[0][1] || "[]")).matchAll(/"stem":"([^"]*konge i dag[^"]*)","options":(\[.*?\]),"answer":"(\w)"/g)) if (!(JSON.parse(q[2]) as { id: string; text: string }[]).some((o) => o.id === q[3] && o.text === "Haakon VIII")) bad(`G9 CLAIMS mocks.json: "${q[1]}" is not answered with Haakon VIII`);
  if (/>\s*Already have an account/.test(w.files.get("src/app/page.tsx") ?? "")) bad("G9 CLAIMS the home page has a fixed Log in line");
  /* G10 */
  const X = w.facts;
  for (const f of [...X.FEES, ...X.DATES, ...X.FORMATS]) if (!/^https:\/\/(prove\.hkdir\.no|www\.folkuniversitetet\.no|www\.bergen\.kommune\.no|www\.baerum\.kommune\.no)\//.test(f.src)) bad(`G10 FACTS "${f.test}" has no official link`);
  if (!/Bergenstesten \(Test i norsk – høyere nivå\) is a separate test run by Folkuniversitetet/.test(X.WHO_RUNS)) bad("G10 FACTS who runs Bergenstesten is wrong");
  if (!/B1 or higher in an approved oral/.test(X.CITIZENSHIP_RULE) || !/no written Norwegian requirement/.test(X.CITIZENSHIP_RULE)) bad("G10 FACTS the citizenship rule is not the approved sentence");
  if (!/A2 or higher in an oral/.test(X.RESIDENCE_RULE)) bad("G10 FACTS the residence rule is not the approved sentence");
  if (!/^Proposal, not yet decided/.test(X.PROPOSAL)) bad("G10 FACTS the planned change is not called a proposal");
  /* G11 */
  const rows = P.packRows(), ids = new Set(rows.map((r) => r.id));
  if (ids.size !== rows.length) bad(`G11 ROWS ${rows.length} rows, ${ids.size} ids`);
  for (const m of P.PACK_MOCKS) for (const id of [...m.keys.keys(), ...Object.keys(m.models)]) if (!ids.has(id) && P.isPackId(id)) bad(`G11 ROWS ${id} has no row`);
  for (const r of rows) { const t = flat(r.prompt); if (t.split(" ").length > 8 && served.some((s) => s.includes(t))) bad(`G11 ROWS ${r.id} repeats an item that is already served`); }
  const stems = rows.filter((r) => r.taskType === "MCQ_SINGLE").map((r) => flat(`${r.prompt} ${JSON.stringify((r.payload as { options: string[] }).options)}`));
  if (new Set(stems).size !== stems.length) bad("G11 ROWS two questions are the same");
  return out;
}

const file = (p: string, f: (s: string) => string) => (w: World): World => { const a = w.files.get(p)!, b = f(a); if (a === b) throw new Error(`the fault changed nothing in ${p}`); return { ...w, files: new Map(w.files).set(p, b) }; };
const withPack = (o: Partial<typeof pack>) => (w: World): World => ({ ...w, pack: { ...w.pack, ...o } });
const edit = (slug: string, f: (m: pack.PackMock) => void) => withPack({ PACK_MOCKS: pack.PACK_MOCKS.map((m) => { if (m.page.slug !== slug) return m; const c = structuredClone(m); f(c); return c; }) });
const client = (f: (m: PackMockClient) => void) => withPack({ toClientPack: (m) => { const c = structuredClone(pack.toClientPack(m)); f(c); return c; } });
const first = (m: pack.PackMock) => [...m.keys.values()][0];
const FAULTS: [string, string, (w: World) => World][] = [
  ["one citizenship mock is missing", "G1", withPack({ PACK_MOCKS: pack.PACK_MOCKS.filter((m) => m.page.slug !== "statsborgerproven-2026-4") })],
  ["the social studies pass mark is 24", "G1", edit("samfunnskunnskapsproven-2026-1", (m) => { m.page.real!.need = 24; })],
  ["the C1 preparation is 15 minutes", "G1", edit("norskprove-c1-1", (m) => { m.page.sections[1].minutes = 15; })],
  ["an oral task is lost", "G1", edit("muntlig-a2b1-set", (m) => { const p = m.page.sections[0].parts[0]; if (p.kind === "speak") p.tasks.pop(); })],
  ["a key is not an option", "G2", edit("statsborgerproven-2026-2", (m) => { first(m).answer = "D"; })],
  ["a question has no official source", "G2", edit("statsborgerproven-2026-2", (m) => { first(m).source = null; })],
  ["a study-aid evidence is not in its text", "G2", edit("c1-study-aid-1", (m) => { first(m).evidence = "dette står ikke i teksten"; })],
  ["a sound is missing", "G3", (w) => ({ ...w, size: (p) => (p.endsWith("OR-B1B2-13-L1.mp3") ? 0 : w.size(p)) })],
  ["a picture is missing", "G4", (w) => ({ ...w, read: (p) => (p.endsWith("SS-M2-Q21-B.svg") ? "" : w.read(p)) })],
  ["two options show the same picture", "G4", (w) => ({ ...w, read: (p) => w.read(p.replace("SS-M1-Q03-A", "SS-M1-Q03-B")) })],
  ["the page holds the key", "G5", client((m) => { (m as unknown as { key: string }).key = "A"; })],
  ["the page holds a partner's line", "G5", client((m) => { const md = pack.packBySlug(m.slug)!.models, l = Object.values(md).flatMap((x) => x.lines).find((x) => x.who !== "Deg"); if (l) m.lead += l.text; })],
  ["the result names the trial questions", "G5", withPack({ gradePack: (m, a) => { const r = pack.gradePack(m, a); return { ...r, marks: r.marks.map((x) => ({ ...x, counts: true })) }; } })],
  ["trial questions count", "G6", withPack({ gradePack: (m, a) => { const r = pack.gradePack(m, a); return { ...r, score: r.score && { right: r.marks.filter((x) => x.ok).length, of: r.marks.length } }; } })],
  ["a model answer is gone", "G7", withPack({ gradePack: (m, a) => { const r = structuredClone(pack.gradePack(m, a)); delete r.models["OR-A2B1-05"]; return r; } })],
  ["the summary limit is 500 words", "G7", client((m) => { for (const s of m.sections) for (const p of s.parts) if (p.kind === "write" && !p.choices) p.max = 500; })],
  ["a part that ran out during an absence just continues", "G8", (w) => ({ ...w, clock: { ...w.clock, phaseOnLoad: () => "running" } })],
  ["the conversation plays once", "G8", file("src/lib/no/pack-shared.ts", (s) => s.replace("PLAYS_IN_A_ROW = 2;", "PLAYS_IN_A_ROW = 1;"))],
  ["≈C1 is back", "G9", file("src/app/exams/page.tsx", (s) => s.replace("Norwegian exams — citizenship", "Bergenstesten (≈C1) — citizenship"))],
  ["citizenship needs the B1–B2 paper again", "G9", file("src/lib/no/registry.ts", (s) => s.replace("Citizenship asks for B1 in the oral part only", "Norwegian citizenship commonly requires Norskprøven B1–B2"))],
  ["HK-dir runs Bergenstesten again", "G9", file("src/app/exams/page.tsx", (s) => s.replace("{WHO_RUNS} Pick", "{WHO_RUNS} {CITIZENSHIP_HEDGE} {RESIDENCE_HEDGE} All exams sit under HK-dir. Pick"))],
  ["King Harald is the King again", "G9", file("src/app/page.tsx", (s) => s.replace("Common questions", "Common questions about King Harald"))],
  ["a served mock names Harald as today's king", "G9", (w) => ({ ...w, read: (p) => (p === "src/data/mocks.json" ? w.read(p).replaceAll("Haakon VIII", "Harald V") : w.read(p)) })],
  ["a practice question names Harald as the King", "G9", (w) => ({ ...w, read: (p) => (p.endsWith("statsborgerproven.json") ? w.read(p).replace("Who became King of Norway in 2026?", "Who has been the King of Norway since 1991?") : w.read(p)) })],
  ["the home page says Log in to everyone", "G9", file("src/app/page.tsx", (s) => s.replace("<HeroAccountLink />", `<Link href="/login">Already have an account? Log in</Link>`))],
  ["marking before the paid check", "G9", file("src/app/api/no/pack/submit/route.ts", (s) => s.replace("if (!hasPaidAccess(user))", "if (false)"))],
  ["practice reveals a mock key", "G9", file("src/lib/no/grade-attempt.ts", (s) => s.replace("if (isPackId(itemId))", "if (false)"))],
  ["the C1 questions lose their label", "G9", client((m) => { if (m.slug.includes("study-aid")) m.label = null; })],
  ["a fee cites a blog", "G10", (w) => ({ ...w, facts: { ...w.facts, FEES: w.facts.FEES.map((f) => ({ ...f, src: "https://blog.example.com/fees" })) } })],
  ["the planned change is stated as law", "G10", (w) => ({ ...w, facts: { ...w.facts, PROPOSAL: "From 2027 you need 8 years." as typeof facts.PROPOSAL } })],
  ["two tasks share an id", "G11", withPack({ packRows: () => [...pack.packRows(), pack.packRows()[0]] })],
];

const world = real();
if (process.argv.includes("--red=all")) {
  const base = new Set(check(world));
  let missed = 0;
  for (const [name, rule, f] of FAULTS) {
    const hit = check(f(world)).filter((x) => !base.has(x)).find((x) => x.startsWith(`${rule} `));
    console.log(hit ? `RED   ${name} → ${hit.slice(0, 150)}` : `✗ NOT CAUGHT BY ${rule}: ${name}`);
    if (!hit) missed++;
  }
  console.log(missed ? `✗ ${missed} of ${FAULTS.length} faults were not caught` : `✓ all ${FAULTS.length} faults turned the gate RED by their own rule`);
  process.exit(missed ? 1 : 0);
}
const bad = check(world);
for (const x of bad.filter((x, i) => i < 40 || !x.startsWith("G3"))) console.error(`✗ ${x}`);
console.log(bad.length ? `RR-487 gate: RED (${bad.length})` : `RR-487 gate: GREEN · ${pack.PACK_LINE} · ${(pack.packClips() as unknown as Map<string, unknown>).size} sounds · ${pack.packRows().length} rows · compared with ${served.length} served items`);
process.exit(bad.length ? 1 : 0);
