// RR-487 · ONE row of NorwegianItem still names the former King as today's. Owner's GREEN: 20 Dec 2026.
//
//   npx tsx scripts/seed/rr487-king.ts                              DRY RUN (default): reads only, shows before and after
//   RR487_KING=yes npx tsx scripts/seed/rr487-king.ts --confirm     WRITE: needs BOTH
//
// It changes that one question in that one row and nothing else. It refuses when the row is missing, double, or not as expected.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, type Prisma } from "@prisma/client";

type Q = { id: string; stem: string; options: { id: string; text: string }[]; answer: string; explanation?: string };
type Item = { title: string; payload: { questions?: Q[] } & Record<string, unknown> };
const STEM = "Hvem er Norges konge i dag (2026)?";
const items = JSON.parse(readFileSync(join(process.cwd(), "src/data/mocks.json"), "utf8")) as Item[];
const item = items.find((i) => i.payload.questions?.some((q) => q.stem === STEM))!;
const right = item.payload.questions!.find((q) => q.stem === STEM)!;
const show = (q: Q) => `${q.options.map((o) => `${o.id}) ${o.text}`).join("  ")}  · key ${q.answer} · ${q.explanation ?? "no explanation"}`;

async function main() {
  const confirm = process.argv.includes("--confirm"), flag = process.env.RR487_KING === "yes";
  if (confirm !== flag) { console.error("✗ a write needs BOTH --confirm and RR487_KING=yes; got only one. Nothing done."); process.exit(2); }
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.norwegianItem.findMany({ where: { title: item.title }, select: { id: true, payload: true } });
    if (rows.length !== 1) { console.error(`✗ refusing: ${rows.length} rows have the title "${item.title}", expected 1`); process.exitCode = 1; return; }
    const payload = rows[0].payload as unknown as Item["payload"], at = payload.questions?.findIndex((q) => q.stem === STEM) ?? -1, old = payload.questions?.[at];
    if (!old) { console.error("✗ refusing: the question is not in that row"); process.exitCode = 1; return; }
    console.log(`=== RR-487 one question — ${confirm ? "WRITE" : "DRY RUN (nothing is written)"} ===\nrow ${rows[0].id}\nbefore: ${show(old)}\nafter:  ${show(right)}`);
    if (JSON.stringify(old.options) === JSON.stringify(right.options)) { console.log("already right; nothing to do"); return; }
    const key = old.options.find((o) => o.id === old.answer)?.text;
    if (key !== "Harald V" || old.answer !== right.answer) { console.error("✗ refusing: the row is not as expected (the key must stay the same letter)"); process.exitCode = 1; return; }
    if (!confirm) return;
    const next = { ...payload, questions: payload.questions!.map((q, i) => (i === at ? right : q)) };
    await prisma.norwegianItem.update({ where: { id: rows[0].id }, data: { payload: next as unknown as Prisma.InputJsonValue } });
    const back = (await prisma.norwegianItem.findUnique({ where: { id: rows[0].id }, select: { payload: true } }))!.payload as unknown as Item["payload"];
    const ok = back.questions!.length === payload.questions!.length && back.questions![at].options.find((o) => o.id === back.questions![at].answer)?.text === right.options.find((o) => o.id === right.answer)!.text;
    console.log(ok ? "✓ written and read back" : "✗ read back differs"); if (!ok) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error(String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "<address hidden>")); process.exit(1); });
