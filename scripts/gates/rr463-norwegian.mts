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
//  B2 COPY      the pages that state mock times take them from the form (s.minutes): the practice card, /mock and
//               /mock/<form>; no page keeps the old B1–B2 times (60 / 45 / 75) or "3 writing tasks" for it
//  S1 SWEEP     per learner, no practice item comes back on a later day until every item of its pool has been done: a
//               learner who does each day's set and one "Next set" (all answered), and a learner who practises only
//               every third day, are never served an item twice before the whole pool has been served; and two learners
//               get different first sets
//  S2 PAGE      the practice page reads the learner's SUBMITTED attempts on the pool (oldest first) and passes them to
//               pickPracticeFor(…, user.id, history, setNo); the day number no longer picks the set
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

/** One set, as the practice page asks for it on `day` after `skip` "Next set" presses, with the learner's history. The
 *  RR-443 picker (5 arguments: …, learner, round) took the round = day + "Next set"; the sweep (6: …, learner, history,
 *  skip) takes the history. Either way it is the shipped function. */
type Pick = (exam: string, skill: string, n: number, learner: string, day: number, skip: number, history: string[]) => Any[];
type World = { forms: Any[]; itemsOf: (f: Any) => Any[]; pick: Pick; idOf: (it: Any) => string; files: Map<string, string> };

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
  console.log("✓ B1 B1–B2 mock on the official HK-dir times and 2 writing tasks, sources dated · B2 pages take the times from the form · S1 no item back before the pool is done, per learner · S2 page passes the learner's submitted history");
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
