// AlmiNorwegian — the "Choose a Test" tree + exam metadata.
// Four goal-based tracks → exams → skills. Drives navigation, content filtering,
// and the honest readiness thresholds used by the scoring engine. All "pass"
// figures are framed as READINESS estimates, never the official UDI / Ministry
// result.

import type {
  NorwegianTrack,
  NorwegianExam,
  LanguageExam,
  KnowledgeExam,
  NorwegianSkill,
  LanguageSkill,
  CefrLevel,
} from "./types";
import { CITIZENSHIP_RULE, RESIDENCE_RULE } from "./exam-facts";

export interface ExamMeta {
  exam: NorwegianExam;
  track: NorwegianTrack;
  slug: string; // URL slug
  name: string; // display name (official Norwegian exam name)
  cefr: string; // CEFR level label, or "Knowledge test" for the MCQ tests
  // The level a learner's readiness is banded against, PER SKILL.
  //
  // Every other sibling carries one goal for the whole exam. Norway cannot: the
  // citizenship language requirement is B1 in ORAL only — reading, listening and
  // writing carry NO citizenship pass at all. A single exam-wide goal here would
  // invent a standard for three skills that do not have one, which is exactly the
  // failure the level work exists to stop. So the goal is a sparse map: a skill
  // absent from it has no pass mark, and its runner reports the level REACHED
  // instead of a readiness band (see achievedReadout in grading.ts).
  //
  // Note this is NOT derived from `cefr`: "B1–B2" is the name of the paper you sit
  // and the span it can report — it is not a standard to be collapsed into a goal.
  goalBySkill?: Partial<Record<LanguageSkill, CefrLevel>>;
  blurb: string; // one-line description
  skills: NorwegianSkill[];
  knowledge?: boolean; // true = society/citizenship MCQ test (single KNOWLEDGE module)
  lead?: boolean; // citizenship-relevant (Norskprøven B1–B2) — the lead hook
}

// HK-dir runs Norskprøven (A1–B2 and C1) and the two knowledge tests; Folkeuniversitetet runs Bergenstesten (RR-487);
// residency and citizenship applications are handled by UDI. We never present a
// practice score as an official result from either.
export const AUTHORITY = {
  ministry: "HK-dir (the Directorate for Higher Education and Skills)",
  agency: "UDI (Utlendingsdirektoratet)",
} as const;

// Citizenship / residency framing — hedged on purpose. The rules shift, so we
// point people to UDI rather than stating fixed residency years or implying a
// shortcut.
export const CITIZENSHIP_HEDGE =
  `${CITIZENSHIP_RULE} There are also residence and other conditions. Confirm your own case with UDI.`;
export const RESIDENCE_HEDGE =
  `${RESIDENCE_RULE} There are also residence, income and other conditions. Confirm your own case with UDI.`;

// Per-skill readiness thresholds (honest). The exams are pass/fail against
// official criteria; we show a per-skill readiness band as an estimate, clearly
// labelled — never an official UDI / Ministry result.
export const READY_PCT = 70; // CLEAR — comfortably meeting the level's demands
export const BORDERLINE_PCT = 55; // BORDERLINE — close, needs consolidation

export const LANGUAGE_SKILLS: LanguageSkill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];

export const SKILL_LABELS: Record<NorwegianSkill, { da: string; en: string }> = {
  READING: { da: "Leseforståelse", en: "Reading" },
  LISTENING: { da: "Lytteforståelse", en: "Listening" },
  WRITING: { da: "Skriftlig framstilling", en: "Writing" },
  SPEAKING: { da: "Muntlig", en: "Speaking" },
  KNOWLEDGE: { da: "Samfunnskunnskap", en: "Knowledge" },
};

// Track A — Norskprøven ladder, and Bergenstesten. Norskprøven B1–B2 is the lead paper: an oral B1 on it meets the
// citizenship language requirement (so does an oral B1 on the A2–B1 paper).
export const LANGUAGE_EXAMS: ExamMeta[] = [
  {
    exam: "NORSKPROVE_A1A2", track: "GETTING_STARTED", slug: "norskprove-a1a2", name: "Norskprøven A1–A2", cefr: "A1–A2",
    blurb: "The first step on the Norskprøven ladder — everyday Norwegian for work and family life.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"],
  },
  {
    exam: "NORSKPROVE_A2B1", track: "PERMANENT_RESIDENCE", slug: "norskprove-a2b1", name: "Norskprøven A2–B1", cefr: "A2–B1",
    blurb: "The A2–B1 paper: Reading, Listening, Writing and Speaking. Permanent residence asks for A2 or higher in the oral part only; citizenship asks for B1 in the oral part.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"],
  },
  {
    exam: "NORSKPROVE_B1B2", track: "CITIZENSHIP", slug: "norskprove-b1b2", name: "Norskprøven B1–B2", cefr: "B1–B2",
    // Citizenship asks for B1 in ORAL only (raised from A2 on 1 Oct 2022). The other
    // three skills are sat and reported, but carry no citizenship pass mark — so they
    // get no goal here rather than a borrowed one.
    goalBySkill: { SPEAKING: "B1" },
    blurb: "The B1–B2 paper: Reading, Listening, Writing and Speaking. Citizenship asks for B1 in the oral part only; confirm your own case with UDI.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], lead: true,
  },
  {
    exam: "BERGENSTEST", track: "UNIVERSITY", slug: "bergenstesten", name: "Bergenstesten", cefr: "Higher level",
    blurb: "Test i norsk – høyere nivå, run by Folkeuniversitetet: a higher-level test used for admission to Norwegian-taught programmes.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"],
  },
];

// Track B — Norwegian society / active-citizenship knowledge tests. Multiple-choice,
// not language proficiency. Citizenship asks for ONE of them: Statsborgerprøven, or Samfunnskunnskapsprøven taken in
// Norwegian. Permanent residence asks for Samfunnskunnskapsprøven.
export const KNOWLEDGE_EXAMS: ExamMeta[] = [
  {
    exam: "STATSBORGERPROVEN", track: "CITIZENSHIP", slug: "statsborgerproven", name: "Statsborgerprøven", cefr: "Knowledge test",
    blurb: "The Norwegian citizenship test: society, history and culture, in multiple-choice form. It is one of two ways to meet the knowledge requirement; the other is the social studies test taken in Norwegian.",
    skills: ["KNOWLEDGE"], knowledge: true,
  },
  {
    exam: "SAMFUNNSKUNNSKAP", track: "PERMANENT_RESIDENCE", slug: "samfunnskunnskapsproven", name: "Samfunnskunnskapsprøven", cefr: "Knowledge test",
    blurb: "The social studies test: everyday Norwegian society, in multiple-choice form. Permanent residence asks for it, and taken in Norwegian it also counts for citizenship.",
    skills: ["KNOWLEDGE"], knowledge: true,
  },
];

export const ALL_EXAMS: ExamMeta[] = [...LANGUAGE_EXAMS, ...KNOWLEDGE_EXAMS];

// The goal-based "Choose a Test" tree. Each track is a reason someone studies
// Norwegian; the exams under it are the papers people take for that goal.
export interface TrackMeta {
  track: NorwegianTrack;
  label: string; // short UI label
  goal: string; // what this path is for
  requires: string; // the exams commonly required, in plain words
  examSlugs: string[]; // ordered exam slugs for this track
  lead?: boolean;
}

export const TRACKS: TrackMeta[] = [
  {
    track: "CITIZENSHIP", label: "Norwegian citizenship", goal: "Working toward Norwegian citizenship",
    requires: "Oral Norwegian at B1 + Statsborgerprøven (or the social studies test in Norwegian)",
    examSlugs: ["norskprove-b1b2", "statsborgerproven"], lead: true,
  },
  {
    track: "PERMANENT_RESIDENCE", label: "Permanent residence", goal: "Working toward permanent residence",
    requires: "Oral Norwegian at A2 + Samfunnskunnskapsprøven",
    examSlugs: ["norskprove-a2b1", "samfunnskunnskapsproven"],
  },
  {
    track: "GETTING_STARTED", label: "Getting started", goal: "Starting out in Norwegian",
    requires: "Norskprøven A1–A2",
    examSlugs: ["norskprove-a1a2"],
  },
  {
    track: "UNIVERSITY", label: "University admission", goal: "Applying to a Norwegian-taught degree",
    requires: "Norskprøven B2, Norskprøven C1 or Bergenstesten, as your programme asks",
    examSlugs: ["bergenstesten"],
  },
];

export function examBySlug(slug: string): ExamMeta | undefined {
  return ALL_EXAMS.find((e) => e.slug === slug);
}

export function examsByTrack(track: NorwegianTrack): ExamMeta[] {
  return ALL_EXAMS.filter((e) => e.track === track);
}

export function trackMeta(track: NorwegianTrack): TrackMeta | undefined {
  return TRACKS.find((t) => t.track === track);
}

const LANGUAGE_EXAM_IDS: LanguageExam[] = ["NORSKPROVE_A1A2", "NORSKPROVE_A2B1", "NORSKPROVE_B1B2", "BERGENSTEST"];
const KNOWLEDGE_EXAM_IDS: KnowledgeExam[] = ["STATSBORGERPROVEN", "SAMFUNNSKUNNSKAP"];

export function isLanguageExam(exam: NorwegianExam): exam is LanguageExam {
  return (LANGUAGE_EXAM_IDS as string[]).includes(exam);
}

export function isKnowledgeExam(exam: NorwegianExam): exam is KnowledgeExam {
  return (KNOWLEDGE_EXAM_IDS as string[]).includes(exam);
}

/** The lead exam (Norskprøven B1–B2). */
export function leadExam(): ExamMeta {
  return LANGUAGE_EXAMS.find((e) => e.lead) ?? LANGUAGE_EXAMS[2];
}
