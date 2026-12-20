// RR-487 · formats, fees and 2027 dates, each with the official page it comes from (lib/no/exam-facts.ts).
import type { Metadata } from "next";
import Link from "next/link";
import { CHECKED_ON, DATES, FEES, FORMATS, WHO_RUNS, type Fact } from "@/lib/no/exam-facts";

export const revalidate = false;
export const metadata: Metadata = {
  title: { absolute: "Norwegian tests: formats, fees and 2027 dates | AlmiNorwegian" },
  description: "Norskprøven A1–C1, Bergenstesten, Statsborgerprøven and the social studies test: how long they take, how many questions count, what they cost and when they are in 2027, with official sources.",
  alternates: { canonical: "/exams/facts" },
};

function Facts({ title, note, rows }: { title: string; note?: string; rows: Fact[] }) {
  return (
    <section className="mt-9">
      <h2 className="text-xl font-semibold text-almi-ink">{title}</h2>
      {note ? <p className="mt-1 text-sm text-almi-text-muted">{note}</p> : null}
      <dl className="mt-3 divide-y divide-almi-bg-peach rounded-2xl border border-almi-bg-peach bg-almi-paper">
        {rows.map((r) => (
          <div key={r.test} className="p-4">
            <dt className="font-semibold text-almi-ink">{r.test}</dt>
            <dd className="mt-0.5 text-sm">{r.what}. <a href={r.src} target="_blank" rel="noopener noreferrer" className="text-almi-coral-text underline">{new URL(r.src).hostname.replace("www.", "")}</a></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function FactsPage() {
  return (
    <main className="bg-almi-bg text-almi-text">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-3xl font-semibold text-almi-ink sm:text-4xl">Norwegian tests: formats, fees and dates</h1>
        <p className="mt-3 text-base">{WHO_RUNS}</p>
        <p className="mt-2 text-sm text-almi-text-muted">Checked on the official pages on {CHECKED_ON}. Confirm with your test centre before you pay.</p>
        <Facts title="Formats" rows={FORMATS} />
        <Facts title="Dates" note="Registration days and test days can differ between municipalities." rows={DATES} />
        <Facts title="Fees" note="Each municipality sets its own fee. These are two examples; some people with a right to tuition take the first test free." rows={FEES} />
        <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 font-semibold text-almi-coral-text">
          <Link href="/requirements/norway/which-test" className="underline">Which test do I need?</Link>
          <Link href="/mock" className="underline">All mock tests</Link>
        </p>
      </div>
    </main>
  );
}
