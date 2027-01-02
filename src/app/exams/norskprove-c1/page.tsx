// RR-487 · Norskprøven C1 (HK-dir). Not in the registry: the practice bank has no C1 exam value, only the full mocks.
import type { Metadata } from "next";
import Link from "next/link";
import { PackMockList } from "@/components/no/PackMockList";
import { CHECKED_ON, DATES, FEES, SRC } from "@/lib/no/exam-facts";
import { packForExam } from "@/lib/no/pack-2026";

export const revalidate = false;
export const metadata: Metadata = {
  title: { absolute: "Norskprøven C1: format, dates and full practice mocks | AlmiNorwegian" },
  description: "How HK-dir's Norskprøven C1 works: a summary of a long conversation, an argument, three texts and an oral part. Full timed practice mocks with model answers.",
  alternates: { canonical: "/exams/norskprove-c1" },
};
const LINK = "text-almi-coral-text underline";
const EXT = { target: "_blank", rel: "noopener noreferrer" } as const;

export default function NorskproveC1Page() {
  const facts = [...DATES, ...FEES].filter((f) => f.test.startsWith("Norskprøven C1"));
  return (
    <main className="bg-almi-bg text-almi-text">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <p className="text-xs"><Link href="/exams" className={LINK}>Norwegian exams</Link></p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink sm:text-4xl">Norskprøven C1</h1>
        <p className="mt-3 text-base">HK-dir&apos;s test of Norwegian at the higher academic level. You either pass at C1 or you do not; no lower level is given. It is not Bergenstesten, which Folkeuniversitetet runs.</p>

        <h2 className="mt-8 text-xl font-semibold text-almi-ink">What you do</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li><b className="text-almi-ink">Listening and writing, 2 h 30 min, on a computer.</b> You hear a long conversation twice and summarise it in at most 350 words. Then you choose one of two topics and argue your view in 300–400 words.</li>
          <li><b className="text-almi-ink">Reading and speaking.</b> You get three texts and 30 minutes to prepare. Then 15–20 minutes with the examiner: summarise text 1, compare the views in texts 2 and 3, and argue for or against a claim.</li>
        </ul>
        <ul className="mt-4 space-y-1 text-sm">
          {facts.map((f) => <li key={f.test}><b className="text-almi-ink">{f.test}:</b> {f.what}. <a href={f.src} className={LINK} {...EXT}>Source</a></li>)}
        </ul>
        <p className="mt-2 text-sm text-almi-text-muted">From HK-dir&apos;s <a href={SRC.c1} className={LINK} {...EXT}>own page</a>, checked {CHECKED_ON}. Municipalities can differ on dates and fees.</p>

        <h2 className="mt-8 text-xl font-semibold text-almi-ink">Practise here</h2>
        <p className="mt-1 text-sm">The full mocks follow the official parts and times, with recorded voices, model answers and AI feedback per task. The multiple-choice sets are study aids: the real test has no multiple choice.</p>
        <PackMockList mocks={packForExam("norskprove-c1")} />
      </div>
    </main>
  );
}
