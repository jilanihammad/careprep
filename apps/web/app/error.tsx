"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // TODO: Replace with error reporting service (e.g. Sentry) in HIPAA bead (hq-uw2nm)
    reportError(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="max-w-md text-center">
        <h2 className="text-2xl font-bold">Something went wrong</h2>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          An unexpected error occurred. Please try again.
        </p>
        <button
          onClick={reset}
          className="mt-4 rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700 min-h-[2.75rem] min-w-[2.75rem]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
