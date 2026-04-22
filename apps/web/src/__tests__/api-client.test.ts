import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClientError } from "@/lib/api-client";

const handleMockApi = vi.fn();

vi.mock("@/lib/mock-api", () => ({
  handleMockApi: (...args: Parameters<typeof handleMockApi>) => handleMockApi(...args),
}));

import { apiClient, clearTokens, setTokens } from "@/lib/api-client";

describe("apiClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    handleMockApi.mockReset();
    clearTokens();
  });

  it("uses mock fallback when the backend is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
    handleMockApi.mockResolvedValue({
      status: 200,
      body: [{ id: "session-2" }],
    });

    const result = await apiClient<Array<{ id: string }>>("/api/v1/sessions?status=completed");

    expect(result).toEqual([{ id: "session-2" }]);
    expect(handleMockApi).toHaveBeenCalledTimes(1);
  });

  it("does not replace real backend errors with mock data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Missing or invalid Authorization header" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    handleMockApi.mockResolvedValue({
      status: 200,
      body: [{ id: "session-2" }],
    });
    setTokens("header.eyJyb2xlIjoiTlVSU0UifQ.signature", "refresh-token");

    await expect(apiClient("/api/v1/sessions?status=completed")).rejects.toMatchObject({
      name: "ApiClientError",
      status: 401,
      message: "Missing or invalid Authorization header",
    } satisfies Partial<ApiClientError>);

    expect(handleMockApi).not.toHaveBeenCalled();
  });
});
