// RR-443 · the old "full timed mock" lived here: 6 objective or 2 productive practice items per skill, no clock, writing
// and speaking self-rated. It was neither full-length nor timed, so it is retired. Its URL now points at the real mocks.
// RR-458: every exam has a timed mock now, so every exam points at its own (Statsborgerprøven → mock A).
import { permanentRedirect } from "next/navigation";

const TARGET: Record<string, string> = {
  statsborgerproven: "/mock/statsborgerproven-a",
  "norskprove-b1b2": "/mock/norskprove-b1b2",
  "norskprove-a1a2": "/mock/norskprove-a1a2",
  "norskprove-a2b1": "/mock/norskprove-a2b1",
  bergenstesten: "/mock/bergenstesten",
  samfunnskunnskapsproven: "/mock/samfunnskunnskapsproven",
};

export default async function RetiredMockPage({ params }: { params: Promise<{ exam: string }> }) {
  const { exam } = await params;
  permanentRedirect(TARGET[exam] ?? "/mock");
}
