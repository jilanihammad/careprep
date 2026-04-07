"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Stethoscope } from "lucide-react";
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
    <main className="flex min-h-screen items-center justify-center bg-[hsl(var(--background))] p-4">
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[hsl(215_75%_42%/0.04)] via-transparent to-transparent dark:from-[hsl(215_75%_55%/0.06)]" />

      <div className="relative z-10 w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[hsl(var(--primary))] shadow-md shadow-[hsl(var(--primary)/0.15)]">
            <Stethoscope className="h-5 w-5 text-white" />
          </div>
          <span className="font-heading text-xl font-bold text-[hsl(var(--foreground))]">
            CarePrep
          </span>
        </div>

        <Card className="shadow-card">
          <form onSubmit={handleSubmit}>
            <CardHeader>
              <CardTitle className="font-heading">Sign in</CardTitle>
              <CardDescription>Enter your credentials to access the platform</CardDescription>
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

            <CardFooter>
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Signing in..." : "Sign in"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </main>
  );
}
