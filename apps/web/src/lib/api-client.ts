import { handleMockApi } from "@/lib/mock-api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

/** In-memory access token (HIPAA: never localStorage) */
let accessToken: string | null = null;

/** Refresh mutex to prevent concurrent refresh races */
let refreshPromise: Promise<boolean> | null = null;

const SESSION_COOKIE = "careprep_session";
const REFRESH_KEY = "careprep_rt";

function setSessionCookie(role: string) {
  // Store only the role in the cookie for middleware admin-route checking.
  // No JWT, no user ID, no facility ID — just the role string.
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SESSION_COOKIE}=${role}; path=/; SameSite=Strict${secure}`;
}

function clearSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export function setTokens(access: string, refresh: string) {
  accessToken = access;
  sessionStorage.setItem(REFRESH_KEY, refresh);
  // Extract role from JWT for the cookie (no full JWT in cookie — HIPAA)
  try {
    const payload = JSON.parse(atob(access.split(".")[1] ?? "")) as { role?: string };
    setSessionCookie(payload.role ?? "NURSE");
  } catch {
    setSessionCookie("NURSE");
  }
}

export function clearTokens() {
  accessToken = null;
  sessionStorage.removeItem(REFRESH_KEY);
  clearSessionCookie();
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(REFRESH_KEY);
}

async function refreshTokens(): Promise<boolean> {
  // Mutex: if a refresh is already in-flight, wait for it
  if (refreshPromise) return refreshPromise;

  const rt = getRefreshToken();
  if (!rt) return false;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: rt }),
      });

      if (!res.ok) return false;

      const data = (await res.json()) as { accessToken: string; refreshToken: string };
      setTokens(data.accessToken, data.refreshToken);
      return true;
    } catch {
      const mock = await handleMockApi<{ accessToken: string; refreshToken: string }>(
        "/api/v1/auth/refresh",
        {
          method: "POST",
          body: JSON.stringify({ refreshToken: rt }),
        },
      );
      if (!mock?.body || mock.status >= 400) return false;
      setTokens(mock.body.accessToken, mock.body.refreshToken);
      return true;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Fetch wrapper with JWT injection and 401 -> refresh -> retry.
 */
export async function apiClient<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${path}`;
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch {
    const mock = await handleMockApi<T>(path, { ...init, headers });
    if (mock) {
      if (mock.status >= 400) {
        const message =
          (mock.body as { message?: string } | undefined)?.message ?? "Request failed";
        throw new ApiClientError(mock.status, message);
      }
      return mock.body as T;
    }
    throw new ApiClientError(503, "Request failed");
  }

  // If 401, try refreshing and retry once
  if (res.status === 401) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      headers.set("Authorization", `Bearer ${accessToken}`);
      res = await fetch(url, { ...init, headers });
    }
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Request failed" }));
    throw new ApiClientError(
      res.status,
      (error as { message?: string }).message ?? "Request failed",
    );
  }

  // Handle 204 No Content
  if (res.status === 204) return undefined as T;

  return res.json() as Promise<T>;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}
