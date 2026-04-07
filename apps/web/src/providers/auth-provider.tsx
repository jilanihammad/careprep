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
import {
  apiClient,
  setTokens,
  clearTokens,
  getAccessToken,
  getRefreshToken,
} from "@/lib/api-client";

const IDLE_WARNING_MS = 29 * 60 * 1000; // 29 minutes
const IDLE_LOGOUT_MS = 30 * 60 * 1000; // 30 minutes
const ACTIVITY_THROTTLE_MS = 30 * 1000; // 30 seconds

interface AuthUser {
  sub: string;
  role: string;
  fid: string;
  fname?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  showIdleWarning: boolean;
  login: (email: string, password: string, facilityId: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  dismissIdleWarning: () => void;
  /** Register a callback to run before logout (e.g., flush unsaved data). */
  onBeforeLogout: (callback: () => Promise<void> | void) => () => void;
}

type LoginResult = { success: true } | { requiresMfa: true; mfaToken: string } | { error: string };

const AuthContext = createContext<AuthContextValue | null>(null);

function parseJwtPayload(token: string): AuthUser | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1] ?? ""));
    return { sub: payload.sub, role: payload.role, fid: payload.fid, fname: payload.fname };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showIdleWarning, setShowIdleWarning] = useState(false);

  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const throttleRef = useRef<boolean>(false);
  const beforeLogoutCallbacksRef = useRef<Set<() => Promise<void> | void>>(new Set());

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

    // Run before-logout callbacks (e.g., flush unsaved checklist data)
    for (const cb of beforeLogoutCallbacksRef.current) {
      try { await cb(); } catch { /* best effort */ }
    }

    // Revoke refresh token server-side
    const rt = getRefreshToken();
    if (rt) {
      try {
        await apiClient("/api/v1/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken: rt }),
        });
      } catch {
        // Best effort
      }
    }
    clearTokens();
    setUser(null);
  }, [clearIdleTimers]);

  const resetIdleTimers = useCallback(() => {
    clearIdleTimers();
    setShowIdleWarning(false);
    lastActivityRef.current = Date.now();

    warningTimerRef.current = setTimeout(() => {
      setShowIdleWarning(true);
    }, IDLE_WARNING_MS);

    logoutTimerRef.current = setTimeout(() => {
      void logout();
    }, IDLE_LOGOUT_MS);
  }, [clearIdleTimers, logout]);

  const dismissIdleWarning = useCallback(async () => {
    setShowIdleWarning(false);
    // Refresh the token since it's likely expired at 29+ minutes
    const rt = getRefreshToken();
    if (rt) {
      try {
        const data = await apiClient<{ accessToken: string; refreshToken: string }>(
          "/api/v1/auth/refresh",
          { method: "POST", body: JSON.stringify({ refreshToken: rt }) },
        );
        setTokens(data.accessToken, data.refreshToken);
      } catch {
        // If refresh fails, logout
        void logout();
        return;
      }
    }
    resetIdleTimers();
  }, [resetIdleTimers, logout]);

  // Track user activity with throttle
  useEffect(() => {
    if (!user) {
      clearIdleTimers();
      return;
    }

    const activityEvents = ["mousemove", "keydown", "touchstart", "click"] as const;

    const handleActivity = () => {
      if (throttleRef.current) return;
      throttleRef.current = true;
      setTimeout(() => { throttleRef.current = false; }, ACTIVITY_THROTTLE_MS);
      resetIdleTimers();
    };

    for (const event of activityEvents) {
      window.addEventListener(event, handleActivity, { passive: true });
    }

    resetIdleTimers();

    return () => {
      for (const event of activityEvents) {
        window.removeEventListener(event, handleActivity);
      }
      clearIdleTimers();
    };
  }, [user, resetIdleTimers, clearIdleTimers]);

  // Visibility change heartbeat — handles iPad sleep/wake
  useEffect(() => {
    if (!user) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      const elapsed = Date.now() - lastActivityRef.current;

      if (elapsed >= IDLE_LOGOUT_MS) {
        void logout();
      } else if (elapsed >= IDLE_WARNING_MS) {
        setShowIdleWarning(true);
        // Adjust logout timer for remaining time
        clearIdleTimers();
        const remaining = IDLE_LOGOUT_MS - elapsed;
        logoutTimerRef.current = setTimeout(() => void logout(), remaining);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [user, logout, clearIdleTimers]);

  // On mount: try to hydrate session from sessionStorage refresh token
  useEffect(() => {
    async function hydrate() {
      // First check in-memory token
      const token = getAccessToken();
      if (token) {
        const parsed = parseJwtPayload(token);
        if (parsed) {
          setUser(parsed);
          setIsLoading(false);
          return;
        }
      }

      // No in-memory token — try refresh from sessionStorage
      const rt = getRefreshToken();
      if (rt) {
        try {
          const data = await apiClient<{ accessToken: string; refreshToken: string }>(
            "/api/v1/auth/refresh",
            { method: "POST", body: JSON.stringify({ refreshToken: rt }) },
          );
          setTokens(data.accessToken, data.refreshToken);
          const parsed = parseJwtPayload(data.accessToken);
          if (parsed) {
            setUser(parsed);
            setIsLoading(false);
            return;
          }
        } catch {
          clearTokens();
        }
      }

      setIsLoading(false);
    }

    void hydrate();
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
          const parsed = parseJwtPayload(data.accessToken);
          if (parsed) setUser(parsed);
          return { success: true };
        }

        return { error: "Unexpected response" };
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Login failed" };
      }
    },
    [],
  );

  const onBeforeLogout = useCallback((callback: () => Promise<void> | void) => {
    beforeLogoutCallbacksRef.current.add(callback);
    return () => { beforeLogoutCallbacksRef.current.delete(callback); };
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, showIdleWarning, login, logout, dismissIdleWarning, onBeforeLogout }}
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
