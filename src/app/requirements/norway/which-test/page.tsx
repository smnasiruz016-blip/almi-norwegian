// RR-487 · which Norwegian test for citizenship, permanent residence or study, and the rule change that is only proposed.
import type { Metadata } from "next";
import Link from "next/link";
import { WhichTest } from "@/components/no/WhichTest";
import { CITIZENSHIP_RULE, PROPOSAL, RESIDENCE_RULE, SRC } from "@/lib/no/exam-facts";

export const revalidate = false;
export const metadata: Metadata = {
  title: { absolute: "Which Norwegian test do I need? Citizenship, residence, study | AlmiNorwegian" },
  description: "Citizenship asks for oral B1 and a knowledge test. Permanent residence asks for oral A2 and the social studies test. Check what you still need, with UDI's own pages as the source.",
  alternates: { canonical: "/requirements/norway/which-test" },
};

export default function WhichTestPage() {
  const block = (h: string, t: string, src: string, name: string) => (
    <section className="mt-8">
      <h2 className="text-xl font-semibold text-almi-ink">{h}</h2>
      <p className="mt-2 text-base">{t} <a href={src} target="_blank" rel="noopener noreferrer" className="text-almi-coral-text underline">{name}</a></p>
    </section>
  );
  return (
    <main className="bg-almi-bg text-almi-text">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-3xl font-semibold text-almi-ink sm:text-4xl">Which Norwegian test do I need?</h1>
        <p className="mb-6 mt-3 text-base">Answer up to three questions. You see only what is still missing.</p>
        <WhichTest />
        {block("Citizenship", CITIZENSHIP_RULE, SRC.citizenship, "UDI")}
        {block("Permanent residence", RESIDENCE_RULE, SRC.residence, "UDI")}
        {block("What may change in citizenship", PROPOSAL, SRC.proposal, "The government's page")}
        <p className="mt-8 flex flex-wrap gap-x-6 gap-y-2 font-semibold text-almi-coral-text">
          <Link href="/exams/facts" className="underline">Formats, fees and 2027 dates</Link>
          <Link href="/mock" className="underline">All mock tests</Link>
        </p>
      </div>
    </main>
  );
}
