// RR-443 · the list of AlmiNorwegian mocks: Statsborgerprøven-style A and B, the Norskprøven B1–B2-style written mock
// and the Muntlig B1 practice mock. Public page (no sign-in needed to read it). The mocks themselves are part of the
// paid plan.
import Link from "next/link";
import type { Metadata } from "next";
import { MOCK_FORMS, mockItemsOf } from "@/lib/no/mocks";

export const metadata: Metadata = {
  title: "Statsborgerprøven-style and Norskprøven B1–B2-style timed mocks",
  description:
    "Timed practice mocks: two Statsborgerprøven-style forms (32 questions, 60 minutes), a Norskprøven B1–B2-style written mock (Reading, Listening, Writing) and a Muntlig B1 speaking mock. Raw results with explanations and model answers. Original AlmiNorwegian material, not an official exam.",
};

export default function MockListPage() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">Mock tests</p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">Statsborgerprøven-style and Norskprøven-style mocks</h1>
        <p className="mt-3 text-sm text-almi-text">
          Timed mocks with a visible countdown; when it reaches zero your answers are submitted. Listening fragments play once.
          Speaking answers are typed and graded as text. At the end you see your raw result, every question with the right
          answer and an explanation, the transcripts, and a model answer with marking points for each writing and speaking
          task. All material is original AlmiNorwegian content. The mocks are part of the $12/month plan; they are practice,
          not an official result.
        </p>
        <div className="mt-8 space-y-4">
          {MOCK_FORMS.map((f) => {
            const its = mockItemsOf(f);
            const q = its.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0);
            const t = its.filter((i) => !i.payload.questions).length;
            return (
              <Link key={f.slug} href={`/mock/${f.slug}`} className="block rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 shadow-sm transition hover:border-almi-coral">
                <p className="font-semibold text-almi-ink">{f.name}</p>
                <p className="mt-1 text-sm text-almi-text">
                  {q ? `${q} questions` : ""}
                  {q && t ? " + " : ""}
                  {t ? `${t} ${f.exam === "MUNTLIG_B1" ? "speaking" : "writing"} tasks` : ""} ·{" "}
                  {f.clock === "task" ? "a countdown per task (30–90 seconds)" : f.sections.map((s) => `${s.labelNo} ${s.minutes} min`).join(" · ")}
                </p>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
