// RR-398 · the AlmiWorld family footer (the same columns and links as almiworld.com), from the one generated kit
// (src/lib/almiworld-family.ts + src/components/almiworld/, made by almiworld-site/tools/make-family-kit.mjs). No eBooks, no old
// WordPress links. AlmiNorwegian's own links sit in one row under the columns.
import { AlmiWorldFooter } from "@/components/almiworld/AlmiWorldFooter";

export function GlobalFooter() {
  return (
    <AlmiWorldFooter
      own={[
        { label: "AlmiNorwegian", href: "/" },
        { label: "Practice", href: "/practice" },
        { label: "Mock tests", href: "/mock" },
        { label: "Which test do I need?", href: "/requirements/norway/which-test" },
        { label: "Fees and dates", href: "/exams/facts" },
        { label: "Pricing", href: "/pricing" },
      ]}
    />
  );
}
