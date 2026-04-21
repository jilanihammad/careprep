import { beforeEach, describe, expect, it } from "vitest";
import { handleMockApi } from "@/lib/mock-api";
import type { SummaryOutput } from "@careprep/shared";

describe("mock summary API parity", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "http://localhost:3000");
  });

  it("updates recommendation text on an existing READY summary artifact", async () => {
    const response = await handleMockApi<SummaryOutput>(
      "/api/v1/sessions/session-2/summary/recommendation",
      {
        method: "PUT",
        body: JSON.stringify({
          nurseRecommendation: "Request provider callback and x-ray review.",
        }),
      },
    );

    expect(response?.status).toBe(200);
    expect(
      response?.body?.communication?.sbar.segments.find((segment) => segment.key === "recommendation")?.text,
    ).toBe("Request provider callback and x-ray review.");
    expect(response?.body?.communication?.messageDraft?.text).toContain(
      "Request provider callback and x-ray review.",
    );
  });
});
