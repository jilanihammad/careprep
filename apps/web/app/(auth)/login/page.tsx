"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, ShieldCheck, Stethoscope } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

const LOGIN_NOTES = [
  "Role-aware dashboard access",
  "Protected facility sessions",
  "SBAR-ready workflow continuity",
];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await login(email, password, facilityId);
    setLoading(false);

    if ("requiresMfa" in result) {
      sessionStorage.setItem("mfaToken", result.mfaToken);
      router.push("/mfa");
      return;
    }

    if ("error" in result) {
      setError(result.error);
      return;
    }

    router.push("/patients");
  }

  return (
    <main className="relative min-h-screen overflow-hidden px-4 py-6 tablet:px-8 tablet:py-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,hsl(var(--primary)/0.2),transparent_28%),radial-gradient(circle_at_82%_12%,hsl(var(--accent)/0.18),transparent_22%),linear-gradient(180deg,hsl(var(--background))_0%,hsl(var(--hero-end))_100%)]" />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[1340px] flex-col">
        <header className="flex items-center justify-between rounded-full border border-[hsl(var(--border)/0.82)] bg-[hsl(var(--card)/0.7)] px-4 py-3 shadow-nav backdrop-blur-xl tablet:px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl clinical-gradient shadow-glow">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="font-heading text-xl font-semibold text-[hsl(var(--foreground))]">
                CarePrep
              </p>
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-[hsl(var(--muted-foreground))]">
                secure sign in
              </p>
            </div>
          </Link>

          <div className="hidden items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 py-2 text-sm font-medium text-[hsl(var(--muted-foreground))] shadow-card tablet:inline-flex">
            <ShieldCheck className="h-4 w-4 text-[hsl(var(--clinical))]" />
            Protected clinical workspace
          </div>
        </header>

        <section className="grid flex-1 items-center gap-8 py-10 desktop:grid-cols-[minmax(0,1fr)_480px] desktop:py-14">
          <div className="hero-panel relative overflow-hidden rounded-[2rem] p-6 tablet:p-8 desktop:p-10">
            <div className="pointer-events-none absolute -right-12 top-0 h-40 w-40 rounded-full bg-[hsl(var(--primary)/0.12)] blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-40 w-40 rounded-full bg-[hsl(var(--accent)/0.14)] blur-3xl" />

            <div className="relative max-w-2xl">
              <span className="eyebrow">
                <LockKeyhole className="h-3.5 w-3.5" />
                Facility access
              </span>
              <h1 className="mt-6 max-w-xl text-5xl font-semibold leading-[0.96] text-balance text-[hsl(var(--foreground))] tablet:text-6xl">
                A calmer, sharper front door for clinical prep.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-[hsl(var(--muted-foreground))]">
                Sign into a workspace designed to reduce friction at the start of every handoff,
                while keeping the experience polished enough for leadership and practical enough for
                the floor.
              </p>

              <div className="mt-8 grid gap-3 tablet:grid-cols-3">
                {LOGIN_NOTES.map((note) => (
                  <div
                    key={note}
                    className="rounded-[1.4rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.78)] p-4 shadow-card"
                  >
                    <p className="text-sm font-semibold text-[hsl(var(--foreground))]">{note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <Card className="overflow-hidden">
            <form onSubmit={handleSubmit}>
              <CardHeader className="pb-4">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[1.2rem] bg-[hsl(var(--primary-soft))] text-[hsl(var(--primary))] shadow-card">
                  <Stethoscope className="h-6 w-6" />
                </div>
                <CardTitle className="text-3xl">Sign in</CardTitle>
                <CardDescription className="max-w-sm text-sm leading-6">
                  Enter your facility credentials to continue into the CarePrep workspace.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {error && (
                  <Alert variant="error" onDismiss={() => setError("")}>
                    {error}
                  </Alert>
                )}

                <Input
                  label="Email"
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="nurse@facility.careprep.dev"
                />

                <Input
                  label="Password"
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                />

                <Input
                  label="Facility"
                  id="facilityId"
                  type="text"
                  required
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  placeholder="e.g., Sunrise Senior Living"
                />
              </CardContent>

              <CardFooter className="flex-col items-stretch gap-3">
                <Button type="submit" disabled={loading} className="w-full gap-2">
                  {loading ? "Signing in..." : "Enter CarePrep"}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </Button>
                <p className="text-center text-xs text-[hsl(var(--muted-foreground))]">
                  Need help? Contact your facility administrator.
                </p>
              </CardFooter>
            </form>
          </Card>
        </section>
      </div>
    </main>
  );
}
