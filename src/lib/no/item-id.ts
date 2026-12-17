// RR-443 · the item id, on its own so src/lib/no/mocks.ts can name its items without importing items.ts (which imports
// the mocks back: getItemById() also finds a mock task). The function and its value are unchanged from items.ts, where the
// reasoning for a content hash (and not a title tuple) is written down; items.ts re-exports it.
import crypto from "crypto";

export function stableItemId(it: { exam: string; skill: string; taskType: string; title: string; prompt: string; payload: unknown }): string {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        exam: it.exam,
        skill: it.skill,
        taskType: it.taskType,
        title: it.title,
        prompt: it.prompt,
        payload: it.payload,
      }),
    )
    .digest("hex")
    .slice(0, 16);
}
