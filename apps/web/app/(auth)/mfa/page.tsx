"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiClient, setTokens } from "@/lib/api-client";

export default function MfaPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-lg bg-white p-8 shadow"
      >
        <h1 className="text-2xl font-bold text-gray-900">Two-Factor Authentication</h1>
        <p className="text-sm text-gray-600">
          Enter the 6-digit code from your authenticator app, or use a backup code.
        </p>

        {error && <div className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        <div>
          <label htmlFor="code" className="block text-sm font-medium text-gray-700">
            Code
          </label>
          <input
            id="code"
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="123456 or backup code"
            autoComplete="one-time-code"
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-center text-lg tracking-widest shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "Verifying..." : "Verify"}
        </button>
      </form>
    </main>
  );
}
