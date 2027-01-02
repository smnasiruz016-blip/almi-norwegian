// RR-443 · the list of AlmiNorwegian mocks. RR-458: one for every exam the site offers. Public page (no sign-in needed to
// read it). The mocks themselves are part of the paid plan. Every count on this page is computed from the mock items, and a
// mock that is smaller than the real test says so ("short mock").
import Link from "next/link";
import type { Metadata } from "next";
import { PackMockList } from "@/components/no/PackMockList";
import { PACK_LINE, packGroup } from "@/lib/no/pack-2026";
import { MOCK_FORMS, mockListLine, sectionCounts, shortMockNotes } from "@/lib/no/mocks";
import { CourseLink } from "@/components/CourseLink";

export const metadata: Metadata = {
  alternates: { canonical: "/mock" },
  title: "Timed mocks for every Norwegian exam: Norskprøven, Bergenstesten, Statsborgerprøven, Samfunnskunnskapsprøven",
  description: `${PACK_LINE}. Also timed practice: ${mockListLine()}. Raw results with explanations and marking points. Original AlmiNorwegian material, not an official exam.`,
};

export default function MockListPage() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">Mock tests</p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">A timed mock for every exam</h1>
        <p className="mt-3 text-sm text-almi-text">
          {PACK_LINE}. Each part has a visible countdown that keeps running if you reload or leave; if a part runs out while
          you are away, you choose whether to submit what you had or start it again. At the end you see the right answers with
          reasons, the transcripts and the model answers. All material is original AlmiNorwegian content in Bokmål: practice,
          not an official result. The mocks are part of the $15/month plan.
        </p>
        <div className="mt-5">
          <CourseLink />
        </div>
        {([
          ["knowledge", "Statsborgerprøven and Samfunnskunnskapsprøven", "The real number of questions, the real time, and every question read aloud if you want. Citizenship asks for one of the two, the second one taken in Norwegian.", [...packGroup("statsborger"), ...packGroup("samfunn")]],
          ["oral", "Oral papers", "The parts of HK-dir's oral papers with a recorded partner, preparation and answer clocks, your own recording and model answers. This is the part that counts for citizenship (B1) and permanent residence (A2).", packGroup("oral").filter((m) => !m.page.label)],
          ["c1", "Norskprøven C1", "Both official parts with a long conversation, an argument, three texts and the oral part.", packGroup("c1").filter((m) => !m.page.label)],
          ["extra", "Extra practice sets", "More speaking tasks, speaking practice towards C1, and C1 listening and reading questions. These are not exam papers.", [...packGroup("oral"), ...packGroup("c1")].filter((m) => m.page.label)],
        ] as const).map(([id, title, text, mocks]) => (
          <section key={id} id={id} className="mt-10 scroll-mt-32">
            <h2 className="text-xl font-semibold text-almi-ink">{title}</h2>
            <p className="mt-1 text-sm text-almi-text">{text}</p>
            <PackMockList mocks={[...mocks]} />
          </section>
        ))}
        <h2 className="mt-10 text-xl font-semibold text-almi-ink">More timed practice</h2>
        <p className="mt-1 text-sm text-almi-text">
          Listening fragments play once here, and speaking answers are typed and graded as text. The mocks for Norskprøven
          A1–A2 and A2–B1, Bergenstesten and Samfunnskunnskapsprøven are built from the practice bank, so you may have seen
          their tasks in practice.
        </p>
        <div className="mt-4 space-y-4">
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
