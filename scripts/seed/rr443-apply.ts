// RR-443 · write the AlmiNorwegian mock items (98) to NorwegianItem. CREATE ONLY, keyed by title.
//
//   npx tsx scripts/seed/rr443-apply.ts                                DRY RUN (default): reads only, prints counts
//   RR443_WRITE=yes npx tsx scripts/seed/rr443-apply.ts --confirm      WRITE: needs BOTH, after the owner's GREEN
//
// NorwegianItem has no unique key, so "keyed by title" is enforced here: an item whose title already has a row is never
// created again, and the run refuses if a title has two rows or a row differs from the item. Nothing is updated or
// deleted; the existing rows (the 320 practice items, if present) are read only and reported.
//
// Row shape (the pack's fields mapped onto the table's columns, content unchanged):
//   track/exam    CITIZENSHIP + STATSBORGERPROVEN / NORSKPROVE_B1B2; the MUNTLIG_B1 pack → NORSKPROVE_B1B2 SPEAKING
//                 (MUNTLIG_B1 is not a NorwegianExam: the oral part belongs to Norskprøven)
//   prompt        writing/speaking: the task text; objective: the part name ("Historie", "Leseforståelse", …)
//   payload       the pack payload VERBATIM, plus mockExam, mockForm and part (no columns for them)
//   answer        objective: { type: "MOCK", byQuestion: { q1: "b", … } } (the same keys as in the payload); else null
//   maxPoints     objective: number of questions; else 0
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, type Prisma } from "@prisma/client";

type Pack = { title: string; exam: string; skill: string; taskType: string; part: string; mockForm: string; payload: Record<string, unknown> & { questions?: { id: string; answer: string }[] } };

export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

export function toRow(it: Pack) {
  const objective = it.taskType === "MCQ_SINGLE";
  return {
    track: "CITIZENSHIP",
    exam: it.exam === "MUNTLIG_B1" ? "NORSKPROVE_B1B2" : it.exam,
    skill: it.skill,
    taskType: it.taskType,
    difficulty: "CORE",
    title: it.title,
    prompt: objective ? it.part : String(it.payload.task ?? it.part),
    payload: { ...it.payload, mockExam: it.exam, mockForm: it.mockForm, part: it.part },
    answer: objective ? { type: "MOCK", byQuestion: Object.fromEntries((it.payload.questions ?? []).map((q) => [q.id, q.answer])) } : null,
    maxPoints: objective ? (it.payload.questions ?? []).length : 0,
    active: true,
  } as const;
}
type Row = ReturnType<typeof toRow>;
const COLS = ["track", "exam", "skill", "taskType", "difficulty", "prompt", "payload", "answer", "maxPoints", "active"] as const;
const same = (a: Row, b: Record<string, unknown>) => COLS.every((c) => canon(a[c]) === canon(b[c]));

async function main() {
  const confirm = process.argv.includes("--confirm");
  const flag = process.env.RR443_WRITE === "yes";
  if (confirm !== flag) { console.error("✗ a write needs BOTH --confirm and RR443_WRITE=yes; got only one. Nothing done."); process.exit(2); }
  const WRITE = confirm && flag;

  const mock = (JSON.parse(readFileSync(join(process.cwd(), "src", "data", "mocks.json"), "utf8")) as Pack[]).map(toRow);
  const practice = new Set<string>();
  for (const f of readdirSync(join(process.cwd(), "src", "data", "items")).filter((f) => f.endsWith(".json")))
    for (const it of JSON.parse(readFileSync(join(process.cwd(), "src", "data", "items", f), "utf8"))) practice.add(it.title);

  const prisma = new PrismaClient();
  try {
    const rows = (await prisma.norwegianItem.findMany({ select: { title: true, track: true, exam: true, skill: true, taskType: true, difficulty: true, prompt: true, payload: true, answer: true, maxPoints: true, active: true } })) as Record<string, unknown>[];
    const byTitle = new Map<string, Record<string, unknown>[]>();
    for (const r of rows) byTitle.set(String(r.title), [...(byTitle.get(String(r.title)) ?? []), r]);
    const grid = (xs: { exam: unknown; skill: unknown }[]) => xs.reduce<Record<string, number>>((a, x) => ((a[`${x.exam}/${x.skill}`] = (a[`${x.exam}/${x.skill}`] ?? 0) + 1), a), {});

    const create = mock.filter((m) => !byTitle.has(m.title));
    const unchanged = mock.filter((m) => byTitle.get(m.title)?.length === 1 && same(m, byTitle.get(m.title)![0]));
    const differs = mock.filter((m) => byTitle.has(m.title) && !(byTitle.get(m.title)!.length === 1 && same(m, byTitle.get(m.title)![0])));
    const practiceInDb = [...practice].filter((t) => byTitle.has(t)).length;
    const other = rows.filter((r) => !practice.has(String(r.title)) && !mock.some((m) => m.title === r.title)).length;

    console.log(`=== RR-443 mocks apply — ${WRITE ? "WRITE" : "DRY RUN (nothing is written)"} ===`);
    console.log(`bundle: mocks ${mock.length} items · practice ${practice.size} titles`);
    console.log(`database before: ${rows.length} NorwegianItem rows  ${JSON.stringify(grid(rows as { exam: unknown; skill: unknown }[]))}`);
    console.log(`mocks would create: ${create.length}  ${JSON.stringify(grid(create))}`);
    console.log(`mocks already present and identical: ${unchanged.length}`);
    console.log(`mock titles present with OTHER content or twice (never written): ${differs.length}${differs.length ? "  " + differs.slice(0, 5).map((d) => d.title).join(", ") : ""}`);
    console.log(`practice titles in the database: ${practiceInDb} of ${practice.size} (never written by this script)`);
    console.log(`rows in the database that are in neither bundle (left alone): ${other}`);
    if (differs.length) { console.error("✗ refusing: a mock title already exists with different content"); process.exitCode = 1; return; }
    if (!WRITE) return;

    const res = await prisma.$transaction(
      (tx) => tx.norwegianItem.createMany({ data: create.map((c) => ({ ...c, payload: c.payload as Prisma.InputJsonValue, answer: (c.answer ?? undefined) as Prisma.InputJsonValue | undefined })) as Prisma.NorwegianItemCreateManyInput[] }),
      { timeout: 300_000, maxWait: 60_000 },
    );
    const after = (await prisma.norwegianItem.findMany({ select: { title: true, exam: true, skill: true } })) as { title: string; exam: unknown; skill: unknown }[];
    const titles = new Set(after.map((a) => a.title));
    const left = mock.filter((m) => !titles.has(m.title)).length;
    console.log(`\n✓ written: created ${res.count}. database after: ${after.length} rows  ${JSON.stringify(grid(after))}`);
    console.log(`  mocks still missing: ${left}`);
    if (left) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "<address hidden>"));
  process.exit(1);
});
