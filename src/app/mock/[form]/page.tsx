// RR-443 · one mock. Signed out: what the mock is, and sign in. Signed in without the paid plan: the unlock card (mocks
// are never part of the free 48 hours, as before RR-443). Paid: the runner, which receives the items WITHOUT keys,
// explanations, transcripts or model answers (toClientItem).
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPaidAccess } from "@/lib/billing/plans";
import { LISTEN_READ_SECONDS, MOCK_FORMS, mockFormBySlug, mockItemsOf, realTestLine, sectionCounts, shortMockNotes, toClientItem } from "@/lib/no/mocks";
import { MockFormRunner } from "@/components/no/MockFormRunner";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return MOCK_FORMS.map((f) => ({ form: f.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ form: string }> }): Promise<Metadata> {
  const f = mockFormBySlug((await params).form);
  return f ? { title: `${f.name} · ${f.kind}`, description: `${f.name} · ${f.kind}: a timed practice test with original AlmiNorwegian tasks. Practice only, never a result of the real exam.`, alternates: { canonical: `/mock/${f.slug}` } } : {};
}

export default async function MockFormPage({ params }: { params: Promise<{ form: string }> }) {
  const form = mockFormBySlug((await params).form);
  if (!form) notFound();
  const user = await getCurrentUser();
  const items = mockItemsOf(form);
  const total = form.sections.reduce((n, s) => n + s.minutes, 0);
  const short = shortMockNotes(form);
  const fromBank = form.source === "bank";
  const hasModel = items.some((i) => i.payload.modelAnswer?.text);

  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          <Link href="/mock" className="hover:underline">Mock tests</Link> · {form.name}
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">{form.name}</h1>
        <p className="mt-3 text-sm text-almi-text">
          {form.clock === "task"
            ? `${items.length} speaking tasks, each with its own countdown (about ${total} minutes in all).`
            : `${form.sections.length > 1 ? `${form.sections.length} timed parts` : "One timed part"}, ${total} minutes in all.`}{" "}
          A visible countdown; at zero the section ends and your answers in it count.{" "}
          {form.exam === "MUNTLIG_B1"
            ? "At the end: AI feedback on each answer, with the model answer and marking points."
            : `Raw results at the end${items.some((i) => i.payload.questions?.some((q) => q.explanation)) ? ", with explanations" : ", with the right answers"}${items.some((i) => !i.payload.questions) ? (hasModel ? ", model answers and marking points" : ", marking points and AI feedback") : ""}.`}{" "}
          {realTestLine(form) ?? "A practice mock, not an official result and not a pass or fail."}
        </p>
        <ul className="mt-3 space-y-0.5 text-sm text-almi-text">
          {form.sections.map((s) => {
            const c = sectionCounts(form, s);
            return (
              <li key={s.skill}>
                {s.labelNo} · {s.label}: {c.objective ? `${c.tasks} tasks, ${c.questions} questions` : `${c.tasks} ${c.tasks === 1 ? "task" : "tasks"}`}
                {form.clock === "task" ? "" : `, ${s.minutes} minutes`}
                {s.officialTime ? ` (the real section: ${s.officialTasks ? `about ${s.officialTasks} ${s.skill === "KNOWLEDGE" ? "scored questions" : "tasks"}, ` : ""}${s.officialTime})` : ""}
              </li>
            );
          })}
        </ul>
        {short.length ? (
          <p className="mt-3 rounded-xl bg-almi-accent/15 px-4 py-3 text-sm text-almi-ink">
            <span className="font-semibold">Short mock.</span> {short.join("; ")}.
          </p>
        ) : null}
        {form.notIncluded?.length ? (
          <p className="mt-3 text-xs text-almi-text-muted">Not part of this mock: {form.notIncluded.join("; ")}.</p>
        ) : null}
        {fromBank ? (
          <p className="mt-3 text-xs text-almi-text-muted">
            Built from the AlmiNorwegian practice bank, so you may have seen some of these tasks in practice.
          </p>
        ) : null}
        {form.official?.length ? (
          <p className="mt-3 text-xs text-almi-text-muted">
            Structure and timing from the official pages (read {form.official[0].read}):{" "}
            {form.official.map((o, i) => (
              <span key={o.url}>
                {i ? " · " : ""}
                <a href={o.url} className="underline" rel="noopener noreferrer" target="_blank">{new URL(o.url).hostname}</a>
              </span>
            ))}
          </p>
        ) : null}
        {form.sections.some((s) => s.skill === "LISTENING") ? (
          <p className="mt-3 text-xs text-almi-text-muted">Listening is audio only and each fragment plays once.</p>
        ) : null}
        {form.sections.some((s) => s.skill === "SPEAKING") ? (
          <p className="mt-3 text-xs text-almi-text-muted">
            Speaking answers are typed: you write what you would say, and the AI grades it as text (not your pronunciation).
          </p>
        ) : null}

        <div className="mt-8">
          {!user ? (
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
              <p className="font-semibold text-almi-ink">Sign in to sit the mock</p>
              <p className="mt-1 text-sm text-almi-text">The mock tests are part of AlmiNorwegian at $15/month. Cancel anytime.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/login" className="rounded-full bg-almi-coral px-5 py-2 font-semibold text-almi-ink">Log in</Link>
                <Link href="/pricing" className="rounded-full border border-almi-bg-peach px-5 py-2 font-semibold text-almi-ink">See pricing</Link>
              </div>
            </div>
          ) : !hasPaidAccess(user) ? (
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
              <p className="font-semibold text-almi-ink">The mock tests are part of the $15/month plan</p>
              <p className="mt-1 text-sm text-almi-text">They are not part of the free 48 hours. Unlock them, with every practice skill, for $15/month.</p>
              <Link href="/pricing" className="mt-4 inline-block rounded-full bg-almi-coral px-5 py-2 font-semibold text-almi-ink">Unlock for $15/month</Link>
            </div>
          ) : (
            <MockFormRunner form={form} items={items.map(toClientItem)} readSeconds={LISTEN_READ_SECONDS} />
          )}
        </div>
      </main>
    </div>
  );
}
