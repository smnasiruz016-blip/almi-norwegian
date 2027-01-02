import type { Metadata } from "next";
import Link from "next/link";
import {
  LANGUAGE_EXAMS,
  KNOWLEDGE_EXAMS,
  CITIZENSHIP_HEDGE,
  RESIDENCE_HEDGE,
  type ExamMeta,
} from "@/lib/no/registry";
import { WHO_RUNS } from "@/lib/no/exam-facts";
import { CourseLink } from "@/components/CourseLink";

export const metadata: Metadata = {
  title: {
    absolute:
      "Norwegian exams — Norskprøven A1–C1, Bergenstesten & knowledge tests | AlmiNorwegian",
  },
  description:
    "The Norwegian exams for citizenship, permanent residence, getting started and university — Norskprøven A1–A2, A2–B1, B1–B2 and C1, Bergenstesten, plus the Statsborgerprøven and Samfunnskunnskapsprøven knowledge tests. Honest per-skill readiness practice.",
  alternates: { canonical: "/exams" },
};

function ExamList({ exams }: { exams: ExamMeta[] }) {
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {exams.map((e) => (
        <li key={e.slug}>
          <Link
            href={`/exams/${e.slug}`}
            className="flex h-full flex-col rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 hover:border-almi-coral"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 min-w-[2.5rem] items-center justify-center rounded-md bg-almi-bg-peach px-1.5 text-xs font-bold text-almi-ink">{e.cefr}</span>
              <span className="text-lg font-semibold text-almi-ink">{e.name}</span>
              {e.lead && <span className="rounded-full bg-almi-coral/15 px-2 py-0.5 text-xs font-semibold text-almi-coral-deep">Citizenship</span>}
            </div>
            <span className="mt-2 text-sm text-almi-text-muted">{e.blurb}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function NorwegianExamsHub() {
  return (
    <main className="bg-almi-bg text-almi-text">
      <div className="mx-auto max-w-4xl px-6 py-12">
        <h1 className="text-3xl font-semibold text-almi-ink sm:text-4xl">
          Norwegian exams — citizenship, residence, study &amp; getting started
        </h1>
        <p className="mt-3 max-w-2xl text-base text-almi-text">
          {WHO_RUNS} Pick a test for an honest readiness estimate, never a fabricated official result.
        </p>
        <div className="mt-5">
          <CourseLink />
        </div>

        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-semibold text-almi-coral-text">
          <Link href="/requirements/norway/which-test" className="underline">Which test do I need?</Link>
          <Link href="/exams/facts" className="underline">Formats, fees and 2027 dates</Link>
          <Link href="/mock" className="underline">All mock tests</Link>
        </p>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">Language tests</h2>
          <p className="mt-1 text-sm text-almi-text-muted">
            {CITIZENSHIP_HEDGE}
          </p>
          <p className="mt-2 text-sm text-almi-text-muted">{RESIDENCE_HEDGE}</p>
          <ExamList exams={LANGUAGE_EXAMS} />
          <Link href="/exams/norskprove-c1" className="mt-4 flex flex-col rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 hover:border-almi-coral">
            <span className="flex items-center gap-2"><span className="inline-flex h-6 min-w-[2.5rem] items-center justify-center rounded-md bg-almi-bg-peach px-1.5 text-xs font-bold text-almi-ink">C1</span><span className="text-lg font-semibold text-almi-ink">Norskprøven C1</span></span>
            <span className="mt-2 text-sm text-almi-text-muted">HK-dir&apos;s own test at the higher academic level: a summary, an argument, three texts and an oral part. Passed (C1) or failed.</span>
          </Link>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">Knowledge tests</h2>
          <p className="mt-1 text-sm text-almi-text-muted">
            Multiple-choice tests about Norwegian society, history and culture — not language
            proficiency. Citizenship asks for one of the two: the Statsborgerprøven, or the
            Samfunnskunnskapsprøven taken in Norwegian. Permanent residence asks for the
            Samfunnskunnskapsprøven. Our questions are original practice, not the official question bank.
          </p>
          <ExamList exams={KNOWLEDGE_EXAMS} />
        </section>
      </div>
    </main>
  );
}
