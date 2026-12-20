// RR-463 gate · AlmiNorwegian: the Norskprøven B1–B2 mock on the official HK-dir structure, and the practice SWEEP.
//
//   npx tsx scripts/gates/rr463-norwegian.mts             GREEN on the real sources, or exit 1 with the rule that failed
//   npx tsx scripts/gates/rr463-norwegian.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is caught
//                                                         by ITS OWN rule
//
//  B1 OFFICIAL  the Norskprøven B1–B2 mock is timed Reading 75, Listening 60, Writing 120 minutes and holds exactly 2
//               writing tasks (owner decision 18 Dec 2026); every section states the official time; the form cites the
//               HK-dir reading, listening and writing pages with the date read (2026-12-18). Official, read 2026-12-18:
//                 reading 75 min        https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-reading-test
//                 listening 30–60 min   https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-listening-test
//                                       (no time per level: the mock gives the official maximum, 60)
//                 writing B1–B2 2 tasks, 2 hours  https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-writing-test
//  B3 WORDS     the two B1–B2 mock writing tasks carry the official HK-dir word targets (same writing page, read
//               2026-12-18): task 1, the e-mail giving reasons (NO-SK-MA-01), "around 80 words or more" = band [80, open],
//               task text "(rundt 80 ord eller mer)"; task 2, arguing a point of view (NO-SK-MA-02), "around 250–350 words"
//               = band [250, 350], task text "(rundt 250–350 ord)"; the old pack bands are gone from what the learner sees;
//               the runner's label says "around 80 words or more" / "250–350 words"; each task keeps its id (the hash of
//               the pack item as written) and the AI grader loads the edited task by that id; the practice ids do not move
//  B2 COPY      the pages that state mock times take them from the form (s.minutes): the practice card, /mock and
//               /mock/<form>; no page keeps the old B1–B2 times (60 / 45 / 75) or "3 writing tasks" for it
//  S1 SWEEP     per learner, no practice item comes back on a later day until every item of its pool has been done: a
//               learner who does each day's set and one "Next set" (all answered), and a learner who practises only
//               every third day, are never served an item twice before the whole pool has been served; and two learners
//               get different first sets
//  M1 MODEL    (RR-465, owner decision 18 Dec 2026) the model answers of NO-SK-MA-01/02 were written for the old lengths:
//               the mock review sends no model-answer text for them, marks them comingSoon, keeps their marking points with
//               the length point at the official target (no "60–90 words" / "120–180 words" left), and the runner prints
//               "Model answer coming soon" for comingSoon; every other pack model answer is still sent exactly as written
//  S2 PAGE      the practice page reads the learner's SUBMITTED attempts on the pool (oldest first) and passes them to
//               pickPracticeFor(…, user.id, history, setNo); the day number no longer picks the set
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE = "src/app/(app)/practice/[exam]/[skill]/page.tsx";
const CARD = "src/app/(app)/practice/[exam]/page.tsx";
const LIST = "src/app/mock/page.tsx";
const FORM_PAGE = "src/app/mock/[form]/page.tsx";
const RUNNER = "src/components/no/MockFormRunner.tsx";
const FILES = [PAGE, CARD, LIST, FORM_PAGE, RUNNER, "src/app/page.tsx", "src/app/pricing/page.tsx", "src/lib/no/registry.ts"];
const READ = "2026-12-18";
const HK = "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2";
const WANT = { minutes: [75, 60, 120], writingTasks: 2, sources: [`${HK}/about-the-reading-test`, `${HK}/about-the-listening-test`, `${HK}/about-the-writing-test`] };
const LEARNERS = ["learner-a", "cm0zq9x1p0000abcd", "learner-c"];

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const load = async (spec: string): Promise<Any> => { try { return await import(spec); } catch { return null; } };
const mocksMod = await load("../../src/lib/no/mocks");
const itemsMod = await load("../../src/lib/no/items");
const registry = await load("../../src/lib/no/registry");
const types = await load("../../src/lib/no/types");
const sections = await load("../../src/lib/no/mock-sections");
const itemIdMod = await load("../../src/lib/no/item-id");
const PACK: Any[] = JSON.parse(readFileSync(join(ROOT, "src/data/mocks.json"), "utf8"));
const WORDS = [
  { title: "NO-SK-MA-01", range: [80, null], text: "(rundt 80 ord eller mer)", label: "around 80 words or more", old: "(60–90 ord)" },
  { title: "NO-SK-MA-02", range: [250, 350], text: "(rundt 250–350 ord)", label: "250–350 words", old: "(120–180 ord)" },
];
// the 320 practice ids at abd0634/df3ea3d (RR-463 changes no practice item): their digest
const PRACTICE_DIGEST = "2d65a9e4587205e7"; // RR-487: one id moved on purpose, the question that still named Harald V as the King

/** One set, as the practice page asks for it on `day` after `skip` "Next set" presses, with the learner's history. The
 *  RR-443 picker (5 arguments: …, learner, round) took the round = day + "Next set"; the sweep (6: …, learner, history,
 *  skip) takes the history. Either way it is the shipped function. */
type Pick = (exam: string, skill: string, n: number, learner: string, day: number, skip: number, history: string[]) => Any[];
type World = { forms: Any[]; itemsOf: (f: Any) => Any[]; pick: Pick; idOf: (it: Any) => string; files: Map<string, string>; mockId: (it: Any) => string; grader: (id: string) => Any; client: (it: Any) => Any; label: ((r: Any) => string) | null; packId: (raw: Any) => string; practiceIds: () => string[]; reveal: (f: Any) => Any[] };

const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const shipped: Pick = (e, s, n, L, day, skip, history) => {
  const f = itemsMod?.pickPracticeFor;
  if (!f) return [];
  return f.length >= 6 ? f(e, s, n, L, history, skip) : f(e, s, n, L, day + skip);
};

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  const add = (r: string, m: string) => bad.push([r, m]);
  // B1
  const f = w.forms.find((x) => x.slug === "norskprove-b1b2");
  if (!f) add("B1", "there is no norskprove-b1b2 mock");
  else {
    const got = f.sections.map((s: Any) => s.minutes);
    if (got.join("/") !== WANT.minutes.join("/")) add("B1", `norskprove-b1b2 minutes ${got.join("/")}, official ${WANT.minutes.join("/")} (Reading 75, Listening 60 of 30–60, Writing 120)`);
    const sk = f.sections.map((s: Any) => s.skill).join("/");
    if (sk !== "READING/LISTENING/WRITING") add("B1", `norskprove-b1b2 sections ${sk}, expected READING/LISTENING/WRITING`);
    const writing = w.itemsOf(f).filter((i) => i.skill === "WRITING");
    if (writing.length !== WANT.writingTasks) add("B1", `norskprove-b1b2 has ${writing.length} writing tasks, the official B1–B2 test has ${WANT.writingTasks}`);
    for (const s of f.sections) if (!s.officialTime) add("B1", `norskprove-b1b2 section ${s.label} does not state the official time`);
    const ws = f.sections.find((s: Any) => s.skill === "WRITING");
    if (ws && ws.officialTasks !== WANT.writingTasks) add("B1", `norskprove-b1b2 writing says the real section has ${ws.officialTasks} tasks, official ${WANT.writingTasks}`);
    for (const url of WANT.sources) {
      const src = (f.official ?? []).find((o: Any) => o.url === url);
      if (!src || src.read !== READ) add("B1", `norskprove-b1b2 does not cite ${url.slice(HK.length + 1)} with the date read ${READ}`);
    }
    const listen = (f.official ?? []).find((o: Any) => o.url === WANT.sources[1]);
    if (listen && !/30–60 minutes/.test(listen.facts)) add("B1", "the listening source record does not say what the page says (30–60 minutes)");
  }
  // B3
  if (f) {
    const writing = w.itemsOf(f).filter((i) => i.skill === "WRITING");
    const titles = writing.map((i) => i.title).join(",");
    if (titles !== WORDS.map((x) => x.title).join(",")) add("B3", `norskprove-b1b2 writing tasks are ${titles}, expected the e-mail NO-SK-MA-01 then the argument NO-SK-MA-02`);
    for (const want of WORDS) {
      const it = writing.find((i) => i.title === want.title);
      if (!it) continue;
      const band = JSON.stringify(it.payload?.wordRange ?? null);
      if (band !== JSON.stringify(want.range)) add("B3", `${want.title} word band ${band}, official ${JSON.stringify(want.range)} (${want.label})`);
      const task = String(it.payload?.task ?? "");
      if (!task.includes(want.text) || task.includes(want.old)) add("B3", `${want.title} task text does not say ${want.text} (official: ${want.label})`);
      const sent = w.client(it);
      if (JSON.stringify(sent?.wordRange ?? null) !== JSON.stringify(want.range) || !String(sent?.task ?? "").includes(want.text)) add("B3", `${want.title}: the page does not send the official target`);
      const shown = w.label ? w.label(want.range) : "";
      if (!shown.includes(want.label)) add("B3", `${want.title}: the runner shows "${shown}", expected "${want.label}"`);
      const raw = PACK.find((r) => r.title === want.title);
      const id = w.mockId(it);
      if (!raw || id !== w.packId(raw)) add("B3", `${want.title} id ${id} is not its pack id ${raw ? w.packId(raw) : "(none)"} (saved attempts would lose it)`);
      const g = w.grader(id);
      if (!g || !String(g.prompt ?? "").includes(want.text)) add("B3", `${want.title}: the AI grader does not load the edited task by id ${id}`);
    }
  }
  const pids = w.practiceIds();
  const digest = createHash("sha256").update([...pids].sort().join(",")).digest("hex").slice(0, 16);
  if (pids.length !== 320 || digest !== PRACTICE_DIGEST) add("B3", `the practice ids moved: ${pids.length} ids, digest ${digest}, expected 320 / ${PRACTICE_DIGEST}`);
  // M1
  const soon = new Map(WORDS.map((x) => [x.title, x]));
  let kept = 0;
  for (const form of w.forms) {
    const items = w.itemsOf(form);
    const rev = new Map(w.reveal(form).map((r: Any) => [r.itemId, r]));
    for (const it of items) {
      const raw = PACK.find((r) => r.title === it.title && r.exam === it.exam);
      const r: Any = rev.get(w.mockId(it));
      if (!raw?.payload?.modelAnswer) continue;
      const want = soon.get(it.title);
      if (want) {
        const ma = r?.modelAnswer;
        if (!ma || ma.text !== "" || ma.comingSoon !== true) add("M1", `${form.slug} ${it.title}: the review still sends the old-length model answer (text ${JSON.stringify(String(ma?.text ?? "").slice(0, 30))}, comingSoon ${ma?.comingSoon})`);
        const pts: string[] = ma?.markingPoints ?? [];
        if (pts.some((x) => /60–90 words|120–180 words/.test(x)) || !pts.some((x) => x.includes(want.label))) add("M1", `${form.slug} ${it.title}: marking points ${JSON.stringify(pts)} do not carry the official length (${want.label})`);
        if (pts.length !== raw.payload.modelAnswer.markingPoints.length) add("M1", `${form.slug} ${it.title}: marking points dropped (${pts.length} of ${raw.payload.modelAnswer.markingPoints.length})`);
      } else if (raw.payload.modelAnswer.text) {
        if (r?.modelAnswer?.text !== raw.payload.modelAnswer.text || r?.modelAnswer?.comingSoon) add("M1", `${form.slug} ${it.title}: its model answer is no longer shown as written`);
        else kept++;
      }
    }
  }
  if (!kept) add("M1", "no other pack model answer was found in the review (expected them all kept)");
  const runner = code(w.files.get(RUNNER) ?? "");
  if (!/modelAnswer\.comingSoon\s*\?[\s\S]{0,200}Model answer coming soon/.test(runner)) add("M1", `${RUNNER} does not print "Model answer coming soon" for a comingSoon model answer`);
  // B2
  for (const [p, re] of [[CARD, /\$\{s\.minutes\} min/], [LIST, /\$\{s\.minutes\} min/], [FORM_PAGE, /\$\{s\.minutes\} minutes/]] as [string, RegExp][])
    if (!re.test(code(w.files.get(p) ?? ""))) add("B2", `${p} does not take the section minutes from the form`);
  for (const [p, s] of w.files) {
    const c = code(s);
    if (/Reading 60[^0-9]{1,20}Listening 45[^0-9]{1,20}Writing 75/i.test(c)) add("B2", `${p} still states the old B1–B2 times (60 / 45 / 75)`);
    if (/B1–B2[^.\n]{0,80}\b(3|three) writing tasks/i.test(c)) add("B2", `${p} still says the B1–B2 mock has 3 writing tasks`);
  }
  // S1
  const exams: Any[] = registry?.ALL_EXAMS ?? [];
  let pools = 0;
  for (const e of exams) for (const s of e.skills) {
    const pool = (itemsMod?.getItems?.({ exam: e.exam, skill: s }) ?? []).map(w.idOf);
    const n = types?.isFreeSkill?.(s) ? 8 : 4;
    if (pool.length <= n) continue;
    pools++;
    for (const L of LEARNERS) {
      // a: each day the day's set, then one "Next set", both done
      // b: only every third day, the day's set, done
      for (const [name, days, sets] of [["daily + Next set", 1, 2], ["every third day", 3, 1]] as const) {
        const history: string[] = [];
        const served = new Set<string>();
        let repeat = "";
        for (let d = 0; served.size < pool.length && d < pool.length * 3 && !repeat; d += days)
          for (let k = 0; k < sets && !repeat; k++)
            for (const id of w.pick(e.exam, s, n, L, 20_000 + d, k, history).map(w.idOf)) {
              if (served.has(id) && served.size < pool.length) { repeat = `${id} on day ${d}${k ? " (Next set)" : ""} after ${served.size} of ${pool.length}`; break; }
              served.add(id);
              history.push(id);
            }
        if (repeat) add("S1", `${e.slug} ${s} (${name}, learner ${L}): an item came back before the pool was done: ${repeat}`);
        else if (served.size < pool.length) add("S1", `${e.slug} ${s} (${name}, learner ${L}): ${pool.length - served.size} of ${pool.length} items never served`);
      }
    }
    const first = LEARNERS.map((L) => w.pick(e.exam, s, n, L, 20_000, 0, []).map(w.idOf).join(","));
    if (new Set(first).size === 1) add("S1", `${e.slug} ${s}: every learner gets the same first set`);
  }
  if (!pools) add("S1", "no practice pool was checked");
  // S2
  const page = code(w.files.get(PAGE) ?? "");
  if (!/pickPracticeFor\([^)]*user\.id,\s*history,\s*setNo\)/.test(page)) add("S2", "the practice page does not call pickPracticeFor(…, user.id, history, setNo)");
  const read = page.slice(page.indexOf("norwegianAttempt.findMany"), page.indexOf("norwegianAttempt.findMany") + 400);
  if (!page.includes("norwegianAttempt.findMany") || !/userId/.test(read) || !/itemId:\s*\{\s*in:/.test(read) || !/submittedAt:\s*\{\s*not:\s*null\s*\}/.test(read) || !/orderBy:\s*\{\s*createdAt:\s*"asc"\s*\}/.test(read))
    add("S2", "the practice page does not read the learner's submitted attempts on the pool, oldest first");
  if (/pickPracticeFor\([^)]*practiceDay\(\)/.test(page)) add("S2", "the day number still picks the practice set");
  return bad;
}

function world(): World {
  const files = new Map(FILES.map((p) => [p, existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n") : ""] as [string, string]));
  return {
    forms: JSON.parse(JSON.stringify(mocksMod?.MOCK_FORMS ?? [])),
    itemsOf: (f) => mocksMod?.mockItemsOf?.(f) ?? [],
    pick: shipped,
    idOf: (it) => (typeof it === "string" ? it : itemsMod?.stableItemId?.(it) ?? ""),
    files,
    mockId: (it) => mocksMod?.mockId?.(it) ?? "",
    grader: (id) => itemsMod?.getItemById?.(id),
    client: (it) => mocksMod?.toClientItem?.(it),
    label: sections?.wordTargetLabel ?? null,
    packId: (raw) => itemIdMod?.stableItemId?.(mocksMod.toSeed(raw)) ?? "",
    practiceIds: () => (itemsMod?.getItems?.({}) ?? []).map(itemsMod.stableItemId),
    reveal: (f) => mocksMod?.gradeMockObjective?.(f, {})?.reveal ?? [],
  };
}

const swap = (w: World, p: string, a: string | RegExp, b: string) => {
  const s = w.files.get(p) ?? "";
  const out = s.replace(a, b);
  if (out === s) throw new Error(`fault did not change ${p}: ${a}`);
  w.files.set(p, out);
};
const b1b2 = (w: World) => w.forms.find((f) => f.slug === "norskprove-b1b2");

const FAULTS: Record<string, [string, (w: World) => void]> = {
  "b1-old-times": ["B1", (w) => { b1b2(w).sections.forEach((s: Any, i: number) => { s.minutes = [60, 45, 75][i]; }); }],
  "b1-listen-45": ["B1", (w) => { b1b2(w).sections[1].minutes = 45; }],
  "b1-three-tasks": ["B1", (w) => { b1b2(w).omitTitles = []; }],
  "b1-no-source": ["B1", (w) => { const f = b1b2(w); f.official = f.official.filter((o: Any) => !o.url.endsWith("about-the-listening-test")); }],
  "b1-no-date": ["B1", (w) => { b1b2(w).official[2].read = ""; }],
  "b1-no-official-time": ["B1", (w) => { delete b1b2(w).sections[2].officialTime; }],
  "b3-old-band": ["B3", (w) => { const o = w.itemsOf; w.itemsOf = (f) => o(f).map((i) => (i.title === "NO-SK-MA-01" ? { ...i, payload: { ...i.payload, wordRange: [60, 90] } } : i)); }],
  "b3-old-text": ["B3", (w) => { const o = w.itemsOf; w.itemsOf = (f) => o(f).map((i) => (i.title === "NO-SK-MA-02" ? { ...i, payload: { ...i.payload, task: i.payload.task.replace("(rundt 250–350 ord)", "(120–180 ord)") } } : i)); }],
  "b3-label": ["B3", (w) => { w.label = (r) => `aim for ${r[0]}–${r[1]} words`; }],
  "b3-id-rehashed": ["B3", (w) => { w.mockId = (it) => itemIdMod.stableItemId(mocksMod.toSeed(it)); }],
  "b3-grader-old": ["B3", (w) => { w.grader = (id) => { const r = PACK.find((x) => w.packId(x) === id); return r ? mocksMod.toSeed(r) : undefined; }; }],
  "b3-practice-moved": ["B3", (w) => { const o = w.practiceIds; w.practiceIds = () => o().slice(1); }],
  "m1-old-shown": ["M1", (w) => { const o = w.reveal; w.reveal = (f) => o(f).map((r: Any) => { const raw = PACK.find((x) => w.packId(x) === r.itemId); return raw?.title === "NO-SK-MA-02" ? { ...r, modelAnswer: raw.payload.modelAnswer } : r; }); }],
  "m1-old-point": ["M1", (w) => { const o = w.reveal; w.reveal = (f) => o(f).map((r: Any) => (r.modelAnswer?.comingSoon ? { ...r, modelAnswer: { ...r.modelAnswer, markingPoints: r.modelAnswer.markingPoints.map((x: string) => x.replace("around 80 words or more", "60–90 words")) } } : r)); }],
  "m1-others-hidden": ["M1", (w) => { const o = w.reveal; w.reveal = (f) => o(f).map((r: Any) => (r.modelAnswer?.text ? { ...r, modelAnswer: { ...r.modelAnswer, text: "" } } : r)); }],
  "m1-runner": ["M1", (w) => swap(w, RUNNER, "Model answer coming soon", "")],
  "b2-card-fixed": ["B2", (w) => swap(w, CARD, "${s.label} ${s.minutes} min", "${s.label} 60 min")],
  "b2-old-copy": ["B2", (w) => { const p = "src/app/page.tsx"; w.files.set(p, w.files.get(p) + "\nconst x = \"Norskprøven B1–B2 mock: Reading 60, Listening 45, Writing 75\";"); }],
  "s1-day-window": ["S1", (w) => { const f = itemsMod.pickPracticeFor; w.pick = (e, s, n, L, day, skip) => f(e, s, n, L, [], day + skip); }],
  "s1-no-history": ["S1", (w) => { const f = itemsMod.pickPracticeFor; w.pick = (e, s, n, L, _d, skip) => f(e, s, n, L, [], skip); }],
  "s1-same-for-all": ["S1", (w) => { const f = itemsMod.pickPracticeFor; w.pick = (e, s, n, _L, _d, skip, h) => f(e, s, n, "everyone", h, skip); }],
  "s2-page-no-history": ["S2", (w) => swap(w, PAGE, "user.id, history, setNo)", "user.id, [], setNo)")],
  "s2-unsubmitted": ["S2", (w) => swap(w, PAGE, "submittedAt: { not: null }", "")],
  "s2-day-picks": ["S2", (w) => swap(w, PAGE, "user.id, history, setNo)", "user.id, history, practiceDay() + setNo)")],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (!red) {
  const w = world();
  const f = b1b2(w);
  console.log(`\n=== RR-463 gate — norskprove-b1b2 ${f ? f.sections.map((s: Any) => `${s.label} ${s.minutes}`).join(" · ") : "(none)"} · writing tasks ${f ? w.itemsOf(f).filter((i) => i.skill === "WRITING").length : 0} · picker ${itemsMod?.pickPracticeFor?.length >= 6 ? "sweep (history)" : "day window"} ===`);
  const bad = check(w);
  if (bad.length) {
    for (const [r, m] of bad.slice(0, 60)) console.error(`  ✗ ${r} ${m}`);
    const by = bad.reduce<Record<string, number>>((a, [r]) => ({ ...a, [r]: (a[r] ?? 0) + 1 }), {});
    console.error(`\nRED — ${bad.length} problem(s): ${Object.entries(by).map(([r, n]) => `${r}×${n}`).join(" ")}`);
    process.exit(1);
  }
  console.log("✓ B1 B1–B2 mock on the official HK-dir times and 2 writing tasks, sources dated · B3 official word targets (80+ / 250–350), ids kept, practice ids unchanged · B2 pages take the times from the form · M1 the two old-length model answers say 'coming soon', every other model answer kept · S1 no item back before the pool is done, per learner · S2 page passes the learner's submitted history");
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
  if (hit.length) console.log(`RED   --red=${n.padEnd(20)} → ${rule}  ${hit[0][1]}`);
  else { missed++; console.error(`GREEN --red=${n} — NOT caught by ${rule} (the gate is blind to this fault)`); }
}
if (missed) { console.error(`\n✗ ${missed} injected fault(s) were not caught`); process.exit(1); }
console.log(`\n✓ all ${names.length} injected fault(s) turned the gate RED by their own rule`);
