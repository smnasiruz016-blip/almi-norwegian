// RR-443 · the list of listening clips to pre-render ONCE (scripts/audio/render-edge.py reads it). Built in TypeScript
// because a practice clip is named by the item's stableItemId (a SHA-256 over the item, src/lib/no/items.ts).
//
//   npx tsx scripts/audio/build-audio-jobs.mts      → scripts/audio/audio-jobs.json
//
// Voices (free Edge, edge-tts): Mann = nb-NO-FinnNeural, Kvinne = nb-NO-PernilleNeural. nb-NO-IselinNeural, named in the
// command as an option, is not offered by Edge today (only Finn and Pernille are listed), so a third or fourth speaker in a
// scene reuses a voice at a lower pitch to stay distinguishable.
//
// Speaker labels are NEVER spoken:
//  - mock fragments: every line starts "Mann:" or "Kvinne:"; the label picks the voice and is cut off;
//  - practice: 56 of the 60 transcripts are one voice (announcements, voicemails, monologues), spoken exactly as written;
//    4 are dialogues with inline labels ("Kunde: … Ekspeditør: …"). Their labels are listed here BY HAND (checked against
//    every "Word:" in all 60 transcripts), each mapped to a voice; the text is split at those labels only.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { getItems, stableItemId } from "../../src/lib/no/items";
import { MOCK_ITEMS } from "../../src/lib/no/mocks";

const FINN = "nb-NO-FinnNeural";
const PERNILLE = "nb-NO-PernilleNeural";
type Turn = { voice: string; pitch: number; text: string };
type Job = { name: string; out: string; url: string; rate: number; turns: Turn[]; kind: "mock" | "practice"; title: string };

const RATE: Record<string, number> = { A1: -10, A2: -8, B1: -5, B2: 0, C1: 0 };

// The four practice dialogues: label → [voice, pitch offset in Hz]
const DIALOGUES: Record<string, Record<string, [string, number]>> = {
  "Debate on tuition": { Ordstyrer: [PERNILLE, 0], "Debattant A": [FINN, 0], "Debattant B": [FINN, -12] },
  "Discussion on statistics": { Programleder: [PERNILLE, 0], Forsker: [FINN, 0] },
  "Speakers and views": { Ordstyrer: [PERNILLE, -12], Anders: [FINN, 0], Beate: [PERNILLE, 0], Christian: [FINN, -12] },
  "At the bakery": { Kunde: [FINN, 0], "Ekspeditør": [PERNILLE, 0] },
};

function splitDialogue(text: string, labels: Record<string, [string, number]>): Turn[] {
  const names = Object.keys(labels).map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(?:^|(?<=[.!?…»"]\\s))(${names.join("|")}):\\s`, "g");
  const marks = [...text.matchAll(re)];
  if (!marks.length || marks[0].index !== 0) throw new Error(`dialogue does not start with a known label: ${text.slice(0, 40)}`);
  return marks.map((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index! : text.length;
    const [voice, pitch] = labels[m[1]];
    return { voice, pitch, text: text.slice(m.index! + m[0].length, end).trim() };
  });
}

const jobs: Job[] = [];
for (const it of MOCK_ITEMS.filter((i) => i.skill === "LISTENING")) {
  const turns = it.payload.audioScript!.split("\n").filter((l) => l.trim()).map((line) => {
    const m = line.match(/^\s*(Mann|Kvinne)\s*:\s*/);
    if (!m) throw new Error(`${it.title}: unlabelled line`);
    return { voice: m[1] === "Mann" ? FINN : PERNILLE, pitch: 0, text: line.slice(m[0].length).trim() };
  });
  jobs.push({ kind: "mock", title: it.title, name: it.title, out: `public/audio/no/mock/${it.title}.mp3`, url: `/audio/no/mock/${it.title}.mp3`, rate: 0, turns });
}
const seenIds = new Set<string>();
for (const it of getItems({}).filter((i) => i.skill === "LISTENING")) {
  const id = stableItemId(it);
  if (seenIds.has(id)) throw new Error(`duplicate practice id ${id}`);
  seenIds.add(id);
  const text = String((it.payload as { transcript?: string }).transcript ?? "").trim();
  if (!text) throw new Error(`${it.title}: no transcript`);
  const turns = DIALOGUES[it.title]
    ? splitDialogue(text, DIALOGUES[it.title])
    : [{ voice: parseInt(id.slice(-1), 16) % 2 ? FINN : PERNILLE, pitch: 0, text }];
  jobs.push({ kind: "practice", title: it.title, name: id, out: `public/audio/no/practice/${id}.mp3`, url: `/audio/no/practice/${id}.mp3`, rate: RATE[it.cefr ?? ""] ?? 0, turns });
}
const used = Object.keys(DIALOGUES).filter((t) => jobs.some((j) => j.kind === "practice" && j.title === t));
if (used.length !== Object.keys(DIALOGUES).length) throw new Error(`a dialogue title was not found: ${Object.keys(DIALOGUES).filter((t) => !used.includes(t))}`);
writeFileSync(join(process.cwd(), "scripts", "audio", "audio-jobs.json"), JSON.stringify(jobs, null, 2) + "\n");
console.log(`${jobs.length} clips: mock ${jobs.filter((j) => j.kind === "mock").length}, practice ${jobs.filter((j) => j.kind === "practice").length} (dialogues ${used.length}, turns ${jobs.filter((j) => j.turns.length > 1).map((j) => j.turns.length).join("/")})`);
