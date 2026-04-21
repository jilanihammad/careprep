import { Bot, ShieldCheck, TriangleAlert } from "lucide-react";

interface AiTrustNoticeProps {
  title: string;
  description: string;
  tone: "healthy" | "fallback" | "disabled";
}

export function AiTrustNotice({ title, description, tone }: AiTrustNoticeProps) {
  const Icon =
    tone === "healthy" ? Bot : tone === "fallback" ? TriangleAlert : ShieldCheck;
  const toneStyles =
    tone === "healthy"
      ? "border-[hsl(var(--primary)/0.18)] bg-[hsl(var(--primary-soft)/0.24)]"
      : tone === "fallback"
        ? "border-[hsl(var(--warning)/0.24)] bg-[hsl(var(--warning)/0.12)]"
        : "border-[hsl(var(--border)/0.78)] bg-[hsl(var(--card)/0.72)]";

  return (
    <div
      aria-live="polite"
      className={`flex items-start gap-3 rounded-[1.25rem] border px-4 py-3 ${toneStyles}`}
    >
      <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-[hsl(var(--background)/0.72)]">
        <Icon className="h-4.5 w-4.5 text-[hsl(var(--foreground))]" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[hsl(var(--foreground))]">{title}</p>
        <p className="text-sm leading-6 text-[hsl(var(--muted-foreground))]">{description}</p>
      </div>
    </div>
  );
}
