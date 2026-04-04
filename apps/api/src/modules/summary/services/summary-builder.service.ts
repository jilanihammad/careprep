/**
 * Summary builder — assembles a structured pre-call summary from responses.
 * Pure data transformation, no LLM calls.
 */

interface ResponseAnswers {
  answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

interface SectionSummary {
  title: string;
  items: string[];
}

/**
 * Build a structured text summary from session responses.
 * Groups answers by section prefix and formats them for display.
 */
export function buildSummaryFromResponses(
  chiefComplaint: string,
  responses: ResponseAnswers,
): string {
  const sections = groupBySection(responses);
  const lines: string[] = [];

  lines.push(`Pre-Call Assessment Summary`);
  lines.push(`Chief Complaint: ${chiefComplaint}`);
  lines.push("");

  for (const section of sections) {
    lines.push(`## ${section.title}`);
    for (const item of section.items) {
      lines.push(`- ${item}`);
    }
    lines.push("");
  }

  const answeredCount = Object.values(responses.answers).filter(
    (a) => a.value != null && !a.skipped,
  ).length;
  lines.push(`Total responses: ${answeredCount}`);

  return lines.join("\n").trim();
}

function groupBySection(responses: ResponseAnswers): SectionSummary[] {
  const groups = new Map<string, string[]>();

  for (const [key, answer] of Object.entries(responses.answers)) {
    if (answer.value == null || answer.skipped) continue;

    const parts = key.split("_");
    const section = parts[0] ? capitalize(parts[0]) : "Other";
    const label = parts.slice(1).join(" ") || key;

    if (!groups.has(section)) groups.set(section, []);
    groups.get(section)!.push(`${capitalize(label)}: ${String(answer.value)}`);
  }

  return Array.from(groups.entries()).map(([title, items]) => ({ title, items }));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
