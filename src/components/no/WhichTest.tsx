"use client";

// RR-487 · "Which test do I need?" Every sentence comes from lib/no/exam-facts.ts (UDI's and the government's own pages).
import Link from "next/link";
import { useState } from "react";
import { ADMISSION_READ_ON, ADMISSION_RULE, CHECKED_ON, CITIZENSHIP_A2, CITIZENSHIP_RULE, PROPOSAL, RESIDENCE_RULE, SRC } from "@/lib/no/exam-facts";

type Goal = "" | "citizenship" | "residence" | "study";
type Oral = "" | "none" | "A1" | "A2" | "B1";
type Civics = "" | "none" | "statsborger" | "samfunn-no" | "samfunn-other";
const FIELD = "mt-1 w-full rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-2.5 text-base text-almi-ink";
const LINK = "text-almi-coral-text underline";
const Src = ({ href, children }: { href: string; children: React.ReactNode }) => <a className={LINK} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

export function WhichTest() {
  const [goal, setGoal] = useState<Goal>("");
  const [oral, setOral] = useState<Oral>("");
  const [civics, setCivics] = useState<Civics>("");
  const need = goal === "citizenship" ? "B1" : "A2";
  const oralOk = oral === "B1" || (goal === "residence" && oral === "A2");
  const civicsOk = goal === "citizenship" ? civics === "statsborger" || civics === "samfunn-no" : civics === "samfunn-no" || civics === "samfunn-other";
  const settle = goal === "citizenship" || goal === "residence";
  return (
    <section className="rounded-2xl border border-almi-coral/40 bg-almi-paper p-5 sm:p-6" aria-label="Which test do I need?">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-almi-ink sm:col-span-2">What is it for?
          <select value={goal} onChange={(e) => setGoal(e.target.value as Goal)} className={FIELD}>
            <option value="">Choose…</option>
            <option value="citizenship">Norwegian citizenship</option>
            <option value="residence">Permanent residence</option>
            <option value="study">A Norwegian-taught study programme</option>
          </select>
        </label>
        {settle ? (
          <>
            <label className="text-sm font-medium text-almi-ink">Your best oral Norwegian result
              <select value={oral} onChange={(e) => setOral(e.target.value as Oral)} className={FIELD}>
                <option value="">Choose…</option>
                <option value="none">No oral result yet</option>
                <option value="A1">A1</option>
                <option value="A2">A2</option>
                <option value="B1">B1 or higher</option>
              </select>
            </label>
            <label className="text-sm font-medium text-almi-ink">Knowledge test you have passed
              <select value={civics} onChange={(e) => setCivics(e.target.value as Civics)} className={FIELD}>
                <option value="">Choose…</option>
                <option value="none">None yet</option>
                <option value="statsborger">The citizenship test (Statsborgerprøven)</option>
                <option value="samfunn-no">The social studies test, in Norwegian</option>
                <option value="samfunn-other">The social studies test, in another language</option>
              </select>
            </label>
          </>
        ) : null}
      </div>
      <div aria-live="polite">
        {goal === "study" ? (
          <div className="mt-5 space-y-3 rounded-xl bg-almi-bg p-4 text-base">
            <p className="text-xl font-semibold text-almi-ink">Ask the university which result it wants.</p>
            <p>{ADMISSION_RULE} Some programmes ask for more. Source: <Src href={SRC.admission}>NTNU, language requirements</Src>. Checked {ADMISSION_READ_ON}.</p>
            <p className="text-sm">Sources: <Src href={SRC.norskprove}>HK-dir, Norskprøven</Src> · <Src href={SRC.bergenstesten}>Folkeuniversitetet</Src>. Checked {CHECKED_ON}.</p>
            <p><Link href="/exams/norskprove-c1" className={LINK}>About Norskprøven C1</Link></p>
          </div>
        ) : settle && oral && civics ? (
          <div className="mt-5 space-y-3 rounded-xl bg-almi-bg p-4 text-base">
            <p className="text-xl font-semibold text-almi-ink">{oralOk && civicsOk ? "You seem to have both test results." : "You still need:"}</p>
            {oralOk && civicsOk ? null : (
              <ul className="list-disc space-y-1 pl-5">
                {oralOk ? null : <li>An oral Norwegian result at <b className="text-almi-ink">{need} or higher</b>. Reading, listening and writing do not count for this. <Link href="/mock#oral" className={LINK}>Practise the oral papers</Link></li>}
                {civicsOk ? null : goal === "citizenship"
                  ? <li>A pass in the <b className="text-almi-ink">citizenship test</b>, or in the <b className="text-almi-ink">social studies test taken in Norwegian</b>. <Link href="/mock#knowledge" className={LINK}>Practise both</Link></li>
                  : <li>A pass in the <b className="text-almi-ink">social studies test</b>, in a language you understand. Our practice is in Norwegian. <Link href="/mock#knowledge" className={LINK}>Practise it</Link></li>}
              </ul>
            )}
            <p className="text-sm">{goal === "citizenship" ? `${CITIZENSHIP_RULE} ${CITIZENSHIP_A2}` : `${RESIDENCE_RULE} For earlier appointments, transition rules apply.`} There are also residence and other conditions.</p>
            {goal === "citizenship" ? <p className="rounded-lg border border-almi-accent/50 p-3 text-sm">{PROPOSAL} <Src href={SRC.proposal}>The government&apos;s page</Src></p> : null}
            <p className="text-sm">Source: <Src href={goal === "citizenship" ? SRC.citizenship : SRC.residence}>UDI</Src>. Checked {CHECKED_ON}. This is information, not legal advice; UDI decides.</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
