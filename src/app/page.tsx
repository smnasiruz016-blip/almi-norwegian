import type { Metadata } from "next";
import Link from "next/link";
import { TRACKS, examsByTrack } from "@/lib/no/registry";
import { CITIZENSHIP_A2, CITIZENSHIP_RULE, RESIDENCE_RULE, WHO_RUNS } from "@/lib/no/exam-facts";
import { mockListLine } from "@/lib/no/mocks";
import { PACK_LINE } from "@/lib/no/pack-2026";
import { HeroAccountLink } from "@/components/no/HeroAccountLink";
import { BySignIn } from "@/components/BySignIn";
import { COURSE_ABOUT, COURSE_IN, COURSE_LINE, COURSE_TITLE, ONLY_A1 } from "@/lib/teach/inside";
import { TestimonialsSection } from "@/components/reviews/TestimonialsSection";
import { CourseLink } from "@/components/CourseLink";

// Re-render hourly so newly approved testimonials appear without a redeploy.
// HOLDING 2026-08-09 — was `3600`. Recurring regeneration is off under holding; content that used to
// appear within the hour now appears on the next deploy. Restore `3600` to reverse.
export const revalidate = false;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title: {
    absolute: "AlmiNorwegian | Practise Norwegian Exams with Honest Readiness",
  },
  description:
    "Original practice and full mock tests for Norskprøven A1–C1, Bergenstesten, Statsborgerprøven and the social studies test, with honest AI readiness estimates.",
  openGraph: {
    title: "AlmiNorwegian — honest Norwegian exam practice",
    description:
      "Original practice for the Norskprøven ladder, Bergenstesten and the Norwegian society knowledge tests — a readiness estimate shown honestly, not an inflated score.",
  },
};

const PROMISES = [
  {
    title: "Every Norwegian goal",
    detail:
      "Citizenship (oral B1 and a knowledge test), permanent residence (oral A2 and the social studies test), getting started (Norskprøven A1–A2) and university (Norskprøven C1 or Bergenstesten): Reading, Listening, Writing and Speaking, plus both knowledge tests.",
  },
  {
    title: "Honest readiness, not a fake score",
    detail:
      "Objective Reading and Listening are auto-marked to a clear readiness band. Writing and Speaking get AI feedback labelled an estimate (the AI reads speaking answers as text). We never invent an official UDI or Ministry result.",
  },
  {
    title: "100% original material",
    detail:
      "Every reading text, audio transcript, writing task and speaking prompt is written from scratch to mirror the real task types — never copied from a real exam.",
  },
  {
    title: "Feedback you can act on",
    detail:
      "AI feedback on productive tasks points to what to fix next — against each exam's real criteria, level-aware, constructive and never inflated.",
  },
] as const;

const PRICING_LINES = [
  "Full access to Writing & Speaking AI-evaluation modules across every track",
  "Free, unlimited auto-marked Reading, Listening and knowledge-test practice",
  "AI analysis modelled on the real task formats and criteria — always an estimate, never an official UDI result",
  `${PACK_LINE}`,
  `More timed practice: ${mockListLine()}`,
  "Flat $15/month with one-click cancellation inside your account",
] as const;

// RR-495 · what a signed-in learner sees instead of the "Try free for 48 hours" offer (their 48 hours started at sign-up).
const COST_Q = "How much does AlmiNorwegian cost?";
const PRICE_SIGNED_IN = "$15/month unlocks unlimited AI feedback on Writing and Speaking and the timed mocks. Cancel anytime.";
const COST_SIGNED_IN =
  "$15/month. Cancel anytime. Reading, Listening and knowledge-test practice are free; unlimited AI feedback on Writing and Speaking and the timed mocks are part of the subscription.";
const GO = { href: "/practice", label: "Go to your practice" };
const CTA_BTN =
  "inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep";
const HERO_BTN = `${CTA_BTN} focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-almi-coral/30`;

const FAQ = [
  {
    q: "Which Norwegian exams does AlmiNorwegian cover?",
    a: `Norskprøven A1–A2, A2–B1, B1–B2 and C1, Bergenstesten, the Statsborgerprøven and the Samfunnskunnskapsprøven (social studies test). ${WHO_RUNS} You pick your exam in your account, and your practice runs for it.`,
  },
  {
    q: "What do I need for Norwegian citizenship?",
    a: `${CITIZENSHIP_RULE} ${CITIZENSHIP_A2} There are also residence and other conditions. Confirm your own case with UDI (Utlendingsdirektoratet).`,
  },
  {
    q: "What do I need for permanent residence in Norway?",
    a: `${RESIDENCE_RULE} There are also residence, income and other conditions. Confirm your own case with UDI.`,
  },
  {
    q: "Is my AlmiNorwegian estimate my real exam result?",
    a: "No. It's a practice readiness estimate to guide your prep — a per-skill band (Clear or Borderline) against the real criteria. Only the official assessments issue real results.",
  },
  {
    q: "How does the citizenship track work?",
    a: "The oral part is the language requirement, so start there: full oral papers with a recorded partner, timers and your own recording, then AI feedback on what you said (as text, not your pronunciation). Add full Statsborgerprøven or social studies mocks with the real number of questions and the real time. Reading, Listening and Writing practice is there too. It's preparation, not the official test, and it points you to what to work on next.",
  },
  {
    q: "Is the practice copied from a real exam?",
    a: "No. Every text, audio transcript, writing task, speaking prompt and knowledge question is original, written from scratch to mirror the real task types. We never copy or reproduce the official question banks or Ministry material.",
  },
  {
    q: COST_Q,
    a: "Try free for 48 hours, no card. Then $15/month. Cancel anytime. Reading, Listening and knowledge-test practice are free. In your first 48 hours you also get Writing and Speaking practice with one AI-scored answer of each; unlimited AI feedback and the timed mocks are part of the subscription.",
  },
] as const;

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

// Illustrative sample — clearly labelled, never a real user, never a real result.
const SAMPLE = [
  { skill: "Reading", band: "Clear", pct: 82 },
  { skill: "Listening", band: "Borderline", pct: 64 },
  { skill: "Writing", band: "Estimate", pct: 71 },
  { skill: "Speaking", band: "Estimate", pct: 58 },
];

function ReadinessMockup() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="rounded-3xl border border-almi-bg-peach bg-almi-paper p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-text-muted">Sample readiness · Norskprøven B1–B2</p>
          <span className="rounded-full bg-almi-bg-peach px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-almi-ink">Sample</span>
        </div>
        <ul className="mt-4 space-y-3">
          {SAMPLE.map((s) => (
            <li key={s.skill}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium text-almi-ink">{s.skill}</span>
                <span className="font-semibold text-almi-coral-deep">{s.band}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-almi-bg-peach">
                <div className="h-2 rounded-full bg-almi-coral" style={{ width: `${s.pct}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-xl border border-almi-bg-peach bg-almi-bg px-4 py-3">
          <p className="text-xs text-almi-text-muted">
            A readiness band per skill against the real criteria — never an invented official result.
          </p>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-almi-text-muted">Illustrative example — not a real result.</p>
    </div>
  );
}

const TRACK_ACCENT: Record<string, string> = {
  CITIZENSHIP: "text-almi-coral",
  PERMANENT_RESIDENCE: "text-almi-teal",
  GETTING_STARTED: "text-almi-accent-deep",
  UNIVERSITY: "text-almi-accent-deep",
};

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg text-almi-text">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <div className="mx-auto max-w-6xl px-6 pt-4">
        <CourseLink />
      </div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-almi-bg via-almi-bg to-almi-bg-peach px-6 pt-16 pb-20 sm:pt-20">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 z-0 h-96 w-96 rounded-full bg-almi-accent/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-16 z-0 h-80 w-80 rounded-full bg-almi-coral/10 blur-3xl" />
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-almi-accent-deep">AlmiNorwegian · Norwegian exam practice</p>
            <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.08] text-almi-ink sm:text-5xl">
              Practise Norwegian with <span className="text-almi-coral">honest readiness.</span>
            </h1>
            <p className="mt-5 text-lg text-almi-text">
              Original practice and full mock tests for Norskprøven (A1 to C1), Bergenstesten and the two
              knowledge tests, with an honest readiness estimate against each exam's real
              criteria, so you know exactly what to work on next.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <BySignIn
                signedOut={<Link href="/signup" className={HERO_BTN}>Try free for 48 hours</Link>}
                signedIn={<Link href={GO.href} className={HERO_BTN}>Continue practising</Link>}
              />
              <HeroAccountLink />
            </div>
            <p className="mt-4 text-sm text-almi-text-muted">
              <BySignIn
                signedOut={<>Try free for 48 hours, no card. Then $15/month · Cancel anytime · Reading &amp; Listening free · Original material, never copied</>}
                signedIn={<>{PRICE_SIGNED_IN} · Reading &amp; Listening free · Original material, never copied</>}
              />
            </p>
          </div>
          <ReadinessMockup />
        </div>
      </section>

      {COURSE_IN && (
        <section className="border-t border-almi-bg-peach px-6 py-12" data-testid="course">
          <div className="mx-auto max-w-3xl rounded-3xl border border-almi-bg-peach bg-almi-paper p-6 sm:p-8">
            <h2 className="text-2xl font-semibold text-almi-ink">{COURSE_TITLE}</h2>
            <p className="mt-3 text-base text-almi-text">{COURSE_ABOUT}</p>
            <h3 className="mt-6 text-lg font-semibold text-almi-ink">New to Norwegian? Start from the beginning.</h3>
            <p className="mt-3 text-base text-almi-text">{COURSE_LINE}. A short placement test shows you where to start.</p>
            <p className="mt-2 text-sm text-almi-text-muted">{ONLY_A1}</p>
            <Link href="/learn" className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full border border-almi-coral/60 px-6 py-2.5 text-sm font-semibold text-almi-ink hover:bg-almi-coral/10">
              Open the course
            </Link>
          </div>
        </section>
      )}

      {/* Honest hook */}
      <section className="border-t border-almi-bg-peach bg-almi-paper px-6 py-16">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">An honest estimate, not a fake score</h2>
          <p className="mt-5 text-base text-almi-text">
            {WHO_RUNS} Only they give real results, so anyone promising you a precise official result from
            practice is guessing. AlmiNorwegian does the
            honest thing instead: we estimate your readiness from your practice and show it plainly —
            a per-skill band (Clear or Borderline) against each exam's real criteria.
          </p>
          <p className="mt-4 text-base text-almi-text">
            One principle runs through it: <strong className="text-almi-ink">tell you the truth.</strong> Honest,
            level-aware feedback, 100% original material, and a clear read on what to work on next — then
            confirm the requirement you need with the relevant authority (UDI for residency and citizenship).
          </p>
        </div>
      </section>

      {/* Citizenship lead */}
      <section className="border-t border-almi-bg-peach bg-almi-bg-peach/40 px-6 py-16">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center rounded-full bg-almi-coral/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-almi-coral-deep">
            Citizenship route
          </span>
          <h2 className="mt-4 text-3xl font-semibold text-almi-ink">Citizenship: oral B1 and one knowledge test. Start here.</h2>
          <p className="mt-4 text-base text-almi-text">
            {CITIZENSHIP_RULE} There are also residence and other conditions; confirm your own case with UDI.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
            <BySignIn
              signedOut={<Link href="/signup" className={CTA_BTN}>Practise Norwegian — free for 48 hours</Link>}
              signedIn={<Link href={GO.href} className={CTA_BTN}>Practise Norwegian</Link>}
            />
            <Link href="/requirements/norway/which-test" className="font-semibold text-almi-coral-text underline">Which test do I need?</Link>
            <Link href="/mock" className="font-semibold text-almi-coral-text underline">All mock tests</Link>
          </div>
        </div>
      </section>

      {/* Four goals */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">Start from your goal</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-base text-almi-text-muted">
            Reading, Listening and the society knowledge questions are auto-marked and free to practise.
            Writing and Speaking are graded with honest AI feedback against each exam's real criteria; speaking answers are read as text.
          </p>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {TRACKS.map((t) => (
              <div
                key={t.track}
                className={`rounded-2xl border bg-almi-paper p-6 ${t.lead ? "border-almi-coral/40 ring-1 ring-almi-coral/20" : "border-almi-bg-peach"}`}
              >
                <p className={`text-xs font-bold uppercase tracking-widest ${TRACK_ACCENT[t.track] ?? "text-almi-accent-deep"}`}>
                  {t.label}{t.lead ? " · Lead" : ""}
                </p>
                <h3 className="mt-2 text-lg font-semibold text-almi-ink">{t.requires}</h3>
                <ul className="mt-4 space-y-2 text-sm text-almi-text">
                  {examsByTrack(t.track).map((e) => (
                    <li key={e.slug} className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 min-w-[2.5rem] items-center justify-center rounded-md bg-almi-bg-peach px-1.5 text-[11px] font-bold text-almi-ink">{e.cefr}</span>
                      <span className="font-semibold text-almi-ink">{e.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why honest */}
      <section className="border-t border-almi-bg-peach px-6 py-16">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">Honest readiness, exam by exam</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {PROMISES.map((p) => (
              <li key={p.title} className="flex items-start gap-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
                <span aria-hidden className="mt-0.5 flex-shrink-0 select-none font-bold text-almi-teal">✓</span>
                <p className="text-sm text-almi-text">
                  <span className="font-semibold text-almi-ink">{p.title}</span>
                  {" — "}
                  {p.detail}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section className="border-t border-almi-bg-peach bg-almi-paper px-6 py-16">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-semibold text-almi-ink">Simple, honest pricing</h2>
          <p className="mt-3 text-xl font-semibold text-almi-ink">
            <BySignIn signedOut="Try free for 48 hours, no card. Then $15/month. Cancel anytime." signedIn={PRICE_SIGNED_IN} />
          </p>
          <ul className="mx-auto mt-6 max-w-xl space-y-2 text-left text-sm text-almi-text">
            {PRICING_LINES.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <span aria-hidden className="mt-0.5 flex-shrink-0 select-none font-bold text-almi-teal">✓</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mx-auto mt-6 max-w-xl text-sm text-almi-text-muted">
            25% of AlmiNorwegian proceeds fund the Shamool Foundation&apos;s social mission — free primary-school education and daily hot meals for underprivileged children in Lahore, Pakistan.
          </p>
          <div className="mt-8">
            <BySignIn
              signedOut={<Link href="/signup" className={CTA_BTN}>Try free for 48 hours</Link>}
              signedIn={<Link href={GO.href} className={CTA_BTN}>{GO.label}</Link>}
            />
          </div>
          <p className="mt-4 text-sm text-almi-text-muted">
            <Link href="/pricing" className="underline hover:text-almi-ink">See full pricing</Link>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">Common questions</h2>
          <dl className="mt-10 space-y-6">
            {FAQ.map((f) => (
              <div key={f.q} className="rounded-2xl border border-almi-bg-peach bg-almi-bg p-6">
                <dt className="text-lg font-semibold text-almi-ink">{f.q}</dt>
                <dd className="mt-2 text-sm text-almi-text">
                  {f.q === COST_Q ? <BySignIn signedOut={f.a} signedIn={COST_SIGNED_IN} /> : f.a}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <TestimonialsSection />

      {/* Final CTA */}
      <section className="border-t border-almi-bg-peach bg-almi-paper px-6 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-semibold text-almi-ink">Practise honestly. Walk in ready.</h2>
          <p className="mt-3 text-base text-almi-text">
            Every Norwegian exam at your level, honest readiness estimates, 100% original material.{" "}
            <BySignIn signedOut="Try free for 48 hours, no card. Then $15/month." signedIn={PRICE_SIGNED_IN} />
          </p>
          <div className="mt-8">
            <BySignIn
              signedOut={<Link href="/signup" className={CTA_BTN}>Try free for 48 hours</Link>}
              signedIn={<Link href={GO.href} className={CTA_BTN}>{GO.label}</Link>}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
