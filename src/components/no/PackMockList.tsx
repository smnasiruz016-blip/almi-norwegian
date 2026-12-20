// RR-487 · a list of 2026 mocks (used on /mock, on an exam's practice page and on the Norskprøven C1 page).
import Link from "next/link";
import type { PackMock } from "@/lib/no/pack-2026";
import { sectionMinutes } from "@/lib/no/pack-shared";

export function PackMockList({ mocks }: { mocks: PackMock[] }) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {mocks.map(({ page: m }) => (
        <Link key={m.slug} href={`/mock/full/${m.slug}`} className="block rounded-2xl border border-almi-bg-peach bg-almi-paper p-4 transition hover:border-almi-coral">
          <p className="font-semibold text-almi-ink">{m.title}</p>
          {m.label ? <p className="mt-1 text-xs font-semibold text-almi-accent-text">{m.label}</p> : null}
          <p className="mt-1 text-sm text-almi-text">
            {m.sections.length > 1 ? `${m.sections.length} timed parts` : "One timed part"} · {sectionMinutes(m)} minutes
          </p>
        </Link>
      ))}
    </div>
  );
}
