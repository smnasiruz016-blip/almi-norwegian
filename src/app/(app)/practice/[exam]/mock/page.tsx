// RR-443 · the old "full timed mock" lived here: 6 objective or 2 productive practice items per skill, no clock, writing
// and speaking self-rated. It was neither full-length nor timed, so it is retired. Its URL now points at the real mocks:
// Statsborgerprøven → mock A, Norskprøven B1–B2 → the written mock; every other exam → the list of mocks (there is no
// timed mock for it, and the page no longer claims one).
import { permanentRedirect } from "next/navigation";

const TARGET: Record<string, string> = {
  statsborgerproven: "/mock/statsborgerproven-a",
  "norskprove-b1b2": "/mock/norskprove-b1b2",
};

export default async function RetiredMockPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam } = await params;
  permanentRedirect(TARGET[exam] ?? "/mock");
}
