"use client";

import { useState, useRef, useCallback, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiClient, setTokens } from "@/lib/api-client";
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

export default function MfaPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const handleCodeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCode(value);

    // Auto-submit when the user enters exactly 6 digits.
    if (/^\d{6}$/.test(value) && formRef.current) {
      formRef.current.requestSubmit();
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const mfaToken = sessionStorage.getItem("mfaToken");
    if (!mfaToken) {
      setError("MFA session expired. Please login again.");
      setLoading(false);
      return;
    }

    try {
      const isBackupCode = !/^\d{6}$/.test(code);
      const body = isBackupCode ? { mfaToken, backupCode: code } : { mfaToken, code };

      const data = await apiClient<{ accessToken: string; refreshToken: string }>(
        "/api/v1/auth/mfa/verify",
        { method: "POST", body: JSON.stringify(body) },
      );

      setTokens(data.accessToken, data.refreshToken);
      sessionStorage.removeItem("mfaToken");
      router.push("/patients");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4 dark:bg-gray-950">
      <Card className="w-full max-w-sm">
        <form ref={formRef} onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle>Two-Factor Authentication</CardTitle>
            <CardDescription>
              Enter the 6-digit code from your authenticator app, or use a backup code.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {error && (
              <Alert variant="error" onDismiss={() => setError("")}>
                {error}
              </Alert>
            )}

            <Input
              label="Code"
              id="code"
              type="text"
              required
              value={code}
              onChange={handleCodeChange}
              placeholder="123456 or backup code"
              autoComplete="one-time-code"
              className="text-center text-lg tracking-widest"
            />
          </CardContent>

          <CardFooter>
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Verifying..." : "Verify"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
