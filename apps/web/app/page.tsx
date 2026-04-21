"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, Clock3, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import { getAccessToken } from "@/lib/api-client";

const TRUST_MARKERS = [
  "Purpose-built for skilled nursing workflows",
  "SBAR-ready summaries",
  "Secure multi-user access",
];

const METRICS = [
  { label: "handoff readiness", value: "structured" },
  { label: "clinical workflow", value: "fast" },
  { label: "prep experience", value: "clear" },
];

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    if (getAccessToken()) {
      router.replace("/patients");
    }
  }, [router]);

  return (
    <main className="relative min-h-screen overflow-hidden px-4 py-6 tablet:px-8 tablet:py-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,hsl(var(--primary)/0.18),transparent_28%),radial-gradient(circle_at_80%_20%,hsl(var(--accent)/0.16),transparent_22%),linear-gradient(180deg,hsl(var(--background))_0%,hsl(var(--hero-end))_100%)]" />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[1320px] flex-col justify-between">
        <header className="flex items-center justify-between rounded-full border border-[hsl(var(--border)/0.82)] bg-[hsl(var(--card)/0.68)] px-4 py-3 shadow-nav backdrop-blur-xl tablet:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl clinical-gradient shadow-glow">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="font-heading text-xl font-semibold text-[hsl(var(--foreground))]">
                CarePrep
              </p>
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-[hsl(var(--muted-foreground))]">
                clinical command
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-5 py-2.5 text-sm font-semibold text-[hsl(var(--foreground))] shadow-card transition-all hover:-translate-y-0.5"
          >
            Sign in
            <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        <section className="grid items-center gap-8 py-10 desktop:grid-cols-[minmax(0,1.1fr)_minmax(420px,0.9fr)] desktop:py-16">
          <div className="max-w-3xl">
            <span className="eyebrow">
              <Sparkles className="h-3.5 w-3.5" />
              Refined for real clinical work
            </span>
            <h1 className="mt-6 max-w-3xl text-5xl font-semibold leading-[0.95] text-balance text-[hsl(var(--foreground))] tablet:text-6xl desktop:text-7xl">
              Make every pre-call handoff feel prepared before the phone rings.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[hsl(var(--muted-foreground))] tablet:text-xl">
              CarePrep turns patient context, complaint signals, and checklist discipline into a
              polished handoff workflow that looks as professional as the teams using it.
            </p>

            <div className="mt-8 flex flex-col gap-3 tablet:flex-row">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(var(--clinical)))] px-7 py-3.5 text-sm font-semibold text-white shadow-glow transition-all hover:-translate-y-0.5"
              >
                Enter the workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <div className="inline-flex items-center justify-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.76)] px-5 py-3 text-sm text-[hsl(var(--muted-foreground))] shadow-card">
                <ShieldCheck className="h-4 w-4 text-[hsl(var(--clinical))]" />
                Secure access for facility teams
              </div>
            </div>

            <div className="mt-10 flex flex-wrap gap-3">
              {TRUST_MARKERS.map((marker) => (
                <span
                  key={marker}
                  className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.72)] px-4 py-2 text-sm font-medium text-[hsl(var(--foreground))] shadow-card"
                >
                  {marker}
                </span>
              ))}
            </div>
          </div>

          <div className="hero-panel relative overflow-hidden rounded-[2rem] p-6 tablet:p-8">
            <div className="pointer-events-none absolute -right-16 top-0 h-48 w-48 rounded-full bg-[hsl(var(--primary)/0.14)] blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-44 w-44 rounded-full bg-[hsl(var(--accent)/0.16)] blur-3xl" />

            <div className="relative">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-[hsl(var(--muted-foreground))]">
                    Workflow snapshot
                  </p>
                  <h2 className="mt-3 text-3xl font-semibold text-[hsl(var(--foreground))]">
                    Premium clarity, built for the nurse station.
                  </h2>
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-[1.4rem] bg-[hsl(var(--primary-soft))] text-[hsl(var(--primary))] shadow-card">
                  <Activity className="h-7 w-7" />
                </div>
              </div>

              <div className="mt-8 grid gap-4 tablet:grid-cols-3">
                {METRICS.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.82)] p-4 shadow-card"
                  >
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                      {item.label}
                    </p>
                    <p className="mt-3 font-heading text-2xl font-semibold capitalize text-[hsl(var(--foreground))]">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 rounded-[1.5rem] border border-[hsl(var(--border))] bg-[linear-gradient(180deg,hsl(var(--card)),hsl(var(--card-muted)))] p-5 shadow-card">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[hsl(var(--primary-soft))] text-[hsl(var(--primary))]">
                    <Clock3 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[hsl(var(--foreground))]">
                      From concern to SBAR summary
                    </p>
                    <p className="text-sm text-[hsl(var(--muted-foreground))]">
                      Search the roster, start prep, capture clinical details, and hand off with a
                      structured narrative.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
