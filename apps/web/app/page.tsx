"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getAccessToken } from "@/lib/api-client";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    // Redirect authenticated users to the patient list
    if (getAccessToken()) {
      router.replace("/patients");
    }
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold">CarePrep</h1>
        <p className="mt-4 text-lg text-gray-600 dark:text-gray-400">
          Clinical pre-call preparation platform
        </p>
        <a
          href="/login"
          className="mt-6 inline-block rounded-md bg-blue-600 px-6 py-3 text-sm font-medium text-white hover:bg-blue-700"
        >
          Sign in
        </a>
      </div>
    </main>
  );
}
