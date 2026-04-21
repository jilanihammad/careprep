import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { ChecklistQuestion } from "./ChecklistQuestion";
import type { ChecklistSectionProps } from "../types/checklist.types";

export function ChecklistSection({
  id,
  title,
  description,
  defaultOpen = true,
  questions,
}: ChecklistSectionProps) {
  return (
    <Accordion type="single" collapsible defaultValue={defaultOpen ? id : undefined}>
      <AccordionItem value={id}>
        <AccordionTrigger className="text-base font-semibold">{title}</AccordionTrigger>
        <AccordionContent>
          {description ? (
            <p className="mb-3 text-sm text-[hsl(var(--muted-foreground))]">{description}</p>
          ) : null}
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {questions.map((q) => (
              <ChecklistQuestion key={q.id} {...q} />
            ))}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
