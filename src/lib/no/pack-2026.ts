// RR-487 · the 2026 mocks: 4 Statsborgerprøven, 4 Samfunnskunnskapsprøven, 3 oral papers for each official Norskprøven
// level with one extra practice set, 3 practice sets towards C1, and 2 full Norskprøven C1 mocks with 2 study-aid sets.
//
// SERVER ONLY. src/data/pack2026/*.json are the owner's packs byte for byte (_handoffs/factory/AlmiNorwegian/pack2026, keys
// checked blind in the *_KEYCHECK.md files). They hold every key, transcript, partner answer and model answer, so a page
// gets toClientPack(), never a raw mock; the rest goes out with the marks, after Finish (gradePack).
//
// What is NOT official is said where it is shown: the sets towards C1 are not a Norskprøven paper; the C1 multiple-choice
// questions are study aids (the real C1 has none); the order of a mock's tasks follows HK-dir's oral page.
import civicsRaw from "@/data/pack2026/civics.json";
import oralRaw from "@/data/pack2026/oral.json";
import c1Raw from "@/data/pack2026/c1.json";
import a1a2Productive from "@/data/items/norskprove-a1a2-productive.json";
import { stableItemId } from "./item-id";
import type { NorwegianItemSeed } from "./items";
import type { CefrLevel, NorwegianExam, NorwegianSkill, NorwegianTrack } from "./types";
import type { PackGroup, PackMark, PackMockClient, PackModel, PackPart, PackQuestion, PackReveal, PackSection, PackSpeakTask, PackTurn } from "./pack-shared";

/* ── the packs' own shapes ────────────────────────────────────────────────────────────────────────────────────────── */
interface RawCivics { id: string; number: number; scored: boolean; type: "mcq3" | "picture_mcq3"; topic: string; stem_nb: string; options: { label: string; text: string }[]; key: string; explanation_en: string; source_title: string; source_url: string; source_checked: string }
interface RawCivicsMock { mock_id: string; title_nb: string; questions_total: number; questions_scored: number; time_minutes: number; pass_mark: number; questions: RawCivics[] }
interface RawLine { speaker?: string; voice: string; text: string }
interface RawOral { id: string; level: string; type: "picture" | "opinion" | "compare" | "discuss"; maps_to_nb: string; prompt_nb: string; prompt_voice: string; picture_brief_nb: string | null; partner_lines: RawLine[] | null; prep_seconds: number; target_speaking_seconds: number; model_answer_nb: string; model_answer_turns_nb: string[] | null; model_voice: string; criteria_en: string; criterion_note_en: string }
interface RawAid { id: string; q: string; options: string[]; key: string; reason: string; evidence: string; text?: string }
interface RawC1 {
  set_id: string; title_nb: string;
  part1_listening_writing: {
    task1_listening_summary: { title_nb: string; instruction_nb: string; plays: number; pause_after_first_seconds: number; max_words: number; transcript_turns: Required<RawLine>[]; model_summary_nb: string; practice_items: RawAid[] };
    task2_argumentative_writing: { instruction_nb: string; min_words: number; max_words: number; options: { prompt_nb: string; model_answer_nb: string }[] };
  };
  part2_reading_oral: {
    instruction_nb: string; texts: { id: string; title_nb: string; text_nb: string }[];
    task1_summary_text1: { instruction_nb: string; model_answer_nb: string };
    task2_viewpoints_texts2_3: { instruction_nb: string; model_answer_nb: string };
    task3_claim: { claim_nb: string; model_answer_nb: string };
    practice_items: RawAid[];
  };
}
const CIVICS = civicsRaw as unknown as Record<"statsborgerproven" | "samfunnskunnskapsproven", { mocks: RawCivicsMock[] }>;
const ORAL = (oralRaw as unknown as { levels: { level: string; tasks: RawOral[] }[] }).levels;
const C1 = (c1Raw as unknown as { sets: RawC1[] }).sets;

export const FEMALE = "nb-NO-PernilleNeural", MALE = "nb-NO-FinnNeural";
export const packClip = (id: string) => `/audio/no/pack2026/${id}.mp3`;
export const packPicture = (id: string) => `/pictures/no/${id}.svg`;
export interface Clip { voice: string; text: string }
const CLIPS = new Map<string, Clip[]>();
const clip = (id: string, lines: Clip[]) => { CLIPS.set(id, lines); return packClip(id); };
/** Every pre-recorded sound, word for word from the packs: scripts/seed/build-audio-manifest.mts writes it out. */
export const packClips = () => CLIPS;

/* ── one gradable task, for the existing AI grader ────────────────────────────────────────────────────────────────── */
export interface PackTask { id: string; seed: NorwegianItemSeed }
const TASKS = new Map<string, PackTask>();
const C1_EXAM = { exam: "BERGENSTEST" as NorwegianExam, track: "UNIVERSITY" as NorwegianTrack }; // where a C1 task sits in the database: the enum has no C1 value, and no migration is worth one
function task(id: string, t: { exam: NorwegianExam; track: NorwegianTrack; skill: "WRITING" | "SPEAKING"; prompt: string; criteria: string[]; examName?: string; cefr?: CefrLevel; title?: string; extra?: object }): string {
  TASKS.set(id, { id, seed: { track: t.track, exam: t.exam, skill: t.skill as NorwegianSkill, taskType: t.skill === "WRITING" ? "WRITING_PROMPT" : "SPEAKING_PROMPT", difficulty: "CORE", cefr: t.cefr, examName: t.examName, title: t.title ?? id, prompt: t.prompt, payload: { criteria: t.criteria, ...t.extra }, answer: null, maxPoints: 0 } });
  return id;
}
export const packSeedById = (id: string): NorwegianItemSeed | undefined => TASKS.get(id)?.seed;

/* ── a mock: what the page gets, and what it gets only after Finish ───────────────────────────────────────────────── */
interface Key { answer: string; counts: boolean; reason: string; evidence: string | null; source: PackMark["source"]; topic: string; stem: string; options: { id: string; text: string }[]; picture: boolean; place: { exam: NorwegianExam; track: NorwegianTrack; skill: NorwegianSkill } }
export interface PackMock { page: PackMockClient; keys: Map<string, Key>; transcripts: PackReveal["transcripts"]; models: Record<string, PackModel>; examSlug: string; official: { url: string; read: string }[] }

const READ = "2026-12-18";
const HK = "https://prove.hkdir.no/en";
const OFFICIAL = {
  statsborger: { url: `${HK}/norwegian-citizenship-test/read-about-the-test-citizenship-test`, read: READ },
  samfunn: { url: `${HK}/social-studies-test/read-about-the-test-social-studies`, read: READ },
  oral: { url: `${HK}/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-oral-communication-test`, read: READ },
  c1: { url: `${HK}/norwegian-language-c1-higher-academic-level/read-about-the-test-norwegian-language-c1`, read: READ },
};

/* knowledge tests */
function civics(kind: "statsborgerproven" | "samfunnskunnskapsproven", m: RawCivicsMock, n: number): PackMock {
  const sb = kind === "statsborgerproven";
  const name = sb ? "Statsborgerprøven" : "Samfunnskunnskapsprøven";
  const place = sb ? { exam: "STATSBORGERPROVEN" as const, track: "CITIZENSHIP" as const } : { exam: "SAMFUNNSKUNNSKAP" as const, track: "PERMANENT_RESIDENCE" as const };
  const voice = n % 2 ? FEMALE : MALE;
  const keys: PackMock["keys"] = new Map();
  const items = m.questions.map((q): PackQuestion => {
    const picture = q.type === "picture_mcq3";
    const options = q.options.map((o) => ({ id: o.label, text: o.text.replace(/^Bilde: /, ""), picture: picture ? packPicture(`${q.id}-${o.label}`) : null }));
    keys.set(q.id, { answer: q.key, counts: q.scored, reason: q.explanation_en, evidence: null, source: { title: q.source_title, url: q.source_url, checked: q.source_checked }, topic: q.topic, stem: q.stem_nb, options: q.options.map((o) => ({ id: o.label, text: o.text })), picture, place: { ...place, skill: "KNOWLEDGE" } });
    return { id: q.id, stem: q.stem_nb, options, audio: clip(q.id, [q.stem_nb, ...(picture ? [] : q.options.map((o) => `${o.label}: ${o.text}`))].map((text) => ({ voice, text }))) };
  });
  const trial = m.questions_total - m.questions_scored;
  return {
    keys, transcripts: {}, models: {}, examSlug: kind, official: [sb ? OFFICIAL.statsborger : OFFICIAL.samfunn],
    page: {
      slug: `${sb ? "statsborgerproven" : "samfunnskunnskapsproven"}-2026-${n}`, group: sb ? "statsborger" : "samfunn", title: `${name} · full mock ${n}`, label: null, trial,
      lead: `${m.questions_total} questions in ${m.time_minutes} minutes, like the real test. Every question can be read aloud.${sb ? "" : " Two questions use pictures."}`,
      real: { name, total: m.questions_total, scored: m.questions_scored, need: m.pass_mark },
      sections: [{ code: "TEST", name, minutes: m.time_minutes, notes: [`${trial} of the ${m.questions_total} questions are trial questions that do not count. As in the real test, you are not told which.`], parts: [{ kind: "quiz", id: m.mock_id, title: name, note: null, items }] }],
    },
  };
}

/* the oral papers */
const LEVELS = {
  "A1-A2": { slug: "a1a2", name: "A1–A2", exam: "NORSKPROVE_A1A2" as const, track: "GETTING_STARTED" as const, examSlug: "norskprove-a1a2", official: true },
  "A2-B1": { slug: "a2b1", name: "A2–B1", exam: "NORSKPROVE_A2B1" as const, track: "PERMANENT_RESIDENCE" as const, examSlug: "norskprove-a2b1", official: true },
  "B1-B2": { slug: "b1b2", name: "B1–B2", exam: "NORSKPROVE_B1B2" as const, track: "CITIZENSHIP" as const, examSlug: "norskprove-b1b2", official: true },
  "B2-C1": { slug: "c1", name: "towards C1", exam: "BERGENSTEST" as const, track: "UNIVERSITY" as const, examSlug: "norskprove-c1", official: false },
} as const;
type LevelKey = keyof typeof LEVELS;
/** Which tasks (01–15: 1–4 picture, 5–8 opinion, 9–12 comparison, 13–15 pair) make which form, in HK-dir's order:
 *  A1–A2 introduce yourself, picture, pair, topic · A2–B1 topic, pair, opinion · B1–B2 opinion, pair, position with
 *  preparation. What is left over is one practice set per level, so no task is lost. */
export const ORAL_FORMS: Record<LevelKey, { mocks: (number | "SELF")[][]; sets: number[][] }> = {
  "A1-A2": { mocks: [["SELF", 1, 13, 5], ["SELF", 2, 14, 6], ["SELF", 3, 15, 10]], sets: [[4, 7, 8, 9, 11, 12]] },
  "A2-B1": { mocks: [[1, 13, 5], [2, 14, 6], [3, 15, 7]], sets: [[4, 8, 9, 10, 11, 12]] },
  "B1-B2": { mocks: [[1, 13, 5], [2, 14, 6], [3, 15, 7]], sets: [[4, 8, 9, 10, 11, 12]] },
  "B2-C1": { mocks: [], sets: [[1, 5, 9, 10, 13], [2, 6, 11, 14, 4], [3, 7, 8, 12, 15]] },
};
const SELF = (a1a2Productive as unknown as NorwegianItemSeed[]).find((i) => i.title === "Present yourself" && i.skill === "SPEAKING")!;
const selfPayload = SELF.payload as { stimulus: string; criteria: string[] };
const OTHER: Record<string, string> = { [FEMALE]: "Kvinne", [MALE]: "Mann" };

function oralTask(t: RawOral, level: LevelKey, models: PackMock["models"]): PackSpeakTask {
  const L = LEVELS[level], partner = t.partner_lines ?? [];
  task(t.id, { exam: L.exam, track: L.track, skill: "SPEAKING", prompt: [t.prompt_nb, t.picture_brief_nb ? `Bildet: ${t.picture_brief_nb}` : "", partner.length ? `Samtalepartneren sier: ${partner.map((l) => l.text).join(" / ")}` : ""].filter(Boolean).join("\n"), criteria: [t.criteria_en, t.criterion_note_en], examName: L.official ? undefined : "practice towards Norskprøven C1 (not an official paper)", cefr: L.official ? undefined : "C1" });
  const turns: PackTurn[] = partner.length
    ? partner.map((l, i) => ({ audio: clip(`${t.id}-L${i + 1}`, [{ voice: l.voice, text: l.text }]), prep: i ? 0 : t.prep_seconds, seconds: Math.round(t.target_speaking_seconds / partner.length / 5) * 5 }))
    : [{ audio: null, prep: t.prep_seconds, seconds: t.target_speaking_seconds }];
  const mine = t.model_answer_turns_nb;
  models[t.id] = {
    text: partner.length ? "" : t.model_answer_nb, note: t.criterion_note_en, points: [t.criteria_en],
    audio: partner.length ? null : clip(`${t.id}-M`, [{ voice: t.model_voice, text: t.model_answer_nb }]),
    lines: partner.length ? partner.flatMap((l, i) => [{ who: OTHER[l.voice], text: l.text, audio: packClip(`${t.id}-L${i + 1}`) }, ...(mine?.[i] ? [{ who: "Deg", text: mine[i], audio: clip(`${t.id}-M${i + 1}`, [{ voice: t.model_voice, text: mine[i] }]) }] : [])]) : [],
  };
  return {
    id: t.id, title: t.maps_to_nb, note: null, prompt: t.prompt_nb, promptAudio: clip(`${t.id}-P`, [{ voice: t.prompt_voice, text: t.prompt_nb }]),
    picture: t.picture_brief_nb ? packPicture(t.id) : null,
    // the tasks towards C1 say "the picture is described below", so the description belongs to the task there
    pictureText: t.picture_brief_nb && !L.official ? t.picture_brief_nb : null, after: [], turns,
  };
}
function oralForm(level: LevelKey, pick: (number | "SELF")[], slug: string, title: string, set: boolean): PackMock {
  const L = LEVELS[level], raw = ORAL.find((l) => l.level === level)!.tasks;
  const models: PackMock["models"] = {};
  const tasks = pick.map((n): PackSpeakTask => {
    if (n !== "SELF") return oralTask(raw[n - 1], level, models);
    const id = stableItemId(SELF);
    models[id] = { text: "", lines: [], audio: null, note: "Your answer is about you, so there is no model answer.", points: selfPayload.criteria };
    return { id, title: "Presentere deg selv (1–2 min)", note: null, prompt: selfPayload.stimulus, promptAudio: clip("OR-SELF-P", [{ voice: FEMALE, text: selfPayload.stimulus }]), picture: null, pictureText: null, after: [], turns: [{ audio: null, prep: 0, seconds: 90 }] };
  });
  // room to listen, think and press; the exam lasts about 20–25 minutes with two candidates, so one learner needs less
  const speaking = tasks.reduce((n, t) => n + t.turns.reduce((k, u) => k + u.prep + u.seconds, 0), 0);
  const minutes = set ? Math.ceil((speaking / 60) * 1.25 / 5) * 5 : 25;
  return {
    keys: new Map(), transcripts: {}, models, examSlug: L.examSlug, official: [L.official ? OFFICIAL.oral : OFFICIAL.c1],
    page: {
      slug, group: "oral", title, real: null, trial: 0,
      label: set ? (L.official ? "Extra practice, not in the order of an exam paper" : "Practice towards C1, not an official Norskprøven paper") : null,
      lead: set ? `${tasks.length} speaking tasks with a recorded voice and model answers.` : `The parts of HK-dir's ${L.name} oral paper, with a recorded partner in the pair task.`,
      sections: [{ code: "MUNTLIG", name: "Muntlig", minutes, notes: [set ? "The clock is practice guidance." : "The real oral test lasts about 20–25 minutes, usually with another candidate. The clock here is 25 minutes."], parts: [{ kind: "speak", id: slug, tasks }] }],
    },
  };
}

/* Norskprøven C1 */
const C1_WRITING = ["Presents the matter clearly and answers the task", "The text holds together: paragraphs, linking, a clear line of thought", "Precise, varied vocabulary in an academic register", "Grammar and sentence building at C1, few errors"];
const C1_SPEAKING = ["Content: the main points are correct and complete", "The talk holds together and is easy to follow", "Precise, varied vocabulary", "Grammar at C1, few errors"];
const aidKeys = (xs: RawAid[], keys: PackMock["keys"], skill: "LISTENING" | "READING") => xs.map((i): PackQuestion => {
  const options = i.options.map((text, k) => ({ id: "ABC"[k], text }));
  keys.set(i.id, { answer: i.key, counts: true, reason: i.reason, evidence: i.evidence, source: null, topic: i.text ?? "", stem: i.q, options, picture: false, place: { ...C1_EXAM, skill } });
  return { id: i.id, stem: i.q, audio: null, options: options.map((o) => ({ ...o, picture: null })) };
});
const talk = (s: RawC1) => clip(`${s.set_id}-L`, s.part1_listening_writing.task1_listening_summary.transcript_turns.map((t) => ({ voice: t.voice, text: t.text })));
const talkText = (s: RawC1) => s.part1_listening_writing.task1_listening_summary.transcript_turns.map((t) => ({ who: t.speaker, text: t.text }));
const textsOf = (s: RawC1) => s.part2_reading_oral.texts.map((t, i) => ({ id: t.id, title: `Tekst ${i + 1}: ${t.title_nb}`, body: t.text_nb }));

function c1Mock(s: RawC1, n: number): PackMock {
  const p1 = s.part1_listening_writing, p2 = s.part2_reading_oral, t1 = p1.task1_listening_summary, t2 = p1.task2_argumentative_writing;
  const models: PackMock["models"] = {}, id = (x: string) => `${s.set_id}-${x}`;
  const w = (tid: string, prompt: string, model: string, words: string) => {
    task(tid, { ...C1_EXAM, skill: "WRITING", prompt, criteria: [...C1_WRITING, words], examName: "Norskprøven C1 (HK-dir)", cefr: "C1" });
    models[tid] = { text: model, lines: [], audio: null, note: null, points: [...C1_WRITING, words] };
  };
  // the AI grader must know what the summary is a summary OF
  w(id("W1"), `${t1.instruction_nb}\n\nSamtalen (kandidaten har hørt den to ganger):\n${t1.transcript_turns.map((l) => `${l.speaker}: ${l.text}`).join("\n")}`, t1.model_summary_nb, "At most 350 words");
  const choices = t2.options.map((o, i) => { const tid = id(`W2-${"AB"[i]}`); w(tid, `${t2.instruction_nb}\n\n${o.prompt_nb}`, o.model_answer_nb, "300–400 words"); return { id: tid, text: o.prompt_nb }; });
  const voices = n % 2 ? [FEMALE, MALE] : [MALE, FEMALE];
  const sp = (k: 1 | 2 | 3, title: string, prompt: string, model: string, seconds: number, about: string): PackSpeakTask => {
    const tid = id(`O${k}`);
    task(tid, { ...C1_EXAM, skill: "SPEAKING", prompt: `${prompt}${about ? `\n\n${about}` : ""}`, criteria: C1_SPEAKING, examName: "Norskprøven C1 (HK-dir)", cefr: "C1" });
    models[tid] = { text: model, lines: [], audio: clip(`${tid}-M`, [{ voice: voices[1], text: model }]), note: null, points: C1_SPEAKING };
    return { id: tid, title, note: k === 3 ? "You see this claim only now, after tasks 1 and 2." : null, prompt, promptAudio: clip(`${tid}-P`, [{ voice: voices[0], text: prompt }]), picture: null, pictureText: null, after: k === 3 ? [id("O1"), id("O2")] : [], turns: [{ audio: null, prep: k === 3 ? 30 : 0, seconds }] };
  };
  const [x1, x2, x3] = p2.texts;
  const oral = [
    sp(1, "Oppgave 1 · sammendrag av tekst 1", p2.task1_summary_text1.instruction_nb, p2.task1_summary_text1.model_answer_nb, 300, `Tekst 1 (${x1.title_nb}):\n${x1.text_nb}`),
    sp(2, "Oppgave 2 · synspunktene i tekst 2 og 3", p2.task2_viewpoints_texts2_3.instruction_nb, p2.task2_viewpoints_texts2_3.model_answer_nb, 300, `Tekst 2 (${x2.title_nb}):\n${x2.text_nb}\n\nTekst 3 (${x3.title_nb}):\n${x3.text_nb}`),
    sp(3, "Oppgave 3 · for eller mot en påstand", `Argumenter for eller mot påstanden: «${p2.task3_claim.claim_nb}»`, p2.task3_claim.model_answer_nb, 240, ""),
  ];
  const texts: PackPart = { kind: "texts", id: id("T"), texts: textsOf(s), plan: [oral[0].prompt, oral[1].prompt] };
  const sections: PackSection[] = [
    { code: "DEL1", name: "Del 1 · Lytting og skriving", minutes: 150, notes: ["You hear the conversation twice, with a minute's pause. You share the 2 hours 30 minutes between the two tasks yourself."], parts: [
      { kind: "listen", id: id("L"), title: `Oppgave 1 · ${t1.title_nb}`, instruction: t1.instruction_nb, audio: talk(s), pause: t1.pause_after_first_seconds },
      { kind: "write", id: id("W1"), title: "Sammendraget ditt", prompt: "Skriv sammendraget her.", choices: null, min: null, max: t1.max_words },
      { kind: "write", id: id("W2"), title: "Oppgave 2 · argumenterende tekst", prompt: t2.instruction_nb, choices, min: t2.min_words, max: t2.max_words },
    ] },
    { code: "FORBEREDELSE", name: "Del 2 · Forberedelse", minutes: 30, notes: ["Read the three texts and prepare tasks 1 and 2. Your notes stay with you in the oral part."], parts: [texts] },
    { code: "MUNTLIG", name: "Del 2 · Muntlig", minutes: 20, notes: ["With an examiner the real oral part lasts 15–20 minutes and is recorded."], parts: [{ ...texts, plan: [] }, { kind: "speak", id: id("O"), tasks: oral }] },
  ];
  return {
    keys: new Map(), transcripts: { [id("L")]: talkText(s) }, models, examSlug: "norskprove-c1", official: [OFFICIAL.c1],
    page: { slug: `norskprove-c1-${n}`, group: "c1", title: `Norskprøven C1 · full mock ${n}`, label: null, real: null, trial: 0, sections, lead: "Both parts of HK-dir's C1 test: a long conversation to summarise, an argument to write, three texts and an oral part. The real test gives pass (C1) or fail only." },
  };
}
function c1Aid(s: RawC1, n: number): PackMock {
  const keys: PackMock["keys"] = new Map(), id = (x: string) => `${s.set_id}-${x}`;
  const t1 = s.part1_listening_writing.task1_listening_summary, p2 = s.part2_reading_oral;
  return {
    keys, transcripts: { [id("L")]: talkText(s) }, models: {}, examSlug: "norskprove-c1", official: [OFFICIAL.c1],
    page: {
      slug: `c1-study-aid-${n}`, group: "c1", title: `C1 listening and reading questions ${n}`, label: "Study aid: the real C1 test has no multiple-choice questions", real: null, trial: 0,
      lead: "Questions with reasons on the same conversation and texts as the full mock. Do the full mock first.",
      sections: [
        { code: "LYTTING", name: "Lytting", minutes: 25, notes: ["The clock is practice guidance."], parts: [{ kind: "listen", id: id("L"), title: t1.title_nb, instruction: "Les spørsmålene først. Du hører samtalen to ganger.", audio: talk(s), pause: 30 }, { kind: "quiz", id: id("QL"), title: "Spørsmål til samtalen", note: null, items: aidKeys(t1.practice_items, keys, "LISTENING") }] },
        { code: "LESING", name: "Lesing", minutes: 30, notes: ["The clock is practice guidance."], parts: [{ kind: "texts", id: id("T"), texts: textsOf(s), plan: [] }, { kind: "quiz", id: id("QR"), title: "Spørsmål til tekstene", note: null, items: aidKeys(p2.practice_items, keys, "READING") }] },
      ],
    },
  };
}

export const PACK_MOCKS: PackMock[] = [
  ...CIVICS.statsborgerproven.mocks.map((m, i) => civics("statsborgerproven", m, i + 1)),
  ...CIVICS.samfunnskunnskapsproven.mocks.map((m, i) => civics("samfunnskunnskapsproven", m, i + 1)),
  ...(Object.keys(LEVELS) as LevelKey[]).flatMap((k) => {
    const L = LEVELS[k], f = ORAL_FORMS[k];
    return [
      ...f.mocks.map((p, i) => oralForm(k, p, `muntlig-${L.slug}-${i + 1}`, `Muntlig ${L.name} · full mock ${i + 1}`, false)),
      ...f.sets.map((p, i) => oralForm(k, p, `muntlig-${L.slug}-set${f.sets.length > 1 ? `-${i + 1}` : ""}`, `Muntlig ${L.name} · practice set${f.sets.length > 1 ? ` ${i + 1}` : ""}`, true)),
    ];
  }),
  ...C1.map((s, i) => c1Mock(s, i + 1)),
  ...C1.map((s, i) => c1Aid(s, i + 1)),
];
export const packBySlug = (slug: string) => PACK_MOCKS.find((m) => m.page.slug === slug);
export const packGroup = (g: PackGroup) => PACK_MOCKS.filter((m) => m.page.group === g);
export const packForExam = (slug: string) => PACK_MOCKS.filter((m) => m.examSlug === slug);
/** What the page gets: nothing in it gives an answer away. */
export const toClientPack = (m: PackMock): PackMockClient => m.page;

/** A pack question or task is marked only by its own mock, never by the practice route. */
const IDS = new Set([...TASKS.keys(), ...PACK_MOCKS.flatMap((m) => [...m.keys.keys()])]);
export const isPackId = (id: string) => IDS.has(id);

/* ── marks and everything shown after Finish ──────────────────────────────────────────────────────────────────────── */
export function gradePack(m: PackMock, answers: Record<string, string>): PackReveal {
  const marks = [...m.keys].map(([id, k]): PackMark => ({ id, ok: answers[id] === k.answer, answer: k.answer, reason: k.reason, evidence: k.evidence, source: k.source }));
  const scored = [...m.keys].filter(([, k]) => k.counts);
  return {
    marks, transcripts: m.transcripts, models: m.models,
    score: scored.length ? { right: scored.filter(([id, k]) => answers[id] === k.answer).length, of: scored.length } : null,
  };
}

/* ── one database row per question or task ────────────────────────────────────────────────────────────────────────── */
export interface PackRow { id: string; track: NorwegianTrack; exam: NorwegianExam; skill: NorwegianSkill; taskType: "MCQ_SINGLE" | "WRITING_PROMPT" | "SPEAKING_PROMPT"; difficulty: "CORE"; title: string; prompt: string; payload: object; answer: object | null; maxPoints: number; active: true }
export function packRows(): PackRow[] {
  const rows = new Map<string, PackRow>();
  for (const m of PACK_MOCKS) for (const [id, k] of m.keys)
    rows.set(id, { id, ...k.place, taskType: "MCQ_SINGLE", difficulty: "CORE", title: id, prompt: k.stem, payload: { pack: "2026-12", question: k.stem, options: k.options.map((o) => o.text), topic: k.topic, explanation: k.reason, ...(k.evidence ? { evidence: k.evidence, studyAid: true } : { scored: k.counts }), ...(k.picture ? { pictures: k.options.map((o) => packPicture(`${id}-${o.id}`)) } : {}), ...(k.source ? { source: k.source } : {}) }, answer: { type: "MCQ_SINGLE", correctIndex: "ABC".indexOf(k.answer) }, maxPoints: 1, active: true });
  const models = Object.assign({}, ...PACK_MOCKS.map((m) => m.models)) as Record<string, PackModel>;
  for (const { id, seed } of TASKS.values())
    rows.set(id, { id, track: seed.track, exam: seed.exam, skill: seed.skill, taskType: seed.taskType as PackRow["taskType"], difficulty: "CORE", title: id, prompt: seed.prompt, payload: { pack: "2026-12", ...(seed.examName ? { paper: seed.examName } : {}), criteria: (seed.payload as { criteria: string[] }).criteria, model: models[id] }, answer: null, maxPoints: 0, active: true });
  return [...rows.values()];
}

/** Numbers the pages may state, counted from the mocks themselves. */
const count = (f: (m: PackMock) => boolean) => PACK_MOCKS.filter(f).length;
export const PACK_COUNTS = {
  statsborger: count((m) => m.page.group === "statsborger"),
  samfunn: count((m) => m.page.group === "samfunn"),
  oral: count((m) => m.page.group === "oral" && !m.page.label),
  c1: count((m) => m.page.group === "c1" && !m.page.label),
  sets: count((m) => Boolean(m.page.label)),
  questions: PACK_MOCKS.reduce((n, m) => n + m.keys.size, 0),
  tasks: TASKS.size,
};
export const PACK_FULL = PACK_COUNTS.statsborger + PACK_COUNTS.samfunn + PACK_COUNTS.oral + PACK_COUNTS.c1;
/** the one sentence the pages use for what these mocks are */
export const PACK_LINE = `${PACK_FULL} full timed mocks: ${PACK_COUNTS.statsborger} Statsborgerprøven, ${PACK_COUNTS.samfunn} Samfunnskunnskapsprøven, ${PACK_COUNTS.oral} oral papers (A1–A2, A2–B1, B1–B2) and ${PACK_COUNTS.c1} Norskprøven C1`;
