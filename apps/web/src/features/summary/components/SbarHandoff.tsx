import type { SbarHandoffProps } from "../types/summary.types";

interface SbarBlockProps {
  label: string;
  content: string;
}

function SbarBlock({ label, content }: SbarBlockProps) {
  return (
    <div className="space-y-2">
      <h2 className="text-[1.75rem] font-bold leading-tight text-gray-900 dark:text-gray-100">
        {label}
      </h2>
      <p className="text-[1.25rem] leading-relaxed text-gray-700 dark:text-gray-300">{content}</p>
    </div>
  );
}

export function SbarHandoff({
  situation,
  background,
  assessment,
  recommendation,
}: SbarHandoffProps) {
  return (
    <div className="mx-auto max-w-2xl space-y-8 overflow-y-auto">
      <h1 className="text-[1.75rem] font-bold text-gray-900 dark:text-gray-100">
        SBAR Verbal Handoff
      </h1>
      <SbarBlock label="Situation" content={situation} />
      <SbarBlock label="Background" content={background} />
      <SbarBlock label="Assessment" content={assessment} />
      <SbarBlock label="Recommendation" content={recommendation} />
    </div>
  );
}
