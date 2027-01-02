// RR-487 · what the official pages say about the Norwegian tests: who runs each one, what UDI asks for, and the published
// fees and dates. Every public page takes its sentences from here. Read on the official pages on CHECKED_ON. The frozen source of
// truth is _handoffs/factory/AlmiNorwegian/NORWEGIAN_official_specs_2026-12.md.
export const CHECKED_ON = "18 December 2026";

export const SRC = {
  norskprove: "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2",
  norskproveDates: "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/when-is-the-test-norwegian-language-A1-B2",
  c1: "https://prove.hkdir.no/en/norwegian-language-c1-higher-academic-level/read-about-the-test-norwegian-language-c1",
  c1Dates: "https://prove.hkdir.no/en/norwegian-language-c1-higher-academic-level/when-is-the-test-c1",
  statsborger: "https://prove.hkdir.no/en/norwegian-citizenship-test/read-about-the-test-citizenship-test",
  samfunn: "https://prove.hkdir.no/en/social-studies-test/read-about-the-test-social-studies",
  bergenstesten: "https://fu.no/en/tester/bergenstesten",
  citizenship: "https://www.udi.no/ord-og-begreper/krav-om-prover-for-a-fa-norsk-statsborgerskap/",
  residence: "https://udi.no/en/important-messages/changes-to-the-requirements-for-a-permanent-residence-permit/",
  admission: "https://www.ntnu.no/studier/opptak/sprakkrav",
  proposal: "https://www.regjeringen.no/id3166963/",
  bergenFees: "https://www.bergen.kommune.no/omkommunen/avdelinger/bergen-laringssenter-for-norsk-og-samfunnskunnskap/prover/norskprover-a1-a2-a2-b1-b1-b2",
  baerumFees: "https://www.baerum.kommune.no/globalassets/om-barum-kommune/organisasjon/voksenopplaringssenteret/prislister/prisliste-host-2026.pdf",
} as const;

export const WHO_RUNS =
  "Norskprøven (A1–B2 and C1), the citizenship test (statsborgerprøven) and the social studies test are run by HK-dir, the Norwegian Directorate for Higher Education and Skills. Bergenstesten (Test i norsk – høyere nivå) is a separate test run by Folkeuniversitetet.";
export const CITIZENSHIP_RULE =
  "To become a Norwegian citizen (ages 18–67), you normally need B1 or higher in an approved oral Norwegian test. You also need to pass either the citizenship test (statsborgerprøven) or the social studies test taken in Norwegian. There is no written Norwegian requirement.";
export const CITIZENSHIP_A2 =
  "A2 oral is enough in some cases. Examples are stateless applicants, applicants over 55 who came as refugees or resettled refugees, and applicants over 55 who receive uføretrygd.";
export const RESIDENCE_RULE =
  "For permanent residence (ages 18–67, police appointment on or after 1 September 2025), you need A2 or higher in an oral Norwegian test. You also need to pass the social studies test, which you can take in a language you understand.";
/** Admission to Norwegian-taught study. NTNU's own page (SRC.admission), read on ADMISSION_READ_ON. */
export const ADMISSION_READ_ON = "25 December 2026";
export const ADMISSION_RULE =
  "NTNU, for example, asks for at least B2 in all four parts of Norskprøven, or a pass in both parts of Bergenstesten.";
export const PROPOSAL =
  "Proposal, not yet decided: on 21 June 2026 the government proposed stricter citizenship rules, including 8 consecutive years of residence (today: 8 of the last 11), 6 years for spouses of Norwegian citizens, and 7 years and oral B1 for stateless applicants. When we read the government's page on 18 December 2026, Parliament had not decided.";

export interface Fact { test: string; what: string; src: string }
export const FEES: Fact[] = [
  { test: "Norskprøven A1–B2, Bergen (read on 2 January 2027)", what: "oral 1,066 NOK · full written 1,066 NOK · one written part 533 NOK", src: SRC.bergenFees },
  { test: "Norskprøven A1–B2, Bærum (autumn 2026)", what: "written 1,450 NOK · oral 1,450 NOK", src: SRC.baerumFees },
  { test: "Norskprøven C1, Bærum (autumn 2026)", what: "1,600 NOK per part, 3,200 NOK for both", src: SRC.baerumFees },
  { test: "Statsborgerprøven or social studies test, Bærum (autumn 2026)", what: "1,300 NOK", src: SRC.baerumFees },
  { test: "Bergenstesten (the page does not say for which year)", what: "written 2,500 NOK · oral 1,500 NOK", src: SRC.bergenstesten },
];
export const DATES: Fact[] = [
  { test: "Norskprøven A1–B2, spring 2027", what: "registration 25–29 January · test 8–12 March · results 6 April", src: SRC.norskproveDates },
  { test: "Norskprøven A1–B2, summer 2027", what: "registration 12–16 April · test 18–28 May", src: SRC.norskproveDates },
  { test: "Norskprøven C1, summer 2027", what: "registration 12–16 April · test 31 May–1 June · results 23 June", src: SRC.c1Dates },
  { test: "Bergenstesten 2027, written part in Bergen", what: "22 January and 16 April", src: SRC.bergenstesten },
];
export const FORMATS: Fact[] = [
  { test: "Norskprøven A1–B2, reading", what: "75 minutes on a computer; the test adapts to your level", src: SRC.norskprove },
  { test: "Norskprøven A1–B2, listening", what: "30–60 minutes; sounds play twice at A1–B1 and once at B2", src: SRC.norskprove },
  { test: "Norskprøven A1–B2, writing", what: "A1–A2 and A2–B1: 3 tasks in 90 minutes · B1–B2: 2 tasks in 2 hours", src: SRC.norskprove },
  { test: "Norskprøven A1–B2, oral", what: "about 20–25 minutes, usually in pairs", src: SRC.norskprove },
  { test: "Norskprøven C1", what: "listening and writing 2 h 30 min · 30 minutes to prepare and 15–20 minutes of speaking · result: passed (C1) or failed", src: SRC.c1 },
  { test: "Statsborgerprøven", what: "36 questions in 60 minutes; 32 count and you need 24 right", src: SRC.statsborger },
  { test: "Social studies test (samfunnskunnskapsprøven)", what: "38 questions in 60 minutes; 34 count and you need 26 right", src: SRC.samfunn },
  { test: "Bergenstesten", what: "written: two parts of 2.5 hours · oral part · result: not passed, passed or passed with merit", src: SRC.bergenstesten },
];
