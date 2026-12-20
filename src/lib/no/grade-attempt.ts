// Server-authoritative grading for one practice/mock attempt.
//
// The client posts only an itemId + its response. The item — and its answer key — is
// re-loaded server-side by id (getItemById), so a client-supplied key is never trusted
// and the key never had to ship in the served payload.
//
// ── WHAT THIS REPLACED ──
// /api/no/submit used to destructure `answer`, `taskType`, `skill` and `maxPoints`
// straight off the request body and call gradeObjective(answer, response). A forged POST
// that supplied a key and a response agreeing with it scored 100% — the attacker never
// needed to know the real answer, because they wrote both halves. For MATCHING and CLOZE
// they controlled the denominator too, since maxPoints came from the posted key's own
// length. Every one of those fields is now derived from the loaded item and the body's
// copies are ignored; AttemptBody no longer has a place to put them.
//
// The item's correct answer is returned to the CALLER, which decides whether to disclose
// it: the practice route reveals it after scoring; the mock route withholds it. That
// practice-vs-mock split is decided by WHICH ROUTE runs, not by any client flag.

import { hasPaidAccess } from "@/lib/billing/plans";
import { hasPracticeAccess, lockedCopy } from "@/lib/billing/free-access";
import { prisma } from "@/lib/prisma";
import { gradeObjective } from "@/lib/no/grading";
import { getItemById } from "@/lib/no/items";
import { isMockItemId } from "@/lib/no/mocks";
import { isPackId } from "@/lib/no/pack-2026";
import { isObjectiveTask, isFreeSkill } from "@/lib/no/types";
import type { ObjectiveAnswer } from "@/lib/no/types";

type PaidUser = Parameters<typeof hasPaidAccess>[0] & { id: string };

/** Everything a client is allowed to say. Note what is ABSENT: no answer, no taskType,
 *  no skill, no maxPoints. Those are facts about the item, and the server owns them. */
export interface AttemptBody {
  itemId?: string;
  response?: unknown;
  selfScore?: number | string | null;
}

export type GradeOutcome =
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      points: number;
      maxPoints: number;
      correct: boolean;
      selfScore: number | string | null;
      /** The item's correct answer — callers reveal this ONLY on the practice path. */
      correctAnswer: ObjectiveAnswer | null;
    };

export async function gradeAttempt(body: AttemptBody, user: PaidUser): Promise<GradeOutcome> {
  const itemId = typeof body.itemId === "string" ? body.itemId : "";
  if (!itemId) return { ok: false, status: 400, error: "Missing itemId" };

  // RR-443: a mock question is marked only by /api/no/mock/submit, as part of its whole form (which reveals nothing
  // before Finish). A mock id posted here would be a per-question answer oracle, so it is refused.
  if (isMockItemId(itemId)) return { ok: false, status: 400, error: "This task belongs to a mock; finish the mock to see results." };
  if (isPackId(itemId)) return { ok: false, status: 400, error: "This task belongs to a mock; finish the mock to see results." }; // RR-487: the 2026 mocks, same rule

  // An id that resolves to nothing FAILS LOUDLY. Returning a 0/0 "ok" here would be the
  // same defect in a quieter coat: the caller could not tell a wrong answer from an
  // unknown item, and a typo'd id would read as a legitimately failed attempt.
  const item = getItemById(itemId);
  if (!item) return { ok: false, status: 404, error: "Unknown item" };

  const objective = isObjectiveTask(item.taskType);
  const productive = !objective || !isFreeSkill(item.skill);

  // Gate: productive / AI tasks require paid access (owner + comp bypass inside).
  // Derived from the LOADED item's skill and taskType — a client that claimed
  // skill:"READING" over a WRITING item used to walk straight through this.
  // RR-397: saving a productive answer with the learner's OWN rating uses no AI, so it is open to paid users and inside the
  // free 48 hours (no card). AI feedback has its own door (aiGate in /api/no/grade). Reading/Listening stay free, as before.
  // The full mock page stays paid only; its submit route shares this function.
  if (productive && !hasPracticeAccess(user)) {
    const c = lockedCopy(user);
    return { ok: false, status: 402, error: `${c.title}. ${c.line}` };
  }

  let points = 0;
  let maxPoints = 0;
  let correct = false;
  let readiness: string | null = null;
  const selfScore = body.selfScore ?? null;

  if (objective && item.answer) {
    // Graded against the SERVER-held key, not anything the client supplied.
    const graded = gradeObjective(item.answer, body.response);
    points = graded.points;
    maxPoints = graded.maxPoints;
    correct = maxPoints > 0 && points === maxPoints;
    readiness = correct ? "CLEAR" : "BELOW";
  } else {
    readiness = typeof selfScore === "string" ? selfScore : null;
  }

  // Persistence. itemId is a stable server id rather than a client token. RR-399 A1:
  // NorwegianAttempt.itemId is now a plain, indexed id with no foreign key (items are
  // served from JSON bundles; NorwegianItem is never filled), so this write saves the
  // learner's history. A database failure is logged loudly and never costs the learner
  // their result.
  try {
    await prisma.norwegianAttempt.create({
      data: {
        userId: user.id,
        itemId,
        status: objective ? "SCORED" : "EVALUATED",
        response: (body.response ?? { selfScore }) as object,
        points: objective ? points : null,
        maxPoints: objective ? maxPoints : null,
        readiness,
        submittedAt: new Date(),
      },
    });
  } catch (e) {
    console.error("[no/submit] ATTEMPT NOT SAVED", { userId: user.id, itemId, error: e instanceof Error ? e.message : String(e) });
  }

  return {
    ok: true,
    points,
    maxPoints,
    correct,
    selfScore,
    correctAnswer: objective ? item.answer : null,
  };
}
