"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Tiered error boundary:
 *
 * 1. Auth errors (message contains "auth" or status 401) -> "Session expired" + re-login.
 * 2. Errors with a `digest` (Next.js server errors)     -> "Try again" (retry).
 * 3. Everything else                                     -> "Reload page".
 *
 * All action buttons meet the 44 px minimum touch-target requirement.
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In production you would send this to your error-tracking service.
    console.error("ErrorBoundary caught:", error, info);
  }

  private isAuthError(error: Error): boolean {
    if (/auth/i.test(error.message)) return true;
    if ("status" in error && (error as Error & { status?: number }).status === 401) return true;
    return false;
  }

  private hasDigest(error: Error): boolean {
    return "digest" in error && typeof (error as Error & { digest?: string }).digest === "string";
  }

  private handleReLogin = () => {
    window.location.href = "/login";
  };

  private handleRetry = () => {
    this.setState({ error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;

    if (!error) return this.props.children;

    // --- Auth / 401 ---
    if (this.isAuthError(error)) {
      return (
        <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 p-6 text-center">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Session expired
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Your session has expired. Please log in again.
          </p>
          <Button onClick={this.handleReLogin} className="min-h-[2.75rem] min-w-[2.75rem]">
            Log in
          </Button>
        </div>
      );
    }

    // --- Recoverable server error (has digest) ---
    if (this.hasDigest(error)) {
      return (
        <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 p-6 text-center">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Something went wrong
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            An unexpected error occurred. You can try again.
          </p>
          <Button onClick={this.handleRetry} className="min-h-[2.75rem] min-w-[2.75rem]">
            Try again
          </Button>
        </div>
      );
    }

    // --- Fallback ---
    return (
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 p-6 text-center">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Something went wrong
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          An unexpected error occurred. Please reload the page.
        </p>
        <Button onClick={this.handleReload} className="min-h-[2.75rem] min-w-[2.75rem]">
          Reload page
        </Button>
      </div>
    );
  }
}
