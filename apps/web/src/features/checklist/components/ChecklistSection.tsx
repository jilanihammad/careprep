import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { ChecklistQuestion } from "./ChecklistQuestion";
import type { ChecklistSectionProps } from "../types/checklist.types";

export function ChecklistSection({ id, title, questions }: ChecklistSectionProps) {
  return (
    <Accordion type="single" collapsible defaultValue={id}>
      <AccordionItem value={id}>
        <AccordionTrigger className="text-base font-semibold">{title}</AccordionTrigger>
        <AccordionContent>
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
