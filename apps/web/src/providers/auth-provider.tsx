"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { apiClient, setTokens, clearTokens, getAccessToken } from "@/lib/api-client";

const IDLE_WARNING_MS = 29 * 60 * 1000; // 29 minutes
const IDLE_LOGOUT_MS = 30 * 60 * 1000; // 30 minutes

interface AuthUser {
  sub: string;
  role: string;
  fid: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  showIdleWarning: boolean;
  login: (email: string, password: string, facilityId: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  dismissIdleWarning: () => void;
}

type LoginResult = { success: true } | { requiresMfa: true; mfaToken: string } | { error: string };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showIdleWarning, setShowIdleWarning] = useState(false);

  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearIdleTimers = useCallback(() => {
    if (warningTimerRef.current) {
      clearTimeout(warningTimerRef.current);
      warningTimerRef.current = null;
    }
    if (logoutTimerRef.current) {
      clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = null;
    }
  }, []);

  const logout = useCallback(async () => {
    clearIdleTimers();
    setShowIdleWarning(false);
    try {
      await apiClient("/api/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken: "" }),
      });
    } catch {
      // Best effort
    }
    clearTokens();
    setUser(null);
  }, [clearIdleTimers]);

  const resetIdleTimers = useCallback(() => {
    clearIdleTimers();
    setShowIdleWarning(false);

    warningTimerRef.current = setTimeout(() => {
      setShowIdleWarning(true);
    }, IDLE_WARNING_MS);

    logoutTimerRef.current = setTimeout(() => {
      void logout();
    }, IDLE_LOGOUT_MS);
  }, [clearIdleTimers, logout]);

  const dismissIdleWarning = useCallback(() => {
    setShowIdleWarning(false);
    resetIdleTimers();
  }, [resetIdleTimers]);

  // Track user activity for idle detection
  useEffect(() => {
    if (!user) {
      clearIdleTimers();
      return;
    }

    const activityEvents = ["mousemove", "keydown", "touchstart", "click"] as const;

    const handleActivity = () => {
      resetIdleTimers();
    };

    for (const event of activityEvents) {
      window.addEventListener(event, handleActivity, { passive: true });
    }

    // Start timers immediately when user is authenticated
    resetIdleTimers();

    return () => {
      for (const event of activityEvents) {
        window.removeEventListener(event, handleActivity);
      }
      clearIdleTimers();
    };
  }, [user, resetIdleTimers, clearIdleTimers]);

  // On mount, check if we have a valid token (in-memory only)
  useEffect(() => {
    const token = getAccessToken();
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split(".")[1] ?? ""));
        setUser({ sub: payload.sub, role: payload.role, fid: payload.fid });
      } catch {
        clearTokens();
      }
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string, facilityId: string): Promise<LoginResult> => {
      try {
        const data = await apiClient<{
          accessToken?: string;
          refreshToken?: string;
          requiresMfa?: boolean;
          mfaToken?: string;
        }>("/api/v1/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password, facilityId }),
        });

        if (data.requiresMfa && data.mfaToken) {
          return { requiresMfa: true, mfaToken: data.mfaToken };
        }

        if (data.accessToken && data.refreshToken) {
          setTokens(data.accessToken, data.refreshToken);
          const payload = JSON.parse(atob(data.accessToken.split(".")[1] ?? ""));
          setUser({ sub: payload.sub, role: payload.role, fid: payload.fid });
          return { success: true };
        }

        return { error: "Unexpected response" };
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Login failed" };
      }
    },
    [],
  );

  return (
    <AuthContext.Provider
      value={{ user, isLoading, showIdleWarning, login, logout, dismissIdleWarning }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
