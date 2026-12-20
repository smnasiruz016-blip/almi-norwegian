"use client";

// RR-487 · the runner for the 2026 mocks: the two knowledge tests, the oral papers, Norskprøven C1 and the practice sets.
//
// - The network mock countdown standard (lib/no/pack-clock.ts): every section's deadline and answers live in the browser, so
//   a reload keeps the clock; an unfinished attempt asks "Resume mock" / "Start a new mock"; at 0:00 the section locks, keeps
//   what was answered and offers the next one; a section that ran out while the learner was away is never submitted silently.
// - Speaking: recorded voice, preparation and answer clocks with a beep, optional recording (never leaves the device), and
//   optional dictation by the browser itself (off until switched on; says where the sound goes).
// - Keys, reasons, transcripts, the model answers and which questions are trial questions are NOT in the page: they arrive
//   after Finish (and the trial questions are never named, as in the real test).
// - Writing and speaking go to the EXISTING AI grader (/api/no/grade), by task id, one request per task.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AWAY_COPY, RESUME_MOCK, START_AGAIN, START_NEW_MOCK, SUBMIT_WHAT_I_HAD, TIME_UP_COPY,
  hasUnfinished, newDeadline, packKey, parseStored, phaseOnLoad, resumeIndex, secondsLeft, type StoredSection,
} from "@/lib/no/pack-clock";
import { PLAYS_IN_A_ROW, type PackMark, type PackMockClient, type PackPart, type PackQuestion, type PackReveal, type PackSpeakTask } from "@/lib/no/pack-shared";
import { MIN_GRADE_CHARS, countWords, gradableLength } from "@/lib/no/word-count";
import { gradeProductive, type AiFeedback } from "./shared";
import { useDictation } from "./useDictation";
import { useMicRecorder } from "./useMicRecorder";

type Phase = "loading" | "intro" | "resume" | "running" | "timeup" | "away" | "marking" | "failed" | "done";
type Answers = Record<string, string>;
type SetAnswer = (k: string, v: string) => void;
type Ai = { status: "waiting" } | { status: "graded"; feedback: AiFeedback } | { status: "unavailable" } | { status: "error"; message: string };

const clock = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : `${Math.floor(s / 60)}`) + `:${String(s % 60).padStart(2, "0")}`;
const readStore = (key: string): StoredSection | null => { try { return parseStored(localStorage.getItem(key)); } catch { return null; } };
const writeStore = (key: string, v: StoredSection | null) => {
  try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch { /* storage unavailable: the clock still runs for this visit */ }
};
function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new Ctx(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.18);
    o.onended = () => void c.close();
  } catch { /* no sound: the clock is on the screen */ }
}

const CARD = "rounded-2xl border border-almi-bg-peach bg-almi-paper p-5";
const PRIMARY = "inline-flex min-h-[44px] items-center rounded-full bg-almi-coral px-6 py-2.5 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40";
const SECONDARY = "inline-flex min-h-[40px] items-center rounded-full border border-almi-bg-peach px-5 py-2 text-sm font-semibold text-almi-ink hover:border-almi-coral disabled:opacity-40";
const FIELD = "mt-1 w-full rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-2 text-base text-almi-ink focus:border-almi-coral focus:outline-none disabled:opacity-70";
const TEXT_BOX = "whitespace-pre-line rounded-xl border border-almi-bg-peach bg-almi-bg p-4 text-base leading-relaxed text-almi-ink";
const EYEBROW = "text-xs font-bold uppercase tracking-wider text-almi-accent-text";
const NB = "nb-NO";

/** The tasks the AI can read: the graded task's id (of the chosen prompt, where there is a choice) and where its text is. */
type Gradable = { key: string; id: string; skill: "WRITING" | "SPEAKING" };
const gradables = (m: PackMockClient, a: Answers): Gradable[] => m.sections.flatMap((s) => s.parts.flatMap((p): Gradable[] =>
  p.kind === "write" ? [{ key: p.id, id: p.choices ? a[`${p.id}|choice`] ?? "" : p.id, skill: "WRITING" }]
  : p.kind === "speak" ? p.tasks.map((t) => ({ key: t.id, id: t.id, skill: "SPEAKING" })) : []));

export function PackMockRunner({ mock }: { mock: PackMockClient }) {
  const S = mock.sections;
  const keys = useMemo(() => mock.sections.map((s) => packKey(mock.slug, s.code)), [mock]);
  /** question, task or part → the first section that holds it */
  const owner = useMemo(() => {
    const m = new Map<string, number>(), put = (k: string, i: number) => { if (!m.has(k)) m.set(k, i); };
    mock.sections.forEach((s, i) => s.parts.forEach((p) => { put(p.id, i); if (p.kind === "quiz") p.items.forEach((q) => put(q.id, i)); if (p.kind === "speak") p.tasks.forEach((t) => put(t.id, i)); }));
    return m;
  }, [mock]);

  const [phase, setPhase] = useState<Phase>("loading");
  const [idx, setIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [recordings, setRecordings] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ reveal: PackReveal; saved: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef(answers);
  useEffect(() => { ref.current = answers; }, [answers]);
  const closing = useRef(false);

  const s = S[idx], last = idx === S.length - 1;
  const set = useCallback<SetAnswer>((k, v) => { ref.current = { ...ref.current, [k]: v }; setAnswers(ref.current); }, []);
  const pack = useCallback((i: number): Answers => Object.fromEntries(Object.entries(ref.current).filter(([k]) => owner.get(k.replace(/^(turn|play|note):/, "").split("|")[0]) === i)), [owner]);

  useEffect(() => {
    const t = setTimeout(() => setPhase(hasUnfinished(keys.map(readStore)) ? "resume" : "intro"), 0);
    return () => clearTimeout(t);
  }, [keys]);
  useEffect(() => {
    if (phase === "running" && endsAt > 0) writeStore(keys[idx], { deadline: endsAt, answers: pack(idx) });
  }, [answers, phase, idx, endsAt, keys, pack]);

  const open = useCallback((i: number, clear = false) => {
    const d = newDeadline(Date.now(), mock.sections[i].minutes);
    if (clear) {
      const own = pack(i);
      ref.current = Object.fromEntries(Object.entries(ref.current).filter(([k]) => !(k in own)));
      setAnswers(ref.current);
      if (mock.sections[i].parts.some((p) => p.kind === "speak")) setRecordings({});
    }
    setIdx(i);
    setEndsAt(d);
    setNow(Date.now());
    setPhase("running");
    writeStore(keys[i], { deadline: d, answers: pack(i) });
    window.scrollTo({ top: 0 });
  }, [keys, mock, pack]);

  const close = useCallback((i: number) => {
    writeStore(keys[i], { deadline: readStore(keys[i])?.deadline ?? Date.now(), answers: pack(i), done: true });
  }, [keys, pack]);

  const finish = useCallback(async () => {
    setPhase("marking");
    setError(null);
    try {
      const own = Object.fromEntries(Object.entries(ref.current).filter(([k]) => !/^(turn|play|note):/.test(k)));
      const res = await fetch("/api/no/pack/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mock: mock.slug, answers: own }) });
      const d = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; reveal?: PackReveal; saved?: boolean } | null;
      if (!res.ok || !d?.ok || !d.reveal) throw new Error(d?.error ?? "The mock could not be marked. Your answers are still here; try again.");
      setResult({ reveal: d.reveal, saved: d.saved === true });
      setPhase("done");
      for (const k of keys) writeStore(k, null); // finished: nothing left to resume
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("failed");
    }
  }, [keys, mock.slug]);

  const end = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const atZero = Date.now() >= endsAt;
    close(idx);
    if (last) void finish();
    else if (atZero) setPhase("timeup");
    else open(idx + 1);
    window.scrollTo({ top: 0 });
    setTimeout(() => (closing.current = false), 300);
  }, [close, endsAt, finish, idx, last, open]);

  useEffect(() => {
    if (phase !== "running") return;
    // at zero while the learner is on the page the section ends by itself
    const t = setInterval(() => { setNow(Date.now()); if (endsAt > 0 && Date.now() >= endsAt) end(); }, 1000);
    return () => clearInterval(t);
  }, [end, endsAt, phase]);

  function start() {
    for (const k of keys) writeStore(k, null);
    ref.current = {};
    setAnswers({});
    setRecordings({});
    open(0);
  }
  function resume() {
    const stored = keys.map(readStore);
    ref.current = Object.assign({}, ...stored.map((x) => x?.answers ?? {}));
    setAnswers(ref.current);
    const i = resumeIndex(stored);
    if (i < 0) return void finish(); // every section is closed: only the marking is missing
    const st = stored[i], ph = phaseOnLoad(st, Date.now());
    if (ph === "fresh" || !st) return open(i);
    setIdx(i);
    setEndsAt(st.deadline);
    setNow(Date.now());
    setPhase(ph === "expired-away" ? "away" : "running");
  }

  if (phase === "loading" || phase === "intro" || phase === "resume") return <Intro mock={mock} phase={phase} start={start} resume={resume} />;
  if (phase === "done" && result) return <Review mock={mock} answers={answers} recordings={recordings} {...result} />;

  const locked = phase !== "running";
  const left = phase === "running" ? secondsLeft(endsAt, now) : 0;
  return (
    <div>
      <div className="sticky top-[7.25rem] z-10 mb-5 flex items-center justify-between gap-3 rounded-xl border border-almi-bg-peach bg-almi-paper/95 px-4 py-3 backdrop-blur">
        <p className={EYEBROW} lang={NB}>{s.name}</p>
        <span role="timer" aria-label="Time left in this part" className="whitespace-nowrap font-mono text-lg font-semibold text-almi-ink">{locked ? (phase === "away" ? "0:00" : "Part closed") : clock(left)}</span>
      </div>

      {phase === "timeup" ? (
        <div className="mb-5 rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="font-semibold text-almi-ink">{TIME_UP_COPY}</p>
          <p className="mt-1 text-sm text-almi-text">What you answered is kept.</p>
          <button type="button" onClick={() => open(idx + 1)} className={`mt-4 ${PRIMARY}`}>Next: {S[idx + 1].name}</button>
        </div>
      ) : null}
      {phase === "away" ? (
        <div className="mb-5 rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="font-semibold text-almi-ink">{AWAY_COPY}</p>
          <p className="mt-1 text-sm text-almi-text">Nothing was submitted. What you had answered is still here.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => { close(idx); if (last) void finish(); else setPhase("timeup"); }} className={PRIMARY}>{SUBMIT_WHAT_I_HAD}</button>
            <button type="button" onClick={() => open(idx, true)} className={SECONDARY}>{START_AGAIN}</button>
          </div>
        </div>
      ) : null}
      {phase === "marking" ? <p className={CARD} role="status">Marking your mock…</p> : null}
      {phase === "failed" ? (
        <div className="rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="text-sm text-almi-ink">{error}</p>
          <button type="button" onClick={() => void finish()} className={`mt-4 ${PRIMARY}`}>Try again</button>
        </div>
      ) : null}

      {phase === "marking" || phase === "failed" ? null : (
        <div key={`${idx}-${endsAt}`} className="space-y-6">
          {s.parts.map((p) => <Part key={p.id} p={p} answers={answers} set={set} locked={locked} recordings={recordings} onRecording={(id, url) => setRecordings((r) => ({ ...r, [id]: url }))} />)}
          {phase === "running" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-almi-text-muted">{last ? "This ends the mock and marks it." : "You cannot come back to this part."}</p>
              <button type="button" onClick={end} className={PRIMARY}>{last ? "Finish and mark" : `End this part: next, ${S[idx + 1].name}`}</button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Intro({ mock, phase, start, resume }: { mock: PackMockClient; phase: Phase; start: () => void; resume: () => void }) {
  const what = (p: PackPart) => p.kind === "quiz" ? `${p.items.length} questions` : p.kind === "listen" ? "one long conversation, played twice" : p.kind === "texts" ? `${p.texts.length} texts` : p.kind === "write" ? "one text to write" : `${p.tasks.length} speaking tasks`;
  const speaks = mock.sections.some((s) => s.parts.some((p) => p.kind === "speak"));
  const writes = mock.sections.some((s) => s.parts.some((p) => p.kind === "write"));
  return (
    <div className={CARD}>
      <ul className="space-y-3 text-sm text-almi-text">
        {mock.sections.map((x) => (
          <li key={x.code}>
            <b lang={NB}>{x.name}</b> · {x.minutes} minutes · {x.parts.map(what).join(", ")}.
            {x.notes.map((n) => <span key={n} className="block text-xs text-almi-text-muted">{n}</span>)}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-almi-text">
        {mock.sections.length > 1 ? "Each part has its own clock. " : ""}At 0:00 the part locks and what you answered is kept. The clock keeps running if you reload or leave; if it ran out while you were away, you choose whether to submit what you had or start that part again. Nothing is marked until the end.
      </p>
      {speaks || writes ? (
        <p className="mt-2 text-sm text-almi-text">
          {speaks ? "You speak aloud and can record yourself: the recording stays on this device. " : ""}AI feedback reads text{speaks ? ", so for speaking you write down (or let your browser write down) what you said; it does not judge your pronunciation" : ""}. It is an estimate, never an official result.
        </p>
      ) : null}
      {phase === "resume" ? (
        <div className="mt-5 rounded-xl border-2 border-almi-coral p-4" role="alert">
          <p className="text-sm font-semibold text-almi-ink">You have an unfinished attempt at this mock.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={resume} className={PRIMARY}>{RESUME_MOCK}</button>
            <button type="button" onClick={start} className={SECONDARY}>{START_NEW_MOCK}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={start} disabled={phase === "loading"} className={`mt-5 ${PRIMARY}`}>{phase === "loading" ? "Loading the clock…" : "Start"}</button>
      )}
    </div>
  );
}

/* ── one part while the clock runs ──────────────────────────────────────────────────────────────────────────────────── */
function Part({ p, answers, set, locked, recordings, onRecording }: { p: PackPart; answers: Answers; set: SetAnswer; locked: boolean; recordings: Record<string, string>; onRecording: (id: string, url: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  switch (p.kind) {
    case "quiz":
      return (
        <section className={CARD}>
          {p.items.map((q, i) => <Question key={q.id} n={i + 1} q={q} value={answers[q.id]} onPick={(v) => set(q.id, v)} locked={locked} busy={busy} setBusy={setBusy} />)}
        </section>
      );
    case "listen":
      return (
        <section className={CARD}>
          <p className={EYEBROW} lang={NB}>{p.title}</p>
          <p className="mt-1 text-base text-almi-ink" lang={NB}>{p.instruction}</p>
          <TwiceInARow src={p.audio} pause={p.pause} done={answers[`play:${p.id}`] === "2"} onDone={() => set(`play:${p.id}`, "2")} locked={locked} />
        </section>
      );
    case "texts":
      return (
        <section className={CARD}>
          {p.plan.length ? <ol className="mb-4 list-decimal space-y-1 pl-5 text-base text-almi-ink" lang={NB}>{p.plan.map((t) => <li key={t}>{t}</li>)}</ol> : null}
          {p.texts.map((t) => (
            <details key={t.id} open={p.plan.length > 0} className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-almi-ink" lang={NB}>{t.title}</summary>
              <p className={`mt-2 ${TEXT_BOX}`} lang={NB}>{t.body}</p>
            </details>
          ))}
          {p.plan.length ? (
            <label className="mt-4 block text-sm font-medium text-almi-ink">
              Your notes (key words, not full sentences). You keep them in the oral part.
              <textarea value={answers[`note:${p.id}`] ?? ""} onChange={(e) => set(`note:${p.id}`, e.target.value)} disabled={locked} rows={8} lang={NB} spellCheck={false} className={FIELD} />
            </label>
          ) : answers[`note:${p.id}`]?.trim() ? (
            <><p className="mt-4 text-xs font-semibold text-almi-text-muted">Your notes</p><p className={`mt-1 ${TEXT_BOX}`} lang={NB}>{answers[`note:${p.id}`]}</p></>
          ) : null}
        </section>
      );
    case "write": {
      const n = countWords(answers[p.id] ?? ""), picked = answers[`${p.id}|choice`];
      return (
        <section className={CARD}>
          <p className={EYEBROW} lang={NB}>{p.title}</p>
          <p className="mt-1 text-base text-almi-ink" lang={NB}>{p.prompt}</p>
          {p.choices?.map((c, i) => (
            <label key={c.id} className={`mt-2 flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 text-base text-almi-ink ${picked === c.id ? "border-almi-coral bg-almi-coral/10" : "border-almi-bg-peach"}`}>
              <input type="radio" name={`${p.id}-choice`} checked={picked === c.id} onChange={() => set(`${p.id}|choice`, c.id)} disabled={locked} className="h-4 w-4 shrink-0" />
              <span lang={NB}><b>{"AB"[i]}. </b>{c.text}</span>
            </label>
          ))}
          <label className="mt-3 block text-sm font-medium text-almi-ink">
            Your text
            <textarea value={answers[p.id] ?? ""} onChange={(e) => set(p.id, e.target.value)} disabled={locked} rows={14} lang={NB} spellCheck={false} className={FIELD} />
          </label>
          <span className="mt-1 block text-sm text-almi-text" aria-live="polite">
            <b className={n > p.max || (p.min && n && n < p.min) ? "text-almi-coral-text" : "text-almi-ink"}>{n} {n === 1 ? "word" : "words"}</b> · {p.min ? `${p.min}–${p.max} words asked` : `at most ${p.max} words`} (set by the exam)
          </span>
        </section>
      );
    }
    case "speak":
      return <Speaking tasks={p.tasks} answers={answers} set={set} locked={locked} recordings={recordings} onRecording={onRecording} />;
  }
}

function Question({ n, q, value, onPick, locked, busy, setBusy, mark }: { n: number; q: PackQuestion; value?: string; onPick?: (v: string) => void; locked: boolean; busy: string | null; setBusy: (v: string | null) => void; mark?: PackMark }) {
  const ring = (id: string) => (mark ? (id === mark.answer ? "border-almi-teal bg-almi-teal/10" : id === value ? "border-almi-coral" : "border-almi-bg-peach") : id === value ? "border-almi-coral bg-almi-coral/10" : "border-almi-bg-peach");
  const pictures = q.options.some((o) => o.picture);
  return (
    <fieldset className="mt-6 border-t border-almi-bg-peach pt-5 first:mt-0 first:border-0 first:pt-0">
      <legend className="sr-only">Question {n}</legend>
      <p className="text-base font-medium text-almi-ink" lang={NB}>{n}. {q.stem}</p>
      {q.audio ? <div className="mt-2"><Clip src={q.audio} busy={busy} setBusy={setBusy} locked={locked && !mark} label="Read aloud" /></div> : null}
      <div className={pictures ? "mt-3 grid gap-3 sm:grid-cols-3" : "mt-2 space-y-2"}>
        {q.options.map((o) => (
          <label key={o.id} className={`flex min-h-[44px] gap-3 rounded-xl border text-base text-almi-ink ${pictures ? "flex-col p-2" : "items-center px-4 py-2"} ${ring(o.id)} ${locked ? "" : "cursor-pointer hover:border-almi-coral"}`}>
            {o.picture ? (
              // eslint-disable-next-line @next/next/no-img-element -- small static SVG drawings, nothing to optimise
              <img src={o.picture} alt={o.text} className="w-full rounded-lg bg-white" />
            ) : null}
            <span className="flex items-center gap-3">
              <input type="radio" name={q.id} value={o.id} checked={value === o.id} onChange={() => onPick?.(o.id)} disabled={locked} className="h-4 w-4 shrink-0" />
              <span lang={NB}><b>{o.id}</b>{o.picture ? "" : `. ${o.text}`}</span>
            </span>
          </label>
        ))}
      </div>
      {mark ? (
        <div className="mt-2 text-sm text-almi-text">
          <p>{mark.ok ? "✓ Right" : value ? "✗ Not right" : "No answer"} · answer: <b>{mark.answer}</b></p>
          <p>{mark.reason}</p>
          {mark.evidence ? <p className="text-almi-text-muted" lang={NB}>«{mark.evidence}»</p> : null}
          {mark.source ? <p className="text-xs text-almi-text-muted">Source: <a href={mark.source.url} target="_blank" rel="noopener noreferrer" className="underline" lang={NB}>{mark.source.title}</a>, checked {mark.source.checked}</p> : null}
        </div>
      ) : null}
    </fieldset>
  );
}

/* ── sound ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
function Clip({ src, onPlay, onEnded, busy, setBusy, locked, label }: { src: string; onPlay?: () => void; onEnded?: () => void; busy: string | null; setBusy: (v: string | null) => void; locked: boolean; label: string }) {
  const el = useRef<HTMLAudioElement | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { if (locked) el.current?.pause(); }, [locked]);
  useEffect(() => { const a = el.current; return () => a?.pause(); }, []);
  const on = busy === src;
  async function play() {
    if (!el.current) return;
    setBad(false);
    setBusy(src);
    try { el.current.currentTime = 0; await el.current.play(); onPlay?.(); } catch { setBusy(null); setBad(true); }
  }
  return (
    <span className="inline-flex flex-col">
      <audio ref={el} src={src} preload="none" onEnded={() => { setBusy(null); onEnded?.(); }} onPause={() => setBusy(null)} />
      <button type="button" onClick={() => (on ? el.current?.pause() : void play())} disabled={locked || (Boolean(busy) && !on)} className={SECONDARY}>{on ? "■ Stop" : `▶ ${label}`}</button>
      {bad ? <span className="mt-1 text-xs text-almi-coral-text" role="alert">The sound did not start. Press play again.</span> : null}
    </span>
  );
}
/** The C1 conversation: twice in a row with the exam's pause, no controls. If a reload cuts it, it can be started again (the
 *  exam clock runs on). */
function TwiceInARow({ src, pause, done, onDone, locked }: { src: string; pause: number; done: boolean; onDone: () => void; locked: boolean }) {
  const el = useRef<HTMLAudioElement | null>(null);
  const round = useRef(0);
  const [at, setAt] = useState<number | "pause" | null>(null);
  const [wait, setWait] = useState(0);
  const [bad, setBad] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const clear = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };
  useEffect(() => { if (locked) { el.current?.pause(); clear(); } }, [locked]);
  useEffect(() => { const a = el.current; return () => { a?.pause(); clear(); }; }, []);
  async function play(n: number) {
    const a = el.current;
    if (!a) return;
    round.current = n;
    setBad(false);
    setAt(n);
    try { a.currentTime = 0; await a.play(); } catch { setAt(null); setBad(true); }
  }
  function ended() {
    if (round.current >= PLAYS_IN_A_ROW) { setAt(null); onDone(); return; }
    const until = Date.now() + pause * 1000;
    setAt("pause");
    setWait(pause);
    timer.current = setInterval(() => {
      const left = Math.ceil((until - Date.now()) / 1000);
      setWait(Math.max(0, left));
      if (left <= 0) { clear(); void play(round.current + 1); }
    }, 250);
  }
  return (
    <div className="mt-3">
      <audio ref={el} src={src} preload="none" onEnded={ended} />
      <button type="button" onClick={() => void play(1)} disabled={locked || done || at !== null} className={SECONDARY}>
        {at === "pause" ? `Pause: second time in ${wait} s` : at ? `Playing: time ${at} of 2` : done ? "Played twice" : "▶ Play the conversation (twice, no stopping)"}
      </button>
      {bad ? <p className="mt-1 text-xs text-almi-coral-text" role="alert">The sound did not start. It was not counted; press play again.</p> : null}
    </div>
  );
}

/* ── speaking ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
function Speaking({ tasks, answers, set, locked, recordings, onRecording }: { tasks: PackSpeakTask[]; answers: Answers; set: SetAnswer; locked: boolean; recordings: Record<string, string>; onRecording: (id: string, url: string) => void }) {
  const turnOf = (t: PackSpeakTask) => Number(answers[`turn:${t.id}`] ?? 0);
  const over = (id: string) => { const t = tasks.find((x) => x.id === id); return !t || turnOf(t) >= t.turns.length; };
  const firstOpen = tasks.findIndex((t) => turnOf(t) < t.turns.length);
  const [at, setAt] = useState(firstOpen < 0 ? tasks.length - 1 : firstOpen);
  const t = tasks[at], hidden = !t.after.every(over);
  return (
    <div className="space-y-4">
      {tasks.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Speaking tasks">
          {tasks.map((x, i) => (
            <button key={x.id} type="button" onClick={() => setAt(i)} disabled={locked} aria-current={i === at ? "step" : undefined} className={`h-11 w-11 rounded-full border text-sm font-semibold ${i === at ? "border-almi-coral bg-almi-coral text-almi-ink" : "border-almi-bg-peach text-almi-ink hover:border-almi-coral"}`}>{i + 1}</button>
          ))}
        </div>
      ) : null}
      {hidden ? (
        <section className={CARD}><p className={EYEBROW} lang={NB}>{t.title.split(" · ")[0]}</p><p className="mt-2 text-base text-almi-ink">As in the exam, you get this claim only after tasks 1 and 2. Finish those first.</p></section>
      ) : (
        <SpeakOne key={t.id} t={t} turn={turnOf(t)} setTurn={(n) => set(`turn:${t.id}`, String(n))} text={answers[t.id] ?? ""} setText={(v) => set(t.id, v)} locked={locked} recording={recordings[t.id]} onRecording={(u) => onRecording(t.id, u)} />
      )}
      {at < tasks.length - 1 ? <button type="button" onClick={() => setAt(at + 1)} disabled={locked} className={SECONDARY}>Next speaking task →</button> : null}
    </div>
  );
}
function Cue({ t }: { t: PackSpeakTask }) {
  return (
    <>
      <p className="mt-2 text-base font-medium text-almi-ink" lang={NB}>{t.prompt}</p>
      {t.picture ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static SVG drawings, nothing to optimise
        <img src={t.picture} alt="Bildet i oppgaven" className="mt-3 w-full max-w-xl rounded-xl border border-almi-bg-peach bg-white" />
      ) : null}
      {t.pictureText ? <p className={`mt-3 ${TEXT_BOX}`} lang={NB}>{t.pictureText}</p> : null}
    </>
  );
}
function SpeakOne({ t, turn, setTurn, text, setText, locked, recording, onRecording }: { t: PackSpeakTask; turn: number; setTurn: (n: number) => void; text: string; setText: (v: string) => void; locked: boolean; recording?: string; onRecording: (url: string) => void }) {
  const mic = useMicRecorder(600);
  const { recording: rec, state, stop } = mic;
  const [busy, setBusy] = useState<string | null>(null);
  const [played, setPlayed] = useState<Record<number, boolean>>({});
  const [run, setRun] = useState<{ kind: "prep" | "speak"; until: number } | null>(null);
  const [now, setNow] = useState(0);
  const [write, setWrite] = useState(false);
  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);
  const dictation = useDictation(useCallback((said: string) => { textRef.current = [textRef.current.trim(), said].filter(Boolean).join(" "); setText(textRef.current); }, [setText]));
  const give = useRef(onRecording);
  useEffect(() => { give.current = onRecording; }, [onRecording]);
  useEffect(() => { if (rec) give.current(URL.createObjectURL(rec.blob)); }, [rec]);
  const { stop: stopDictation } = dictation;
  useEffect(() => { if (state !== "recording") stopDictation(); }, [state, stopDictation]);
  useEffect(() => { if (locked && state === "recording") stop(); }, [locked, state, stop]);
  const cur = t.turns[turn];
  const speak = useCallback((seconds: number) => { beep(); setNow(Date.now()); setRun({ kind: "speak", until: Date.now() + seconds * 1000 }); }, []);
  useEffect(() => {
    if (!run) return;
    const id = setInterval(() => {
      setNow(Date.now());
      if (Date.now() < run.until) return;
      clearInterval(id);
      if (run.kind === "prep" && cur && !cur.audio) speak(cur.seconds);
      else beep();
    }, 250);
    return () => clearInterval(id);
  }, [cur, run, speak]);
  const left = run ? Math.max(0, Math.ceil((run.until - now) / 1000)) : null;
  const needsPrep = Boolean(cur?.prep) && !run && !played[turn];
  return (
    <section className={CARD}>
      <p className={EYEBROW} lang={NB}>{t.title}</p>
      {t.note ? <p className="mt-1 text-sm text-almi-text-muted">{t.note}</p> : null}
      <Cue t={t} />
      {t.promptAudio ? <div className="mt-3"><Clip src={t.promptAudio} busy={busy} setBusy={setBusy} locked={locked} label="Hear the task" /></div> : null}
      <div className="mt-4 rounded-xl bg-almi-bg p-4">
        {t.turns.length > 1 || turn >= t.turns.length ? <p className="text-sm font-medium text-almi-ink">{turn >= t.turns.length ? "This task is over." : `The other person speaks ${t.turns.length} times. Turn ${turn + 1} of ${t.turns.length}.`}</p> : null}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {needsPrep ? <button type="button" onClick={() => { setNow(Date.now()); setRun({ kind: "prep", until: Date.now() + cur.prep * 1000 }); }} disabled={locked} className={SECONDARY}>Prepare ({cur.prep >= 60 ? `${cur.prep / 60} min` : `${cur.prep} s`})</button> : null}
          {cur?.audio ? <Clip key={cur.audio} src={cur.audio} onPlay={() => { setRun(null); setPlayed((p) => ({ ...p, [turn]: true })); }} onEnded={() => speak(cur.seconds)} busy={busy} setBusy={setBusy} locked={locked} label={played[turn] ? "Hear it again" : "Hear the other person"} /> : null}
          {cur && !cur.audio && run?.kind !== "speak" ? <button type="button" onClick={() => speak(cur.seconds)} disabled={locked} className={SECONDARY}>Start speaking</button> : null}
          {run && left !== null ? <span role="timer" aria-label={run.kind === "prep" ? "Preparation time" : "Time for this answer"} className="font-mono text-lg font-semibold text-almi-ink">{run.kind === "prep" ? (left ? `Prepare · ${clock(left)}` : "Now press play") : left ? `Speak now · ${clock(left)}` : "Finish your sentence"}</span> : null}
          {cur && (run?.kind === "speak" || played[turn]) ? <button type="button" onClick={() => { setRun(null); setTurn(turn + 1); }} disabled={locked || Boolean(busy)} className={SECONDARY}>{turn + 1 < t.turns.length ? "I have answered: next" : "I have answered"}</button> : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {state === "recording"
          ? <button type="button" onClick={stop} className={SECONDARY}>■ Stop recording ({clock(mic.secondsLeft)} left)</button>
          : <button type="button" onClick={() => { void mic.start(); if (write) dictation.start(); }} disabled={locked || state === "requesting"} className={SECONDARY}>● {recording ? "Record this task again" : "Record yourself"}</button>}
        {recording && state !== "recording" ? <span className="text-xs text-almi-text-muted">Recorded. You can listen to it after the mock. It stays on this device and is gone if you reload.</span> : null}
      </div>
      {dictation.supported ? (
        <label className="mt-2 flex items-start gap-2 text-sm text-almi-text">
          <input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} disabled={locked || state === "recording"} className="mt-1 h-4 w-4 shrink-0" />
          <span>While I record, let my browser write down what I say. Your browser then sends the sound to its own speech service (Google in Chrome), not to us.</span>
        </label>
      ) : null}
      {mic.error ? <p className="mt-2 text-xs text-almi-coral-text" role="alert">{mic.error} You can go on without a recording.</p> : null}
      {dictation.error ? <p className="mt-2 text-xs text-almi-coral-text" role="alert">{dictation.error}</p> : null}
      <label className="mt-3 block text-sm font-medium text-almi-ink">
        What you said, for the AI feedback (you can also do this after the mock)
        <textarea value={text} onChange={(e) => setText(e.target.value)} disabled={locked} rows={4} lang={NB} spellCheck={false} className={FIELD} />
      </label>
    </section>
  );
}

/* ── the result ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
function Review({ mock, reveal, saved, answers: first, recordings }: { mock: PackMockClient; reveal: PackReveal; saved: boolean; answers: Answers; recordings: Record<string, string> }) {
  const marks = useMemo(() => new Map(reveal.marks.map((m) => [m.id, m])), [reveal]);
  const [answers, setAnswers] = useState(first);
  const [ai, setAi] = useState<Record<string, Ai>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const tasks = useMemo(() => gradables(mock, first), [first, mock]);
  const ready = (text: string | undefined) => gradableLength(text ?? "") >= MIN_GRADE_CHARS;
  const ask = useCallback(async (t: (typeof tasks)[number], text: string) => {
    setAi((a) => ({ ...a, [t.key]: { status: "waiting" } }));
    const r = await gradeProductive({ itemId: t.id, skill: t.skill, taskType: t.skill === "WRITING" ? "WRITING_PROMPT" : "SPEAKING_PROMPT", response: text });
    setAi((a) => ({ ...a, [t.key]: r }));
  }, []);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true; // once per finished mock, also when React runs effects twice
    const queue = tasks.filter((t) => t.id && gradableLength(first[t.key] ?? "") >= MIN_GRADE_CHARS);
    const work = async () => { for (let t = queue.shift(); t; t = queue.shift()) await ask(t, first[t.key]); };
    void Promise.all([work(), work()]);
  }, [ask, first, tasks]);

  const score = reveal.score;
  const feedback = (key: string) => {
    const t = tasks.find((x) => x.key === key)!, r = ai[key];
    if (!t.id) return <p className="mt-3 text-sm text-almi-text-muted">No task was chosen, so there is no AI feedback.</p>;
    return (
      <>
        {t.skill === "SPEAKING" && !r ? (
          <label className="mt-3 block text-sm font-medium text-almi-ink">
            Write down what you said to get AI feedback
            <textarea value={answers[key] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [key]: e.target.value }))} rows={4} lang={NB} spellCheck={false} className={FIELD} />
          </label>
        ) : <><p className="mt-3 text-xs font-semibold text-almi-text-muted">{t.skill === "WRITING" ? `Your text · ${countWords(answers[key] ?? "")} words` : "What you said"}</p><p className="mt-1 whitespace-pre-line text-sm text-almi-ink" lang={NB}>{answers[key]?.trim() || "—"}</p></>}
        {!r && ready(answers[key]) && !ready(first[key]) ? <button type="button" onClick={() => void ask(t, answers[key])} className={`mt-2 ${SECONDARY}`}>Get AI feedback</button> : null}
        {!r && !ready(answers[key]) ? <p className="mt-2 text-xs text-almi-text-muted">AI feedback needs at least {MIN_GRADE_CHARS} characters of real words.</p> : null}
        {r?.status === "waiting" ? <p className="mt-3 text-sm text-almi-text-muted" role="status">AI feedback is on its way…</p> : null}
        {r?.status === "unavailable" ? <p className="mt-3 text-sm text-almi-text-muted">AI feedback is not available right now. Compare your answer with the model below.</p> : null}
        {r?.status === "error" ? <p className="mt-3 text-sm text-almi-coral-text">AI feedback: {r.message} <button type="button" onClick={() => void ask(t, answers[key])} className="underline">Try again</button></p> : null}
        {r?.status === "graded" ? (
          <div className="mt-3 rounded-xl border border-almi-bg-peach p-4 text-sm text-almi-text">
            <p className="font-semibold text-almi-ink">AI estimate: {{ CLEAR: "on track", BORDERLINE: "borderline", BELOW: "below target" }[r.feedback.band]}</p>
            <p className="mt-1">{r.feedback.summary}</p>
            {r.feedback.strengths.length ? <p className="mt-2"><b>Strengths:</b> {r.feedback.strengths.join(" · ")}</p> : null}
            {r.feedback.improvements.length ? <p className="mt-2"><b>To improve:</b> {r.feedback.improvements.join(" · ")}</p> : null}
          </div>
        ) : null}
      </>
    );
  };
  const model = (id: string, name = "Model answer") => {
    const m = reveal.models[id];
    if (!m) return null;
    return (
      <details className="mt-3 rounded-xl border border-almi-bg-peach p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-almi-ink">{m.text || m.lines.length ? name : "What a good answer has"}</summary>
        {m.audio ? <audio controls preload="none" src={m.audio} className="mt-2 w-full max-w-md" /> : null}
        {m.text ? <p className="mt-2 whitespace-pre-line text-almi-ink" lang={NB}>{m.text}</p> : null}
        {m.lines.map((l, i) => (
          <div key={i} className="mt-3" lang={NB}>
            <p className={l.who === "Deg" ? "text-almi-ink" : "text-almi-text-muted"}><b>{l.who}:</b> {l.text}</p>
            {l.audio ? <audio controls preload="none" src={l.audio} className="mt-1 w-full max-w-sm" /> : null}
          </div>
        ))}
        <ul className="mt-3 list-disc pl-5 text-almi-text">{m.points.map((p) => <li key={p}>{p}</li>)}</ul>
        {m.note ? <p className="mt-2 text-almi-text-muted">{m.note}</p> : null}
      </details>
    );
  };
  const seen = new Set<string>();

  return (
    <div className="space-y-6">
      <section className={CARD}>
        <p className={EYEBROW}>Practice estimate · not an official result</p>
        {score ? (
          <>
            <h2 className="mt-1 text-2xl font-semibold text-almi-ink">{score.right} of {score.of}{mock.real ? " scored questions right" : " right"}</h2>
            {mock.real ? <p className="mt-2 text-sm text-almi-text">The real {mock.real.name} needs {mock.real.need} of {mock.real.scored}. {mock.trial} of the {mock.real.total} questions were trial questions that do not count; as in the real test, we do not say which.</p> : null}
          </>
        ) : <h2 className="mt-1 text-2xl font-semibold text-almi-ink">Your answers, the models and AI feedback</h2>}
        {mock.group === "c1" && !mock.label ? <p className="mt-2 text-sm text-almi-text">HK-dir gives only pass (C1) or fail. The AI estimates below are per task and do not add up to a result.</p> : null}
        <p className="mt-3 text-xs text-almi-text-muted">{saved ? "Your answers are saved in your account." : "Your answers could not be saved in your account. This page still shows everything."}</p>
      </section>

      {mock.sections.map((s) => (
        <div key={s.code} className="space-y-4">
          {mock.sections.length > 1 ? <h2 className="text-lg font-semibold text-almi-ink" lang={NB}>{s.name}</h2> : null}
          {s.parts.map((p) => {
            if (seen.has(p.id)) return null;
            seen.add(p.id);
            switch (p.kind) {
              case "quiz":
                return <section key={p.id} className={CARD}>{p.items.map((q, i) => <Question key={q.id} n={i + 1} q={q} value={answers[q.id]} locked busy={busy} setBusy={setBusy} mark={marks.get(q.id)} />)}</section>;
              case "listen":
                return (
                  <section key={p.id} className={CARD}>
                    <p className={EYEBROW} lang={NB}>{p.title}</p>
                    <audio controls preload="none" src={p.audio} className="mt-2 w-full max-w-md" />
                    <details className="mt-2 text-sm"><summary className="cursor-pointer font-semibold text-almi-ink">Transcript</summary>
                      <div className="mt-1 space-y-1 text-almi-text" lang={NB}>{(reveal.transcripts[p.id] ?? []).map((l, i) => <p key={i}><b>{l.who}:</b> {l.text}</p>)}</div>
                    </details>
                  </section>
                );
              case "texts":
                return (
                  <section key={p.id} className={CARD}>
                    {p.texts.map((t) => <details key={t.id} className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-almi-ink" lang={NB}>{t.title}</summary><p className={`mt-2 ${TEXT_BOX}`} lang={NB}>{t.body}</p></details>)}
                    {answers[`note:${p.id}`]?.trim() ? <><p className="mt-4 text-xs font-semibold text-almi-text-muted">Your notes</p><p className="mt-1 whitespace-pre-line text-sm text-almi-ink" lang={NB}>{answers[`note:${p.id}`]}</p></> : null}
                  </section>
                );
              case "write": {
                const picked = answers[`${p.id}|choice`];
                return (
                  <section key={p.id} className={CARD}>
                    <p className={EYEBROW} lang={NB}>{p.title}</p>
                    {p.choices ? <p className="mt-1 text-sm text-almi-text" lang={NB}>{p.choices.find((c) => c.id === picked)?.text ?? "Ingen oppgave valgt"}</p> : null}
                    {feedback(p.id)}
                    {p.choices ? p.choices.map((c, i) => <div key={c.id}>{model(c.id, `Model answer, task ${"AB"[i]}`)}</div>) : model(p.id)}
                  </section>
                );
              }
              case "speak":
                return p.tasks.map((t) => (
                  <section key={t.id} className={CARD}>
                    <p className={EYEBROW} lang={NB}>{t.title}</p>
                    <Cue t={t} />
                    {recordings[t.id] ? <><p className="mt-3 text-xs font-semibold text-almi-text-muted">Your recording</p><audio controls src={recordings[t.id]} className="mt-1 w-full max-w-md" /></> : null}
                    {feedback(t.id)}
                    {model(t.id)}
                  </section>
                ));
            }
          })}
        </div>
      ))}
      <a href="/mock" className={PRIMARY}>All mock tests</a>
    </div>
  );
}
