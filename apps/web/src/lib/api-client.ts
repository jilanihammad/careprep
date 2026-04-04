const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

interface TokenStore {
  accessToken: string | null;
  refreshToken: string | null;
}

/** In-memory token storage (HIPAA: never localStorage) */
const tokens: TokenStore = {
  accessToken: null,
  refreshToken: null,
};

export function setTokens(access: string, refresh: string) {
  tokens.accessToken = access;
  tokens.refreshToken = refresh;
}

export function clearTokens() {
  tokens.accessToken = null;
  tokens.refreshToken = null;
}

export function getAccessToken(): string | null {
  return tokens.accessToken;
}

async function refreshTokens(): Promise<boolean> {
  if (!tokens.refreshToken) return false;

  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });

    if (!res.ok) return false;

    const data = (await res.json()) as { accessToken: string; refreshToken: string };
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

/**
 * Fetch wrapper with JWT injection and 401 -> refresh -> retry.
 */
export async function apiClient<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${path}`;
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");

  if (tokens.accessToken) {
    headers.set("Authorization", `Bearer ${tokens.accessToken}`);
  }

  let res = await fetch(url, { ...init, headers });

  // If 401, try refreshing and retry once
  if (res.status === 401 && tokens.refreshToken) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      headers.set("Authorization", `Bearer ${tokens.accessToken}`);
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
