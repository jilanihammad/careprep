"use client";

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import { apiClient, setTokens, clearTokens, getAccessToken } from "@/lib/api-client";

interface AuthUser {
  sub: string;
  role: string;
  fid: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string, facilityId: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
}

type LoginResult = { success: true } | { requiresMfa: true; mfaToken: string } | { error: string };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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

  const logout = useCallback(async () => {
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
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
