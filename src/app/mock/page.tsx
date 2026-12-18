// RR-443 · the list of AlmiNorwegian mocks. RR-458: one for every exam the site offers. Public page (no sign-in needed to
// read it). The mocks themselves are part of the paid plan. Every count on this page is computed from the mock items, and a
// mock that is smaller than the real test says so ("short mock").
import Link from "next/link";
import type { Metadata } from "next";
import { MOCK_FORMS, mockListLine, sectionCounts, shortMockNotes } from "@/lib/no/mocks";

export const metadata: Metadata = {
  title: "Timed mocks for every Norwegian exam: Norskprøven, Bergenstesten, Statsborgerprøven, Samfunnskunnskapsprøven",
  description: `Timed practice mocks with a countdown: ${mockListLine()}. Raw results with explanations and marking points. Original AlmiNorwegian material, not an official exam.`,
};

export default function MockListPage() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">Mock tests</p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">A timed mock for every exam</h1>
        <p className="mt-3 text-sm text-almi-text">
          Timed mocks with a visible countdown; when it reaches zero the section ends and your answers in it count. If you
          leave the page the clock keeps running, and if a section runs out while you are away you choose whether to submit
          what you had or start that section again. Listening fragments play once. Speaking answers are typed and graded as
          text. At the end you see your raw result, every question with the right answer, the transcripts, and a model answer
          or marking points for each writing and speaking task. All material is original AlmiNorwegian content; the mocks for
          Norskprøven A1–A2 and A2–B1, Bergenstesten and Samfunnskunnskapsprøven are built from the practice bank, so you may
          have seen their tasks in practice. The mocks are part of the $12/month plan; they are practice, not an official
          result.
        </p>
        <div className="mt-8 space-y-4">
          {MOCK_FORMS.map((f) => {
            const short = shortMockNotes(f);
            return (
              <Link key={f.slug} href={`/mock/${f.slug}`} className="block rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 shadow-sm transition hover:border-almi-coral">
                <p className="font-semibold text-almi-ink">
                  {f.name}
                  {short.length ? <span className="ml-2 rounded-full bg-almi-accent/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">Short mock</span> : null}
                </p>
                <p className="mt-1 text-sm text-almi-text">
                  {f.clock === "task"
                    ? `${sectionCounts(f, f.sections[0]).tasks} speaking tasks · a countdown per task (30–90 seconds)`
                    : f.sections
                        .map((s) => {
                          const c = sectionCounts(f, s);
                          return `${s.labelNo} ${c.objective ? `${c.questions} questions` : `${c.tasks} ${c.tasks === 1 ? "task" : "tasks"}`}, ${s.minutes} min`;
                        })
                        .join(" · ")}
                </p>
                {short.length ? <p className="mt-1 text-xs text-almi-text-muted">Short mock: {short.join("; ")}.</p> : null}
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
