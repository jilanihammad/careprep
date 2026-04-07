"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Stethoscope, Shield, Clock, BarChart3 } from "lucide-react";
import { getAccessToken } from "@/lib/api-client";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    if (getAccessToken()) {
      router.replace("/patients");
    }
  }, [router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[hsl(var(--background))] px-4">
      {/* Subtle top gradient */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[hsl(215_75%_42%/0.04)] via-transparent to-transparent dark:from-[hsl(215_75%_55%/0.06)]" />

      <div className="relative z-10 w-full max-w-lg text-center">
        {/* Logo mark */}
        <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-2xl bg-[hsl(var(--primary))] shadow-lg shadow-[hsl(var(--primary)/0.2)]">
          <Stethoscope className="h-10 w-10 text-white" />
        </div>

        <h1 className="font-heading text-4xl font-extrabold tracking-tight text-[hsl(var(--foreground))]">
          CarePrep
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-balance text-lg leading-relaxed text-[hsl(var(--muted-foreground))]">
          Structured pre-call preparation for skilled nursing facilities.
          Better calls, better outcomes.
        </p>

        <a
          href="/login"
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-8 py-3.5 text-sm font-semibold text-white shadow-md shadow-[hsl(var(--primary)/0.15)] transition-all hover:shadow-lg hover:shadow-[hsl(var(--primary)/0.2)] hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))] focus:ring-offset-2"
        >
          Sign in to CarePrep
        </a>

        {/* Feature pills */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[hsl(var(--muted-foreground))]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-1.5">
            <Shield className="h-3.5 w-3.5 text-clinical" />
            HIPAA Compliant
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-1.5">
            <Clock className="h-3.5 w-3.5 text-clinical" />
            SBAR Handoffs
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-1.5">
            <BarChart3 className="h-3.5 w-3.5 text-clinical" />
            Readiness Scoring
          </span>
        </div>
      </div>
    </main>
  );
}
