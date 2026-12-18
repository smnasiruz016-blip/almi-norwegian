// RR-456 · a word must contain a letter or a digit (the Goethe #38 rule). Before, the mock counter split on spaces and
// counted every piece, so a lone dash was a word: "Jeg bor i Oslo — det er fint." showed 8 words for 7.
// Gate: scripts/gates/rr456-word-rule.mts.
//
// RR-458b D1 · writing length follows the official unit. HK-dir states every Norskprøven writing length in WORDS
// ("around 50 - 80 words", "around 80 words or more", "write around 250 - 350 words"), so the practice composer counts
// words and shows its target in words. The bank's field is still called `charBand` (renaming it would change every
// writing item's stable id), but its numbers are WORDS: 40–120 at A1–A2, 80–180 at A2–B1, 120–250 at B1–B2 and 200–450
// at Bergenstesten — as characters, a B1–B2 opinion text would be about 30 words. Gate: scripts/gates/rr458-mocks.mts.
//
// RR-458b D2 · the AI feedback floor counts real words only (as almi-danish #22): a row of dashes never reaches the AI.
// Checked on the server (/api/no/grade) and on screen (ProductiveComposer, MockFormRunner).

const IS_WORD = /[\p{L}\p{N}]/u;
const realWords = (text: string) => text.split(/\s+/).filter((t) => IS_WORD.test(t));

/** Words as a learner counts them: whitespace-separated pieces that contain a letter or a digit. */
export function countWords(text: string): number {
  return realWords(text).length;
}

/** The AI feedback floor: at least this many characters of real words (dashes, dots and extra spaces do not count). */
export const MIN_GRADE_CHARS = 20;

/** Characters of the answer's real words, joined by one space: what the AI floor measures. */
export function gradableLength(text: string): number {
  return realWords(text).join(" ").length;
}

/** The unit every writing target on this site is in (D1). */
export const BAND_UNIT = "words";

/** D1 · the official writing-length rule per exam, read 18 Dec 2026. `unit: null` = the official source states no length. */
export const OFFICIAL_WRITING_UNIT: Record<string, { unit: "words" | "characters" | null; source: string; read: string; rule: string }> = {
  NORSKPROVE_A1A2: {
    unit: "words",
    source: "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-writing-test",
    read: "2026-12-18",
    rule: "3 tasks, 90 min: a message (no length), around 50–80 words, around 80 words or more",
  },
  NORSKPROVE_A2B1: {
    unit: "words",
    source: "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-writing-test",
    read: "2026-12-18",
    rule: "3 tasks, 90 min: around 80–100, around 80–200, around 80 words or more",
  },
  NORSKPROVE_B1B2: {
    unit: "words",
    source: "https://prove.hkdir.no/en/norwegian-language-test-a1-b2/read-about-the-test-norwegian-A1-B2/about-the-writing-test",
    read: "2026-12-18",
    rule: "2 tasks, 120 min: around 80 words or more, around 250–350 words",
  },
  BERGENSTEST: {
    unit: null,
    source: "https://www.folkeuniversitetet.no/en/bergenstesten",
    read: "2026-12-18",
    rule: "written production is part 2 (2.5 hours with grammar); the official pages state no length, so the bank's word target is kept",
  },
};
