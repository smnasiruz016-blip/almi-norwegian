"use client";

// RR-443 · the runner for the AlmiNorwegian mocks: Statsborgerprøven-style A and B, the Norskprøven B1–B2-style written
// mock and the Muntlig B1 practice mock; RR-458 adds the Norskprøven A1–A2 and A2–B1 written mocks, the Bergenstesten
// mock and the Samfunnskunnskapsprøven mock (built from the practice bank).
//
// - The mock runs as STEPS, each on its own countdown to a fixed end time (a slow tab cannot stretch it). At 0:00 the
//   step closes on its own ("Time is up for this section") and the next one opens; after the last step the mock is
//   submitted automatically. The learner may end a step early.
//     · clock "section": one step per section, on that section's minutes.
//     · clock "task" (Muntlig): one step per task, on that task's speaking seconds (30–90 s).
// - RR-458 A2 · the deadline survives a reload: it is stored per mock and section in localStorage, with the answers so far
//   (lib/no/mock-clock.ts). Back on the page with time left, the start page offers "Resume mock" or "Start a new mock".
//   Back AFTER the deadline, nothing is submitted silently: "Time ran out for this section while you were away", with
//   "Submit what I had" or "Start this section again".
// - Listening: each fragment plays ONCE after about 25 s of reading time (PlayOnceFragment). No transcript during the mock.
// - Speaking answers are TYPED (what you would say) and graded as text, as everywhere in AlmiNorwegian. The page says so.
// - Nothing is marked until Finish. Then /api/no/mock/submit marks the objective questions against server-held keys and
//   returns the review material; each writing/speaking answer goes to the EXISTING AI grader (/api/no/grade), only if it
//   holds at least MIN_GRADE_CHARS characters of real words (RR-458b D2: a row of dashes never reaches the AI).
// - The review shows raw results (x of N; for the knowledge tests "x of N (the real test needs 24/26)" as information),
//   every question with the right option and its explanation, transcripts, and each task's model answer and marking
//   points. Never an official result, never a pass or fail.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MockClientItem, MockFormMeta, MockMark, MockReveal } from "@/lib/no/mocks";
import { sectionItems, wordTargetLabel } from "@/lib/no/mock-sections";
import type { PlayState } from "@/lib/no/play-once";
import { clearMock, resolveAway, resumeView, saveDeadline, saveState, type AwayChoice, type ResumeView } from "@/lib/no/mock-clock";
import { PlayOnceFragment } from "./PlayOnceFragment";
import { gradeProductive, type AiFeedback } from "./shared";
import { countWords, gradableLength, MIN_GRADE_CHARS } from "@/lib/no/word-count";

type Phase = "intro" | "away" | "running" | "marking" | "done";
type AiResult = { status: "graded"; feedback: AiFeedback } | { status: "unavailable" } | { status: "error"; message: string } | { status: "short" } | { status: "empty" };
interface Step { key: string; label: string; seconds: number; items: MockClientItem[] }

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};
const words = countWords; // RR-456: a word must contain a letter or a digit
// a fragment that had started when the page was left counts as played (no second hearing); one still in its reading time
// may start again
const restorePlay = (s: string): PlayState => (s === "starting" || s === "playing" || s === "played" ? "played" : "ready");

export function MockFormRunner({ form, items, readSeconds }: { form: MockFormMeta; items: MockClientItem[]; readSeconds: number }) {
  const sections = form.sections;
  const steps = useMemo<Step[]>(() => {
    if (form.clock === "task") {
      return items.map((it, i) => ({ key: it.id, label: `${sections[0].labelNo} · oppgave ${i + 1} av ${items.length}`, seconds: it.speakSeconds ?? 60, items: [it] }));
    }
    return sections.map((s, i) => ({
      key: s.skill,
      label: `${s.labelNo} (${i + 1}/${sections.length})`,
      seconds: s.minutes * 60,
      items: sectionItems(items, s),
    }));
  }, [form.clock, items, sections]);
  const stepKeys = useMemo(() => steps.map((s) => s.key), [steps]);
  const hasListening = items.some((i) => i.skill === "LISTENING");
  const hasSpeaking = sections.some((s) => s.skill === "SPEAKING");
  const hasProductive = items.some((i) => !i.objective);

  const [phase, setPhase] = useState<Phase>("intro");
  const [idx, setIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [plays, setPlays] = useState<Record<string, PlayState>>({});
  const [marks, setMarks] = useState<MockMark[]>([]);
  const [reveal, setReveal] = useState<Map<string, MockReveal>>(new Map());
  const [ai, setAi] = useState<Record<string, AiResult>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ResumeView>({ kind: "none" });
  const [timeUp, setTimeUp] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const closing = useRef(false);

  const step = steps[idx];
  const remaining = phase === "running" ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
  const last = idx === steps.length - 1;

  // an unfinished mock in this browser: time left → Resume / Start new; deadline passed while away → the learner chooses
  useEffect(() => {
    const v = resumeView(window.localStorage, form.slug, stepKeys, Date.now());
    setSaved(v);
    if (v.kind === "expired") {
      restore(v.saved);
      setPhase("away");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.slug, stepKeys]);

  function restore(s: { idx: number; answers: Record<string, Record<string, string>>; texts: Record<string, string>; plays: Record<string, string> }) {
    setIdx(s.idx);
    setAnswers(s.answers);
    setTexts(s.texts);
    setPlays(Object.fromEntries(Object.entries(s.plays).map(([k, v]) => [k, restorePlay(v)])));
  }

  // the answers so far, kept with the mock (resume after a reload; "Submit what I had")
  useEffect(() => {
    if (phase === "running" || phase === "away") saveState(window.localStorage, form.slug, { idx, answers, texts, plays });
  }, [answers, form.slug, idx, phase, plays, texts]);

  function openStep(i: number, deadline: number) {
    saveDeadline(window.localStorage, form.slug, steps[i].key, deadline);
    setIdx(i);
    setEndsAt(deadline);
    setNow(Date.now());
  }

  const finish = useCallback(async () => {
    setPhase("marking");
    setError(null);
    try {
      const res = await fetch("/api/no/mock/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: form.slug, answers: answersRef.current }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; marks?: MockMark[]; reveal?: MockReveal[] } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "The mock could not be marked. Your answers are still here; try again.");
      setMarks(data.marks ?? []);
      setReveal(new Map((data.reveal ?? []).map((r) => [r.itemId, r])));
      setPhase("done");
      clearMock(window.localStorage, form.slug, stepKeys);
      // each writing/speaking answer → the existing AI grader, a few at a time
      const queue = items.filter((i) => !i.objective);
      const work = async () => {
        for (let it = queue.shift(); it; it = queue.shift()) {
          const id = it.id;
          const text = (textsRef.current[id] ?? "").trim();
          if (!text) { setAi((a) => ({ ...a, [id]: { status: "empty" } })); continue; }
          // RR-458b D2: real words only, the same floor as /api/no/grade
          if (gradableLength(text) < MIN_GRADE_CHARS) { setAi((a) => ({ ...a, [id]: { status: "short" } })); continue; }
          const speaking = it.skill === "SPEAKING";
          const r = await gradeProductive({
            itemId: id,
            skill: speaking ? "SPEAKING" : "WRITING",
            taskType: speaking ? "SPEAKING_PROMPT" : "WRITING_PROMPT",
            response: text,
          });
          setAi((a) => ({ ...a, [id]: r }));
        }
      };
      await Promise.all([work(), work(), work()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("running");
    }
  }, [form.slug, items, stepKeys]);

  const endStep = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    // at 0:00 while the learner is here: "Time is up for this section" (a press of the button before then is not)
    setTimeUp(Date.now() >= endsAt);
    if (last) {
      void finish();
    } else {
      openStep(idx + 1, Date.now() + steps[idx + 1].seconds * 1000);
    }
    window.scrollTo({ top: 0 });
    setTimeout(() => (closing.current = false), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, finish, idx, last, steps]);

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);
  // auto-submit: when the clock of the step reaches 0 the step closes; after the last step the mock is marked
  useEffect(() => {
    if (phase === "running" && endsAt > 0 && now >= endsAt) endStep();
  }, [endStep, endsAt, now, phase]);

  function start() {
    clearMock(window.localStorage, form.slug, stepKeys);
    setAnswers({});
    setTexts({});
    setPlays({});
    setTimeUp(false);
    setSaved({ kind: "none" });
    openStep(0, Date.now() + steps[0].seconds * 1000);
    setPhase("running");
  }

  function resume() {
    if (saved.kind !== "running") return;
    restore(saved.saved);
    setEndsAt(saved.endsAt);
    setNow(Date.now());
    setPhase("running");
  }

  // the learner's explicit choice for a section whose time ran out while they were away (never automatic)
  function chooseAway(choice: AwayChoice) {
    const out = resolveAway(choice, idx, steps.map((s) => s.seconds), Date.now());
    setTimeUp(false);
    if (out.next === "finish") {
      void finish();
      return;
    }
    if (choice === "restart") {
      // the section starts again from the beginning: its answers and fragments are cleared
      const ids = new Set(steps[idx].items.map((i) => i.id));
      setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([k]) => !ids.has(k))));
      setTexts((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !ids.has(k))));
      setPlays((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !ids.has(k))));
    }
    openStep(out.idx, out.endsAt);
    setPhase("running");
  }

  if (phase === "intro") {
    return (
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · {form.kind}</p>
        <ul className="mt-3 space-y-1 text-sm text-almi-text">
          {sections.map((s) => (
            <li key={s.skill}>
              {s.labelNo} · {s.label}: {countOf(sectionItems(items, s))}
              {form.clock === "task" ? ", each with its own speaking time (30–90 seconds)" : `, ${s.minutes} minutes`}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-almi-text">
          {form.clock === "task"
            ? "Each task has its own countdown, which starts when the task opens. At 0:00 the task closes and the next one opens; after the last task your answers are submitted automatically. "
            : `${sections.length > 1 ? "Each part has its own clock" : "The clock starts"} when you press Start. When it reaches 0:00 ${sections.length > 1 ? "the part closes and the next one opens; after the last part" : ""} your answers are submitted automatically. `}
          The clock keeps running if you leave the page; if its time runs out while you are away, you choose what happens. {" "}
          {hasListening ? `In Lytteforståelse each fragment plays once, after ${readSeconds} seconds of reading time, with no replay and no transcript. ` : ""}
          {hasSpeaking ? "Speaking answers are typed: write what you would say. They are graded as text, not as speech. " : ""}
          Nothing is marked until the end. Then you see your raw result, the explanations
          {hasListening ? ", the transcripts" : ""}
          {hasProductive ? ", model answers or marking points and AI feedback on your answers" : ""}.
          {form.passMark && form.realTest
            ? ` The real ${form.realTest.name} has ${form.realTest.total} questions, ${form.realTest.scored} of them scored, and needs ${form.passMark} correct; your result here is shown as practice, not as a pass or fail.`
            : " This is a practice mock, not an official result and not a pass or fail."}
        </p>
        {saved.kind === "running" ? (
          <div className="mt-5 flex flex-wrap gap-3">
            <button onClick={resume} className="rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep">
              Resume mock
            </button>
            <button onClick={start} className="rounded-full border border-almi-bg-peach px-7 py-3 font-semibold text-almi-ink">
              Start a new mock
            </button>
          </div>
        ) : (
          <button onClick={start} className="mt-5 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep">
            Start the mock
          </button>
        )}
        {saved.kind === "running" ? (
          <p className="mt-2 text-xs text-almi-text-muted">You have an unfinished mock in this browser; its clock is still running.</p>
        ) : null}
      </div>
    );
  }

  if (phase === "away") {
    return (
      <div role="alert" className="rounded-2xl border border-almi-coral/50 bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">Time ran out for this section while you were away</p>
        <p className="mt-2 text-sm text-almi-text">
          {form.name} · {step.label}. Nothing has been submitted. Choose what happens to this section.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button onClick={() => chooseAway("submit")} className="rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep">
            Submit what I had
          </button>
          <button onClick={() => chooseAway("restart")} className="rounded-full border border-almi-bg-peach px-7 py-3 font-semibold text-almi-ink">
            Start this section again
          </button>
        </div>
        <button onClick={start} className="mt-4 text-sm font-semibold text-almi-coral hover:underline">
          Or start a new mock
        </button>
      </div>
    );
  }

  if (phase === "done") return <Review form={form} items={items} marks={marks} reveal={reveal} ai={ai} answers={answers} texts={texts} />;

  const list = step.items;
  const busy = Object.values(plays).some((s) => s === "reading" || s === "starting" || s === "playing");
  const locked = phase !== "running" || remaining === 0;
  return (
    <div>
      <div className="sticky top-0 z-10 mb-5 flex items-center justify-between gap-3 rounded-xl border border-almi-bg-peach bg-almi-paper/95 px-4 py-3 backdrop-blur">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          {form.name} · {step.label}
        </p>
        <span role="timer" aria-label={form.clock === "task" ? "Speaking time left for this task" : "Time left in this part"} className="font-mono text-lg font-semibold text-almi-ink">
          {clock(remaining)}
        </span>
      </div>
      {timeUp ? (
        <p role="status" className="mb-5 rounded-xl bg-almi-accent/15 px-4 py-3 text-sm font-semibold text-almi-ink">
          Time is up for this section. Your answers in it count{phase === "marking" ? "; the mock is being marked." : "; the next section has started."}
        </p>
      ) : null}
      <div className="space-y-5">
        {list.map((it, i) => (
          <div key={it.id}>
            {form.clock === "section" && (i === 0 || list[i - 1].part !== it.part) && it.part !== step.label ? (
              <p className="pb-2 text-sm font-semibold text-almi-ink">{it.part}</p>
            ) : null}
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
              {it.audioUrl ? (
                <PlayOnceFragment
                  src={it.audioUrl}
                  readSeconds={readSeconds}
                  state={plays[it.id] ?? "ready"}
                  onState={(s) => setPlays((p) => ({ ...p, [it.id]: s }))}
                  otherBusy={busy && !["reading", "starting", "playing"].includes(plays[it.id] ?? "ready")}
                />
              ) : null}
              {it.passages?.map((p) => (
                <div key={p.id} className="mb-3 rounded-lg bg-almi-bg-peach/30 p-3 text-sm text-almi-text">
                  {p.title ? <p className="mb-1 font-semibold text-almi-ink">{p.title}</p> : null}
                  <p className="whitespace-pre-line">{p.body}</p>
                </div>
              ))}
              {it.objective ? (
                it.questions?.map((q) => (
                  <fieldset key={q.id} className="mb-3">
                    <legend className="text-sm font-medium text-almi-ink">{q.stem}</legend>
                    <div className="mt-2 grid gap-1.5">
                      {q.options.map((o) => (
                        <label key={o.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${answers[it.id]?.[q.id] === o.id ? "border-almi-coral" : "border-almi-bg-peach"}`}>
                          <input
                            type="radio"
                            name={`${it.id}:${q.id}`}
                            checked={answers[it.id]?.[q.id] === o.id}
                            disabled={locked}
                            onChange={() => setAnswers((a) => ({ ...a, [it.id]: { ...(a[it.id] ?? {}), [q.id]: o.id } }))}
                          />
                          <span className="text-almi-text">{o.text}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))
              ) : (
                <ProductiveTask it={it} text={texts[it.id] ?? ""} disabled={locked} onText={(t) => setTexts((x) => ({ ...x, [it.id]: t }))} />
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="mt-5 rounded-xl bg-almi-coral/10 px-4 py-3 text-sm text-almi-coral-deep">{error}</p>}
      <button
        onClick={endStep}
        disabled={phase !== "running"}
        className="mt-6 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40"
      >
        {phase === "marking" ? "Marking…" : last ? "Finish & see my results" : form.clock === "task" ? "Next task →" : `End this part · next: ${sections[idx + 1].labelNo}`}
      </button>
    </div>
  );
}

function countOf(list: MockClientItem[]): string {
  const q = list.reduce((n, i) => n + (i.objective ? (i.questions?.length ?? 0) : 0), 0);
  const t = list.filter((i) => !i.objective).length;
  return q ? `${list.length} tasks, ${q} questions` : `${t} tasks`;
}

function ProductiveTask({ it, text, disabled, onText }: { it: MockClientItem; text: string; disabled: boolean; onText: (t: string) => void }) {
  const speaking = it.skill === "SPEAKING";
  const n = words(text);
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-line text-sm text-almi-ink">{it.task}</p>
      {speaking ? (
        <p className="text-xs text-almi-text-muted">
          Speaking time: {it.speakSeconds} s (the clock above). Type what you would say; it is graded as text.
        </p>
      ) : null}
      <textarea
        value={text}
        disabled={disabled}
        onChange={(e) => onText(e.target.value)}
        rows={speaking ? 4 : 8}
        placeholder={speaking ? "Type what you would say" : "Type your answer"}
        className="w-full rounded-lg border border-almi-bg-peach bg-almi-paper p-3 text-sm text-almi-ink"
      />
      <p className="text-xs text-almi-text-muted">
        {n} words{it.wordRange ? ` · ${wordTargetLabel(it.wordRange)}` : ""}
        {text.trim() && gradableLength(text) < MIN_GRADE_CHARS ? ` · AI feedback needs at least ${MIN_GRADE_CHARS} characters of real words` : ""}
      </p>
    </div>
  );
}

function Review({
  form,
  items,
  marks,
  reveal,
  ai,
  answers,
  texts,
}: {
  form: MockFormMeta;
  items: MockClientItem[];
  marks: MockMark[];
  reveal: Map<string, MockReveal>;
  ai: Record<string, AiResult>;
  answers: Record<string, Record<string, string>>;
  texts: Record<string, string>;
}) {
  const markOf = (itemId: string, q: string) => marks.find((m) => m.itemId === itemId && m.questionId === q);
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · your raw results</p>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {form.sections.map((s) => {
              const its = sectionItems(items, s);
              if (its.some((i) => i.objective)) {
                const ms = marks.filter((m) => its.some((i) => i.id === m.itemId));
                const right = ms.filter((m) => m.correct).length;
                return (
                  <tr key={s.skill} className="border-t border-almi-bg-peach">
                    <td className="py-2 text-almi-ink">{s.labelNo}</td>
                    <td className="py-2 text-right font-mono text-almi-ink">
                      {right} of {ms.length}
                      {form.passMark ? ` (the real test needs ${form.passMark})` : " correct"}
                    </td>
                  </tr>
                );
              }
              const rs = its.map((i) => ai[i.id]);
              const done = rs.filter((r) => r && r.status === "graded") as { status: "graded"; feedback: AiFeedback }[];
              const band = (b: string) => done.filter((r) => r.feedback.band === b).length;
              const waiting = rs.filter((r) => !r).length;
              return (
                <tr key={s.skill} className="border-t border-almi-bg-peach">
                  <td className="py-2 text-almi-ink">{s.labelNo}</td>
                  <td className="py-2 text-right text-almi-ink">
                    {waiting ? `AI feedback: ${its.length - waiting} of ${its.length} ready… ` : ""}
                    {done.length ? `CLEAR ${band("CLEAR")} · BORDERLINE ${band("BORDERLINE")} · BELOW ${band("BELOW")}` : waiting ? "" : "no AI feedback"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-almi-text-muted">
          Raw practice results and AI estimates for study, not an official result and not a pass or fail.
        </p>
      </div>

      {items.map((it) => {
        const r = reveal.get(it.id);
        return (
          <div key={it.id} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">{it.part} · {it.title}</p>
            {it.audioUrl ? <audio controls preload="none" src={it.audioUrl} className="my-2 min-h-[40px] w-full" /> : null}
            {r?.audioScript ? (
              <details className="my-2">
                <summary className="cursor-pointer text-almi-text-muted">Transcript</summary>
                <p className="mt-2 whitespace-pre-wrap text-almi-text">{r.audioScript}</p>
              </details>
            ) : null}
            {it.objective
              ? it.questions?.map((q) => {
                  const m = markOf(it.id, q.id);
                  const ex = r?.questions?.find((x) => x.id === q.id);
                  return (
                    <div key={q.id} className="mt-3">
                      <p className="font-medium text-almi-ink">{m?.correct ? "✓" : "✗"} {q.stem}</p>
                      <ul className="mt-1 space-y-0.5">
                        {q.options.map((o) => (
                          <li key={o.id} className={o.id === ex?.answer ? "font-semibold text-almi-teal" : answers[it.id]?.[q.id] === o.id ? "text-almi-coral-deep line-through" : "text-almi-text"}>
                            {o.id}. {o.text}
                            {o.id === ex?.answer ? " (right answer)" : answers[it.id]?.[q.id] === o.id ? " (your answer)" : ""}
                          </li>
                        ))}
                      </ul>
                      {ex?.explanation ? <p className="mt-1 text-almi-text-muted">{ex.explanation}</p> : null}
                    </div>
                  );
                })
              : (
                <div className="mt-2 space-y-2">
                  <p className="whitespace-pre-line text-almi-ink">{it.task}</p>
                  <p className="text-almi-text"><span className="font-semibold">Your answer:</span> {texts[it.id]?.trim() || "(no answer)"}</p>
                  <AiLine r={ai[it.id]} />
                  {r?.modelAnswer ? (
                    <div className="rounded-lg bg-almi-bg-peach/30 p-3">
                      {r.modelAnswer.comingSoon ? (
                        <p className="font-semibold text-almi-ink" data-testid="model-answer-coming-soon">Model answer coming soon</p>
                      ) : r.modelAnswer.text ? (
                        <>
                          <p className="font-semibold text-almi-ink">Model answer</p>
                          <p className="mt-1 whitespace-pre-line text-almi-text">{r.modelAnswer.text}</p>
                        </>
                      ) : null}
                      <p className="mt-2 font-semibold text-almi-ink">Marking points</p>
                      <ul className="list-disc pl-5 text-almi-text">
                        {r.modelAnswer.markingPoints.map((p) => <li key={p}>{p}</li>)}
                      </ul>
                    </div>
                  ) : null}
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
}

function AiLine({ r }: { r?: AiResult }) {
  if (!r) return <p className="text-almi-text-muted">AI feedback: on its way…</p>;
  if (r.status === "empty") return <p className="text-almi-text-muted">AI feedback: no answer was written.</p>;
  if (r.status === "short") return <p className="text-almi-text-muted">AI feedback: the answer is too short to grade (under {MIN_GRADE_CHARS} characters of real words).</p>;
  if (r.status === "unavailable") return <p className="text-almi-text-muted">AI feedback is not available right now. Compare your answer with the model answer or marking points below.</p>;
  if (r.status === "error") return <p className="text-almi-coral-deep">AI feedback: {r.message}</p>;
  const f = r.feedback;
  return (
    <div className="rounded-lg border border-almi-bg-peach p-3">
      <p className="font-semibold text-almi-ink">AI estimate: {f.band}</p>
      <p className="mt-1 text-almi-text">{f.summary}</p>
      {f.strengths.length ? <p className="mt-1 text-almi-text"><span className="font-semibold">Strengths:</span> {f.strengths.join(" · ")}</p> : null}
      {f.improvements.length ? <p className="mt-1 text-almi-text"><span className="font-semibold">To improve:</span> {f.improvements.join(" · ")}</p> : null}
    </div>
  );
}
